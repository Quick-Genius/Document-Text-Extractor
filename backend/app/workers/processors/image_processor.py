import asyncio
import base64
import io
import logging
import os
from typing import Any, Dict

import httpx

from app.workers.processors.base_processor import BaseProcessor

logger = logging.getLogger(__name__)


class ImageProcessor(BaseProcessor):

    async def parse(self, file_path: str) -> Dict[str, Any]:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._parse_sync, file_path)

    def _parse_sync(self, file_path: str) -> Dict[str, Any]:
        try:
            import pytesseract
            from PIL import Image, ImageEnhance, ImageFilter

            with Image.open(file_path) as raw_img:
                # Composite transparent PNG/palette images over white so text remains legible
                if raw_img.mode in ("RGBA", "LA") or (
                    raw_img.mode == "P" and "transparency" in raw_img.info
                ):
                    rgba = raw_img.convert("RGBA")
                    bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
                    img = Image.alpha_composite(bg, rgba).convert("L")
                else:
                    img = raw_img.convert("L")

                width, height = img.width, img.height
                img = ImageEnhance.Contrast(img).enhance(2.0)
                img = img.filter(ImageFilter.SHARPEN)

                try:
                    text = pytesseract.image_to_string(img, config="--psm 6", timeout=120)
                except Exception as ocr_err:
                    logger.warning(f"Tesseract OCR failed/timed out on image: {ocr_err}")
                    text = ""

                ocr_used = True
                if len(text.strip()) < 10:
                    vision_text = self._groq_vision_fallback(img)
                    if vision_text.strip():
                        text = vision_text

            metadata = {
                "width": width,
                "height": height,
                "mode": "L",
                "ocr_used": ocr_used,
            }
            return {"text": text, "metadata": metadata}
        except Exception as e:
            logger.error(f"Image parse error: {e}")
            raise

    def _groq_vision_fallback(self, img) -> str:
        from app.core.config import settings

        groq_key = settings.GROQ_API_KEY or os.getenv("GROQ_API_KEY")
        if not groq_key:
            return ""
        try:
            buf = io.BytesIO()
            img.convert("RGB").save(buf, format="JPEG", quality=85)
            b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
            resp = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={
                    "model": settings.GROQ_VISION_MODEL,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {
                                    "type": "text",
                                    "text": "Extract all readable text from this image verbatim without extra commentary.",
                                },
                                {
                                    "type": "image_url",
                                    "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
                                },
                            ],
                        }
                    ],
                    "temperature": 0.1,
                    "max_tokens": 2048,
                },
                timeout=30.0,
            )
            resp.raise_for_status()
            return resp.json().get("choices", [{}])[0].get("message", {}).get("content", "")
        except Exception as exc:
            logger.warning(f"Groq Vision fallback failed on image: {exc}")
            return ""

    async def extract_structured_data(self, parsed_data: Dict[str, Any]) -> Dict[str, Any]:
        text = parsed_data["text"]
        return {
            "text": text,
            "title": self.extract_title(text),
            "category": self.detect_category(text),
            "summary": self.extract_summary(text),
            "keywords": self.extract_keywords(text),
            "metadata": parsed_data["metadata"],
        }
