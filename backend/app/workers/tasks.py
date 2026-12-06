import asyncio
from datetime import datetime, timezone
import logging
import os
import tempfile
import time
from typing import TYPE_CHECKING
from urllib.parse import urlparse

from celery import Task
import requests

from app.core.config import settings
from app.services.queue_manager import doc_lock_key, queue_manager
from app.workers.celery_app import celery_app
from app.workers.processors.docx_processor import DOCXProcessor
from app.workers.processors.image_processor import ImageProcessor
from app.workers.processors.pdf_processor import PDFProcessor
from app.workers.processors.text_processor import TextProcessor

if TYPE_CHECKING:
    from prisma import Prisma

logger = logging.getLogger(__name__)


def get_prisma() -> "Prisma":
    from app.utils.db_pool import get_prisma_with_pool
    return get_prisma_with_pool()


def download_remote_file(source_url: str) -> str:
    """Download remote HTTP/HTTPS file (e.g. Cloudinary) to a local temp file."""
    parsed = urlparse(source_url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"Unsupported URL scheme: {parsed.scheme}")

    resp = requests.get(source_url, stream=True, timeout=(15.0, 60.0))
    resp.raise_for_status()
    suffix = os.path.splitext(parsed.path)[1] or ".pdf"
    fd, tmp = tempfile.mkstemp(suffix=suffix)
    os.close(fd)
    with open(tmp, "wb") as f:
        for chunk in resp.iter_content(chunk_size=8192):
            if chunk:
                f.write(chunk)
    return tmp


def get_processor_for_file(file_type: str, file_path: str = ""):
    """Select processor by MIME type first, falling back to file extension."""
    mime = (file_type or "").lower()
    ext = os.path.splitext(urlparse(file_path).path)[1].lower()

    if "pdf" in mime or ext == ".pdf":
        return PDFProcessor()
    if "wordprocessingml" in mime or "msword" in mime or ext in (".docx", ".doc"):
        return DOCXProcessor()
    if "image" in mime or ext in (".png", ".jpg", ".jpeg", ".webp", ".tiff", ".bmp"):
        return ImageProcessor()
    if (
        "text" in mime
        or "csv" in mime
        or "html" in mime
        or "ms-excel" in mime
        or ext in (".txt", ".csv", ".html", ".htm", ".md")
    ):
        return TextProcessor()
    raise ValueError(f"Unsupported file type: {file_type or ext}")


class CallbackTask(Task):
    def on_failure(self, exc, task_id, args, kwargs, einfo):
        logger.error(f"Task {task_id} failed: {exc}")
        if args:
            loop = asyncio.new_event_loop()
            try:
                loop.run_until_complete(self._mark_failed(args[0], task_id, str(exc)))
            except Exception as err:
                logger.error(f"on_failure cleanup error for {args[0]}: {err}")
            finally:
                loop.close()

    async def _mark_failed(self, document_id: str, task_id: str, error: str):
        from app.utils.db_pool import connect_prisma_with_timeout, disconnect_prisma_with_timeout
        from app.utils.redis_client import create_task_redis

        db = get_prisma()
        redis = create_task_redis()
        await connect_prisma_with_timeout(db, timeout=30)
        try:
            doc = await db.document.find_unique(
                where={"id": document_id}, include={"job": True}
            )
            if doc and doc.job and doc.job.celeryTaskId == task_id:
                if doc.status not in ("COMPLETED", "CANCELLED", "FAILED"):
                    await db.job.update(
                        where={"id": doc.job.id},
                        data={
                            "status": "FAILED",
                            "failedAt": datetime.now(timezone.utc),
                            "errorMessage": error,
                        },
                    )
                    await db.document.update(
                        where={"id": document_id}, data={"status": "FAILED"}
                    )
                    await redis.publish(
                        f"progress:{doc.job.id}",
                        {
                            "type": "job_failed",
                            "jobId": doc.job.id,
                            "error": error,
                            "timestamp": time.time(),
                        },
                    )
                await redis.delete(f"job:cancel:{doc.job.id}")
                await queue_manager.release_and_dispatch(db, redis, document_id)
        finally:
            await disconnect_prisma_with_timeout(db, timeout=10)
            try:
                await asyncio.wait_for(redis.close(), timeout=5)
            except Exception:
                pass


@celery_app.task(
    bind=True,
    base=CallbackTask,
    name="app.workers.tasks.process_document_task",
    max_retries=0,
    acks_late=True,
    reject_on_worker_lost=True,
)
def process_document_task(self, document_id: str, file_path: str):
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        return loop.run_until_complete(_process(self, document_id, file_path))
    finally:
        pending = [t for t in asyncio.all_tasks(loop) if not t.done()]
        for t in pending:
            t.cancel()
        if pending:
            loop.run_until_complete(asyncio.gather(*pending, return_exceptions=True))
        loop.close()


async def _heartbeat_loop(redis, document_id: str, task_id: str, interval: int = 25):
    """Keep the worker slot lease alive while long OCR/LLM work runs."""
    while True:
        await asyncio.sleep(interval)
        try:
            await queue_manager.refresh_lease(redis, document_id, task_id)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning(f"Failed to refresh lease for {document_id}: {exc}")


async def _process(task: Task, document_id: str, file_path: str):
    from app.utils.db_pool import connect_prisma_with_timeout, disconnect_prisma_with_timeout
    from app.utils.redis_client import create_task_redis

    task_id = getattr(task.request, "id", None) or ""
    db = get_prisma()
    redis = create_task_redis()
    local_path = file_path
    job_id = None
    doc_lock_token = None
    owned_slot = False
    heartbeat_task = None

    await connect_prisma_with_timeout(db, timeout=settings.PRISMA_POOL_TIMEOUT)

    try:
        doc = await asyncio.wait_for(
            db.document.find_unique(where={"id": document_id}, include={"job": True}),
            timeout=settings.PRISMA_OPERATION_TIMEOUT,
        )

        if not doc or not doc.job:
            raise Exception("Document or job not found")

        job_id = doc.job.id

        # Guardrail 1: Stale or superseded task check
        if task_id and doc.job.celeryTaskId != task_id:
            logger.warning(
                f"Ignoring stale task {task_id} for doc {document_id} "
                f"(current task is {doc.job.celeryTaskId})"
            )
            return {"status": "stale_skipped"}

        if doc.status in ("CANCELLED", "COMPLETED"):
            logger.info(f"Document {document_id} already {doc.status}, skipping")
            owned_slot = True
            return {"status": "skipped"}

        # Guardrail 2: Per-document distributed execution lock
        doc_lock_token = await redis.acquire_lock(
            doc_lock_key(document_id), ttl=settings.TASK_TIMEOUT + 60
        )
        if not doc_lock_token:
            logger.warning(f"Document {document_id} already locked by another worker; skipping")
            return {"status": "locked_skipped"}

        owned_slot = True

        # Refresh lease and start periodic heartbeat
        await queue_manager.refresh_lease(redis, document_id, task_id or doc.job.celeryTaskId)
        heartbeat_task = asyncio.create_task(
            _heartbeat_loop(redis, document_id, task_id or doc.job.celeryTaskId)
        )

        # Clear any stale cancellation flag from a previous run unless set for this run
        if await redis.get(f"job:cancel:{job_id}"):
            await _cancel(db, redis, job_id, document_id)
            return {"status": "cancelled"}

        # --- Stage: Start ---
        await _progress(db, redis, job_id, "job_started", "Starting", 0)
        await db.job.update(
            where={"id": job_id},
            data={"status": "PROCESSING", "startedAt": datetime.now(timezone.utc)},
        )
        await db.document.update(where={"id": document_id}, data={"status": "PROCESSING"})

        # --- Stage: Parse ---
        await _progress(db, redis, job_id, "parsing_started", "Parsing document", 10)
        processor = get_processor_for_file(doc.fileType, file_path)

        if file_path.startswith("http"):
            local_path = await asyncio.to_thread(download_remote_file, file_path)

        try:
            parsed = await asyncio.wait_for(processor.parse(local_path), timeout=300)
        except asyncio.TimeoutError:
            raise Exception("Parsing timed out after 5 minutes")

        has_vision_scene = bool(
            parsed.get("vision") or (parsed.get("metadata") or {}).get("vision_used")
        )
        if not has_vision_scene and (not parsed.get("text") or len(parsed["text"].strip()) < 10):
            raise ValueError("No readable text extracted from document")

        await _progress(db, redis, job_id, "parsing_completed", "Parsed", 40)

        if await redis.get(f"job:cancel:{job_id}"):
            await _cancel(db, redis, job_id, document_id)
            return {"status": "cancelled"}

        # --- Stage: Extract ---
        await _progress(db, redis, job_id, "extraction_started", "Extracting data", 50)
        try:
            extracted = await asyncio.wait_for(
                processor.extract_structured_data(parsed), timeout=600
            )
        except asyncio.TimeoutError:
            raise Exception("Extraction timed out after 10 minutes")

        await _progress(db, redis, job_id, "extraction_completed", "Extracted", 90)

        if await redis.get(f"job:cancel:{job_id}"):
            await _cancel(db, redis, job_id, document_id)
            return {"status": "cancelled"}

        # --- Stage: Store (idempotent upsert) ---
        await _progress(db, redis, job_id, "storing_results", "Saving", 95)
        from prisma import Json as PrismaJson

        meta = extracted.get("metadata")
        confidence = extracted.get("confidenceScore")
        if confidence is None:
            confidence = processor.compute_confidence(extracted)

        payload_data = {
            "extractedText": extracted.get("text") or "",
            "title": extracted.get("title"),
            "category": extracted.get("category"),
            "summary": extracted.get("summary"),
            "keywords": extracted.get("keywords") or [],
            "confidenceScore": float(confidence),
        }
        if meta and isinstance(meta, dict):
            payload_data["metadata"] = PrismaJson(meta)

        existing_pd = await asyncio.wait_for(
            db.processeddata.find_unique(where={"documentId": document_id}),
            timeout=settings.PRISMA_OPERATION_TIMEOUT,
        )
        if existing_pd:
            result = await asyncio.wait_for(
                db.processeddata.update(
                    where={"documentId": document_id},
                    data=payload_data,
                ),
                timeout=settings.PRISMA_OPERATION_TIMEOUT,
            )
        else:
            result = await asyncio.wait_for(
                db.processeddata.create(
                    data={"documentId": document_id, **payload_data}
                ),
                timeout=settings.PRISMA_OPERATION_TIMEOUT,
            )

        # --- Stage: Complete ---
        await _progress(db, redis, job_id, "job_completed", "Done", 100)
        await db.job.update(
            where={"id": job_id},
            data={"status": "COMPLETED", "completedAt": datetime.now(timezone.utc)},
        )
        await db.document.update(where={"id": document_id}, data={"status": "COMPLETED"})

        logger.info(f"Processed document {document_id}")
        return {
            "status": "completed",
            "document_id": document_id,
            "processed_data_id": result.id,
        }

    except Exception as e:
        logger.error(f"Error processing {document_id}: {e}", exc_info=True)
        if job_id and owned_slot:
            try:
                await db.job.update(
                    where={"id": job_id},
                    data={
                        "status": "FAILED",
                        "failedAt": datetime.now(timezone.utc),
                        "errorMessage": str(e),
                    },
                )
                await db.document.update(where={"id": document_id}, data={"status": "FAILED"})
                await _progress(db, redis, job_id, "job_failed", str(e), 0)
            except Exception:
                pass
        raise

    finally:
        if heartbeat_task:
            heartbeat_task.cancel()
            try:
                await heartbeat_task
            except asyncio.CancelledError:
                pass

        if job_id:
            try:
                await redis.delete(f"job:cancel:{job_id}")
            except Exception:
                pass

        if local_path != file_path and os.path.exists(local_path):
            try:
                os.remove(local_path)
            except Exception:
                pass

        if owned_slot:
            try:
                await queue_manager.release_and_dispatch(db, redis, document_id)
            except Exception as exc:
                logger.error(f"Failed to release slot / dispatch next for {document_id}: {exc}")

        if doc_lock_token:
            try:
                await redis.release_lock(doc_lock_key(document_id), doc_lock_token)
            except Exception:
                pass

        from app.utils.db_pool import disconnect_prisma_with_timeout

        await disconnect_prisma_with_timeout(db, timeout=10)
        try:
            await asyncio.wait_for(redis.close(), timeout=5)
        except Exception:
            pass


async def _cancel(db, redis, job_id: str, document_id: str):
    await db.job.update(where={"id": job_id}, data={"status": "CANCELLED"})
    await db.document.update(where={"id": document_id}, data={"status": "CANCELLED"})
    await _progress(db, redis, job_id, "job_cancelled", "Cancelled", 0)
    await redis.delete(f"job:cancel:{job_id}")


async def _progress(db, redis, job_id: str, event_type: str, message: str, progress: int):
    event = {
        "type": "progress",
        "jobId": job_id,
        "eventType": event_type,
        "message": message,
        "progress": progress,
        "timestamp": time.time(),
    }
    await redis.publish(f"progress:{job_id}", event)
    await redis.hset(
        f"job:progress:{job_id}",
        mapping={
            "status": event_type,
            "message": message,
            "progress": str(progress),
            "updated_at": str(time.time()),
        },
    )
    await redis.expire(f"job:progress:{job_id}", 3600)
    try:
        await asyncio.wait_for(
            db.progressevent.create(
                data={
                    "jobId": job_id,
                    "eventType": event_type,
                    "message": message,
                    "progress": progress,
                }
            ),
            timeout=settings.PRISMA_OPERATION_TIMEOUT,
        )
    except asyncio.TimeoutError:
        pass
