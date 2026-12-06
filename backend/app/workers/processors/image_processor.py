import asyncio
import base64
import io
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

import httpx

from app.workers.processors.base_processor import BaseProcessor

logger = logging.getLogger(__name__)

_ALLOWED_CATEGORIES = {
    "photo",
    "scene",
    "portrait",
    "screenshot",
    "certificate",
    "diagram",
    "chart",
    "invoice",
    "receipt",
    "contract",
    "report",
    "resume",
    "letter",
    "legal",
    "document",
}


class ImageProcessor(BaseProcessor):

    async def parse(self, file_path: str) -> Dict[str, Any]:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._parse_sync, file_path)

    def _prepare_rgb_image(self, raw_img):
        """Normalize EXIF orientation and composite alpha over white in clean RGB."""
        from PIL import Image, ImageOps

        oriented = ImageOps.exif_transpose(raw_img)
        if oriented.mode in ("RGBA", "LA") or (
            oriented.mode == "P" and "transparency" in oriented.info
        ):
            rgba = oriented.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            return Image.alpha_composite(bg, rgba).convert("RGB")
        if oriented.mode != "RGB":
            return oriented.convert("RGB")
        return oriented.copy()

    def _assess_ocr_quality(self, ocr_text: str, ocr_data: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Measure whether Tesseract output looks like genuine readable text vs. pixel noise."""
        tokens = [t for t in ocr_text.split() if t.strip()]
        real_words = [
            t for t in tokens
            if re.match(r"^[A-Za-z0-9][A-Za-z0-9'.,:/$-]{1,}$", t)
            and sum(ch.isalpha() for ch in t) >= 2
        ]
        # Strong English/prose signal: 3+ letter alphabetic words
        alpha_words = [t for t in tokens if len(re.sub(r"[^A-Za-z]", "", t)) >= 3]
        clean_chars = sum(len(w) for w in real_words)
        clean_word_ratio = len(real_words) / max(len(tokens), 1)

        confs: List[float] = []
        if ocr_data and isinstance(ocr_data.get("conf"), list) and isinstance(ocr_data.get("text"), list):
            for word, raw_conf in zip(ocr_data["text"], ocr_data["conf"]):
                if not str(word).strip():
                    continue
                try:
                    c = float(raw_conf)
                    if c >= 0:
                        confs.append(c)
                except (TypeError, ValueError):
                    pass

        mean_conf = sum(confs) / len(confs) if confs else (70.0 if len(alpha_words) >= 8 else 35.0)
        is_dense_clean_doc = (
            len(real_words) >= 45
            and clean_chars >= 220
            and mean_conf >= 80.0
            and clean_word_ratio >= 0.75
        )
        is_noisy = (
            len(alpha_words) < 4
            or clean_chars < 25
            or mean_conf < 60.0
            or clean_word_ratio < 0.55
        )
        return {
            "token_count": len(tokens),
            "real_word_count": len(real_words),
            "alpha_word_count": len(alpha_words),
            "clean_char_count": clean_chars,
            "clean_word_ratio": round(clean_word_ratio, 3),
            "mean_conf": round(mean_conf, 1),
            "is_dense_clean_doc": is_dense_clean_doc,
            "is_noisy": is_noisy,
        }

    def _clean_ocr_noise(self, raw_text: str) -> str:
        """Strip obvious single-symbol/garbled lines from fallback OCR output."""
        cleaned_lines: List[str] = []
        for line in raw_text.splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            alnum_count = sum(ch.isalnum() for ch in stripped)
            alpha_words = re.findall(r"[A-Za-z]{3,}", stripped)
            # Drop lines that are mostly punctuation/vertical bars or isolated 1-2 char fragments
            if alnum_count < 3 or (len(stripped) > 4 and alnum_count / len(stripped) < 0.45):
                continue
            if not alpha_words and not re.search(r"\$\d+|\d{2,}", stripped):
                continue
            cleaned_lines.append(stripped)
        return "\n".join(cleaned_lines)

    def _parse_sync(self, file_path: str) -> Dict[str, Any]:
        try:
            import pytesseract
            from PIL import Image, ImageEnhance, ImageFilter

            with Image.open(file_path) as raw_img:
                rgb_img = self._prepare_rgb_image(raw_img)
                width, height = rgb_img.width, rgb_img.height

                # Prepare grayscale contrast-enhanced image solely for Tesseract OCR
                ocr_img = rgb_img.convert("L")
                ocr_img = ImageEnhance.Contrast(ocr_img).enhance(1.6)
                ocr_img = ocr_img.filter(ImageFilter.SHARPEN)

                ocr_text = ""
                ocr_data = None
                try:
                    ocr_data = pytesseract.image_to_data(
                        ocr_img,
                        config="--psm 3",
                        output_type=pytesseract.Output.DICT,
                        timeout=120,
                    )
                    ocr_text = pytesseract.image_to_string(
                        ocr_img, config="--psm 3", timeout=120
                    )
                except Exception as ocr_err:
                    logger.warning(f"Tesseract OCR failed/timed out on image: {ocr_err}")

                ocr_quality = self._assess_ocr_quality(ocr_text, ocr_data)
                ocr_used = True

                # Invoke Multimodal Vision for scene recognition & visual text reading
                # whenever OCR is not an unmistakably dense, high-confidence printed document.
                vision_result: Optional[Dict[str, Any]] = None
                if not ocr_quality["is_dense_clean_doc"]:
                    vision_result = self._groq_vision_analyze(rgb_img, ocr_quality)

                if vision_result:
                    vis_text = (vision_result.get("extracted_text") or "").strip()
                    # Keep Extracted Text strictly for actual visible text; empty string for pure scenes
                    text = vis_text
                else:
                    # Clean OCR fallback when Vision wasn't needed or unavailable
                    cleaned = self._clean_ocr_noise(ocr_text)
                    text = cleaned if len(cleaned) >= 10 else ocr_text.strip()
                    if not text:
                        text = ""

            from app.core.config import settings

            metadata = {
                "width": width,
                "height": height,
                "mode": "RGB",
                "ocr_used": ocr_used,
                "vision_used": bool(vision_result),
                "ocr_quality": ocr_quality,
            }
            if vision_result:
                metadata["image_type"] = vision_result.get("image_type", "scene")
                metadata["vision_model"] = settings.GROQ_VISION_MODEL
                metadata["ai_model"] = settings.GROQ_VISION_MODEL
                metadata["parser"] = "Groq Vision"

            return {
                "text": text,
                "metadata": metadata,
                "vision": vision_result,
                "ocr_text": ocr_text,
            }
        except Exception as e:
            logger.error(f"Image parse error: {e}")
            raise

    def _parse_vision_json(self, content: str) -> Optional[Dict[str, Any]]:
        """Extract structured JSON from vision model response, handling markdown fences."""
        if not content:
            return None
        cleaned = content.strip()
        fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
        if fence:
            cleaned = fence.group(1).strip()
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
        try:
            parsed = json.loads(cleaned)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    def _groq_vision_analyze(
        self, rgb_img, ocr_quality: Optional[Dict[str, Any]] = None
    ) -> Optional[Dict[str, Any]]:
        from app.core.config import settings

        groq_key = settings.GROQ_API_KEY or os.getenv("GROQ_API_KEY")
        if not groq_key:
            return None

        try:
            from PIL import Image

            # Resize photos cleanly to stay well within Groq Vision TPM/RPM limits while keeping text crisp
            work_img = rgb_img.copy()
            max_edge = 1024
            if max(work_img.width, work_img.height) > max_edge:
                work_img.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            work_img.save(buf, format="JPEG", quality=82)
            b64 = base64.b64encode(buf.getvalue()).decode("utf-8")

            prompt = (
                "You are an expert visual scene recognition and document OCR analyzer.\n"
                "Inspect the attached color image carefully and return ONLY a valid JSON object "
                "with these exact keys:\n"
                "{\n"
                '  "image_type": "one of: photograph, scene, portrait, screenshot, certificate, '
                'diagram, chart, whiteboard, receipt, invoice, resume, report, document",\n'
                '  "category": "one of: photo, scene, portrait, screenshot, certificate, '
                'diagram, chart, invoice, receipt, report, resume, contract, letter, legal, document",\n'
                '  "title": "concise accurate 3 to 9 word title describing what is shown",\n'
                '  "scene_description": "objective 2 to 3 sentence description of the visual scene, '
                'subjects, environment, objects, or document layout",\n'
                '  "extracted_text": "exact verbatim readable text visible in the image; '
                'use empty string \\"\\" if there is no genuine readable text — NEVER invent or hallucinate garbled characters",\n'
                '  "keywords": ["5 to 8 clean, relevant tags describing the scene and key entities"],\n'
                '  "confidence": 0.92\n'
                "}\n"
                "Strict rules:\n"
                "1. If the image is a photograph, portrait, selfie, or indoor/outdoor scene, "
                "set image_type to photograph/portrait/scene and category to photo or scene, "
                "and describe the person, clothing, setting, objects, and lighting clearly in scene_description.\n"
                "2. Do NOT output OCR gibberish in title, extracted_text, or keywords.\n"
                "3. Return raw JSON only with no markdown commentary outside the JSON object."
            )

            import random
            import time

            payload = {
                "model": settings.GROQ_VISION_MODEL,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {
                                "type": "image_url",
                                "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
                            },
                        ],
                    }
                ],
                "temperature": 0.15,
                "max_tokens": 1200,
            }

            resp = None
            for attempt in range(3):
                resp = httpx.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {groq_key}"},
                    json=payload,
                    timeout=45.0,
                )
                if resp.status_code in (429, 500, 502, 503) and attempt < 2:
                    retry_after_raw = resp.headers.get("retry-after")
                    try:
                        delay = float(retry_after_raw) if retry_after_raw else (1.5 * (2 ** attempt))
                    except ValueError:
                        delay = 1.5 * (2 ** attempt)
                    delay = min(max(delay, 1.0), 8.0) + random.uniform(0.1, 0.6)
                    logger.info(f"Groq Vision HTTP {resp.status_code}; retrying in {delay:.1f}s (attempt {attempt + 1}/3)")
                    time.sleep(delay)
                    continue
                break

            resp.raise_for_status()
            content = resp.json().get("choices", [{}])[0].get("message", {}).get("content", "")
            parsed = self._parse_vision_json(content)
            if parsed:
                cat = str(parsed.get("category") or "scene").strip().lower()
                if cat not in _ALLOWED_CATEGORIES:
                    cat = "scene"
                raw_kw = parsed.get("keywords") or []
                keywords = [str(k).strip() for k in raw_kw if str(k).strip()][:8]
                conf_val = parsed.get("confidence", 0.9)
                try:
                    conf = max(0.5, min(0.98, float(conf_val)))
                except (TypeError, ValueError):
                    conf = 0.9
                return {
                    "image_type": str(parsed.get("image_type") or "scene").strip().lower(),
                    "category": cat,
                    "title": str(parsed.get("title") or "Visual Scene Analysis").strip()[:120],
                    "scene_description": str(parsed.get("scene_description") or "").strip(),
                    "extracted_text": str(parsed.get("extracted_text") or "").strip(),
                    "keywords": keywords,
                    "confidence": round(conf, 2),
                }

            # If model responded with plain prose instead of JSON, wrap cleanly as scene description
            if content.strip():
                plain = content.strip()
                first_line = plain.splitlines()[0][:100]
                return {
                    "image_type": "scene",
                    "category": "scene",
                    "title": first_line or "Visual Scene Analysis",
                    "scene_description": plain[:600],
                    "extracted_text": "",
                    "keywords": self.extract_keywords(plain, max_keywords=6),
                    "confidence": 0.85,
                }
            return None
        except Exception as exc:
            logger.warning(f"Groq Vision analysis failed on image (ocr_quality={ocr_quality}): {exc}")
            return None

    async def extract_structured_data(self, parsed_data: Dict[str, Any]) -> Dict[str, Any]:
        text = parsed_data.get("text") or ""
        metadata = dict(parsed_data.get("metadata") or {})
        vision = parsed_data.get("vision")

        if isinstance(vision, dict) and (vision.get("scene_description") or vision.get("title")):
            from app.core.config import settings

            scene_desc = (vision.get("scene_description") or "").strip()
            vis_text = (vision.get("extracted_text") or "").strip()
            image_type = (vision.get("image_type") or "scene").lower()

            # Prefer scene description as primary summary for photos/scenes/charts;
            # combine with text summary for document scans when text is substantive.
            if image_type in ("photograph", "scene", "portrait") or len(vis_text) < 80:
                summary = scene_desc or (self.extract_summary(vis_text) if vis_text else "")
            else:
                text_summary = self.extract_summary(vis_text)
                summary = scene_desc if len(scene_desc) >= 60 else text_summary

            keywords = vision.get("keywords") or self.extract_keywords(summary or vis_text, max_keywords=8)
            title = vision.get("title") or (self.extract_title(vis_text) if vis_text else "Visual Scene Analysis")
            category = vision.get("category") or "scene"
            metadata = self.attach_extraction_provenance(
                metadata,
                parser_label="Groq Vision",
                vision_model=settings.GROQ_VISION_MODEL,
            )

            return {
                "text": vis_text,
                "title": title,
                "category": category,
                "summary": summary,
                "keywords": keywords,
                "confidenceScore": float(vision.get("confidence") or 0.9),
                "metadata": metadata,
            }

        # Fallback path when Vision wasn't used (high-confidence clean OCR scan or offline mode)
        ocr_quality = metadata.get("ocr_quality") or {}
        if ocr_quality.get("is_noisy"):
            clean_fallback = self._clean_ocr_noise(text)
            effective_text = clean_fallback if len(clean_fallback) >= 12 else ""
            summary = (
                "Image appears to be a photograph or visual scene with minimal crisp text; "
                "enable AI Vision or upload a higher-resolution document scan for full analysis."
                if not effective_text
                else self.extract_summary(effective_text)
            )
            metadata = self.attach_extraction_provenance(metadata, parser_label="Tesseract OCR")
            return {
                "text": effective_text,
                "title": "Low-Text Image" if not effective_text else self.extract_title(effective_text),
                "category": "photo" if not effective_text else self.detect_category(effective_text),
                "summary": summary,
                "keywords": self.extract_keywords(effective_text, max_keywords=6) if effective_text else ["image"],
                "confidenceScore": 0.35,
                "metadata": metadata,
            }

        summary = self.extract_summary(text)
        metadata = self.attach_extraction_provenance(metadata, parser_label="Tesseract OCR")
        return {
            "text": text,
            "title": self.extract_title(text),
            "category": self.detect_category(text),
            "summary": summary,
            "keywords": self.extract_keywords(text),
            "metadata": metadata,
        }
