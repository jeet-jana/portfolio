"""Image storage behind a small interface: add a provider by implementing save() and delete()."""

import io
import logging
import uuid
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Protocol

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

log = logging.getLogger("portfolio.storage")
Image.MAX_IMAGE_PIXELS = 40_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}


class Storage(Protocol):
    def save(self, key: str, data: bytes, content_type: str) -> str: ...
    def delete(self, key: str) -> None: ...


class LocalStorage:
    """Development only: files on this machine, served under /uploads."""

    def __init__(self, root: str):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError("Invalid storage key")
        return path

    def save(self, key, data, content_type):
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return f"/uploads/{key}"

    def delete(self, key):
        self._path(key).unlink(missing_ok=True)


class S3Storage:
    """Amazon S3 and S3-compatible services (Cloudflare R2, Supabase Storage, MinIO)."""

    def __init__(self):
        import boto3

        s = get_settings()
        if not (s.s3_bucket and s.s3_public_base_url):
            raise RuntimeError("S3_BUCKET and S3_PUBLIC_BASE_URL are required for s3 storage")
        self.bucket = s.s3_bucket
        self.base = s.s3_public_base_url.rstrip("/")
        self.client = boto3.client(
            "s3",
            region_name=s.s3_region or None,
            endpoint_url=s.s3_endpoint_url or None,
            aws_access_key_id=s.s3_access_key_id or None,
            aws_secret_access_key=s.s3_secret_access_key or None,
        )

    def save(self, key, data, content_type):
        self.client.put_object(
            Bucket=self.bucket, Key=key, Body=data, ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
        return f"{self.base}/{key}"

    def delete(self, key):
        self.client.delete_object(Bucket=self.bucket, Key=key)


@lru_cache
def get_storage() -> Storage:
    s = get_settings()
    if s.storage_backend == "s3":
        return S3Storage()
    if s.storage_backend == "local":
        return LocalStorage(s.upload_dir)
    raise RuntimeError(f"Unknown STORAGE_BACKEND: {s.storage_backend}")


@dataclass
class StoredImage:
    url: str
    key: str
    width: int
    height: int
    size_bytes: int


def process_image(upload: UploadFile, max_side: int) -> tuple[bytes, int, int]:
    """Decode, validate and re-encode as WebP. Re-encoding drops EXIF/GPS and hidden payloads."""
    limit = get_settings().max_upload_mb * 1024 * 1024
    raw = upload.file.read(limit + 1)
    if len(raw) > limit:
        raise HTTPException(413, f"Image is larger than {get_settings().max_upload_mb} MB")
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format not in ALLOWED_FORMATS:
                raise HTTPException(415, "Upload a JPEG, PNG, WebP or GIF image")
            img = ImageOps.exif_transpose(img)
            img = img.convert("RGBA" if img.has_transparency_data else "RGB")
            img.thumbnail((max_side, max_side))
            out = io.BytesIO()
            img.save(out, "WEBP", quality=86, method=4)
            return out.getvalue(), img.width, img.height
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(415, "That file is not a readable image")


def save_image(upload: UploadFile, folder: str, max_side: int = 2000) -> StoredImage:
    data, width, height = process_image(upload, max_side)
    key = f"{folder}/{uuid.uuid4().hex}.webp"
    try:
        url = get_storage().save(key, data, "image/webp")
    except Exception:
        log.exception("Image storage failed")
        raise HTTPException(502, "Image storage is unavailable. Nothing was saved.")
    return StoredImage(url, key, width, height, len(data))


def delete_image(key: str) -> None:
    """Call after the database commit; a failure only leaves an unused file behind."""
    if not key:
        return
    try:
        get_storage().delete(key)
    except Exception:
        log.exception("Could not delete stored image %s", key)
