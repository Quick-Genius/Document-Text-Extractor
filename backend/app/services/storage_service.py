from abc import ABC, abstractmethod
import asyncio
import io
import logging
import os
import re
from urllib.parse import urlparse

import aiofiles
import cloudinary
import cloudinary.uploader
from fastapi import UploadFile

from app.core.config import settings

logger = logging.getLogger(__name__)


class StorageBackend(ABC):
    @abstractmethod
    async def save_file(self, file: UploadFile, filename: str, folder: str) -> str:
        pass

    @abstractmethod
    async def delete_file(self, file_path: str) -> None:
        pass


class LocalStorageBackend(StorageBackend):
    def __init__(self):
        self.base_path = settings.LOCAL_STORAGE_PATH
        if not os.path.exists(self.base_path):
            os.makedirs(self.base_path, exist_ok=True)

    async def save_file(self, file: UploadFile, filename: str, folder: str) -> str:
        folder_path = os.path.join(self.base_path, folder)
        if not os.path.exists(folder_path):
            os.makedirs(folder_path, exist_ok=True)

        file_path = os.path.join(folder_path, filename)
        async with aiofiles.open(file_path, "wb") as out_file:
            content = await file.read()
            await out_file.write(content)
        return file_path

    async def delete_file(self, file_path: str) -> None:
        if os.path.exists(file_path):
            os.remove(file_path)


def configure_cloudinary() -> bool:
    """Configure the Cloudinary SDK from settings. Returns True if configured."""
    if settings.CLOUDINARY_URL:
        os.environ.setdefault("CLOUDINARY_URL", settings.CLOUDINARY_URL)
        cloudinary.config(secure=True)
        return True

    if (
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    ):
        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )
        return True

    return False


class CloudinaryStorageBackend(StorageBackend):
    def __init__(self):
        if not configure_cloudinary():
            raise ValueError(
                "Cloudinary credentials not configured. Set CLOUDINARY_URL or "
                "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
            )
        self.base_folder = (settings.CLOUDINARY_FOLDER or "docflow").strip("/")

    async def save_file(self, file: UploadFile, filename: str, folder: str) -> str:
        try:
            content = await file.read()
            content_type = (file.content_type or "").lower()
            resource_type = "image" if content_type.startswith("image/") else "raw"

            target_folder = "/".join(p for p in (self.base_folder, folder.strip("/")) if p)
            public_id = (
                os.path.splitext(filename)[0] if resource_type == "image" else filename
            )

            result = await asyncio.to_thread(
                cloudinary.uploader.upload,
                io.BytesIO(content),
                folder=target_folder,
                public_id=public_id,
                resource_type=resource_type,
                overwrite=True,
                unique_filename=False,
            )
            secure_url = result.get("secure_url") or result.get("url")
            if not secure_url:
                raise RuntimeError("Cloudinary upload did not return a URL")
            return secure_url
        except Exception as e:
            logger.error(f"Cloudinary upload failed: {e}")
            raise Exception(f"Failed to upload to Cloudinary: {e}")

    async def delete_file(self, file_path: str) -> None:
        if "cloudinary.com/" not in file_path:
            return
        try:
            parsed = urlparse(file_path)
            match = re.match(
                r"^/[^/]+/(image|video|raw)/upload/(?:v\d+/)?(.+)$", parsed.path
            )
            if not match:
                logger.warning(f"Could not parse Cloudinary URL for deletion: {file_path}")
                return

            resource_type, public_id = match.group(1), match.group(2)
            if resource_type == "image":
                public_id = os.path.splitext(public_id)[0]

            await asyncio.to_thread(
                cloudinary.uploader.destroy,
                public_id,
                resource_type=resource_type,
                invalidate=True,
            )
        except Exception as e:
            logger.error(f"Cloudinary delete failed: {e}")


class StorageService:
    def __init__(self):
        storage_type = settings.STORAGE_TYPE.lower()
        if storage_type == "local":
            self.backend = LocalStorageBackend()
        elif storage_type == "cloudinary":
            self.backend = CloudinaryStorageBackend()
        else:
            raise NotImplementedError(
                f"Storage type '{settings.STORAGE_TYPE}' is not supported. "
                "Use 'local' or 'cloudinary'."
            )

    async def save_file(self, file: UploadFile, filename: str, folder: str) -> str:
        return await self.backend.save_file(file, filename, folder)

    async def delete_file(self, file_path: str) -> None:
        await self.backend.delete_file(file_path)
