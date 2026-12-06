import asyncio
import csv
from html.parser import HTMLParser
import io
import logging
import os
from typing import Any, Dict, List

from app.workers.processors.base_processor import BaseProcessor

logger = logging.getLogger(__name__)


class _HTMLTextExtractor(HTMLParser):
    """Strip <script>/<style> blocks and extract clean readable text from HTML."""

    def __init__(self):
        super().__init__()
        self._skip_depth = 0
        self._chunks: List[str] = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() in ("script", "style", "noscript"):
            self._skip_depth += 1
        elif tag.lower() in ("p", "div", "br", "li", "h1", "h2", "h3", "h4", "tr"):
            self._chunks.append("\n")

    def handle_endtag(self, tag):
        if tag.lower() in ("script", "style", "noscript") and self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data):
        if self._skip_depth == 0:
            stripped = data.strip()
            if stripped:
                self._chunks.append(stripped)

    def get_text(self) -> str:
        lines = [line.strip() for line in " ".join(self._chunks).splitlines() if line.strip()]
        return "\n".join(lines)


class TextProcessor(BaseProcessor):

    async def parse(self, file_path: str) -> Dict[str, Any]:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._parse_sync, file_path)

    def _parse_sync(self, file_path: str) -> Dict[str, Any]:
        raw_text = None
        used_enc = "utf-8"
        for enc in ("utf-8", "latin-1", "cp1252"):
            try:
                with open(file_path, "r", encoding=enc) as f:
                    raw_text = f.read()
                used_enc = enc
                break
            except UnicodeDecodeError:
                continue

        if raw_text is None:
            raise ValueError(f"Could not decode text file: {file_path}")

        ext = os.path.splitext(file_path)[1].lower()
        metadata: Dict[str, Any] = {"encoding": used_enc, "format": ext.lstrip(".") or "txt"}

        if ext in (".html", ".htm"):
            parser = _HTMLTextExtractor()
            parser.feed(raw_text)
            text = parser.get_text()
            return {"text": text, "metadata": metadata}

        if ext == ".csv":
            reader = csv.reader(io.StringIO(raw_text))
            rows = [" | ".join(cell.strip() for cell in row if cell.strip()) for row in reader]
            rows = [r for r in rows if r]
            metadata["rows"] = len(rows)
            return {"text": "\n".join(rows), "metadata": metadata}

        return {"text": raw_text, "metadata": metadata}

    async def extract_structured_data(self, parsed_data: Dict[str, Any]) -> Dict[str, Any]:
        text = parsed_data["text"]
        summary = self.extract_summary(text)
        metadata = self.attach_extraction_provenance(parsed_data["metadata"], parser_label="Text Parser")
        return {
            "text": text,
            "title": self.extract_title(text),
            "category": self.detect_category(text),
            "summary": summary,
            "keywords": self.extract_keywords(text),
            "metadata": metadata,
        }
