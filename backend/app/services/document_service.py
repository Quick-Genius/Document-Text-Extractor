from datetime import datetime, timedelta, timezone
import logging
import os
from typing import List, Optional
import uuid

from fastapi import UploadFile

from app.core.config import settings
from app.schemas.document import (
    DocumentFilters,
    DocumentListResponse,
    DocumentResponse,
    PaginationResponse,
)
from app.services.queue_manager import queue_manager
from app.services.storage_service import StorageService
from app.utils.db_pool import shared_db_session
from app.utils.exceptions import AccessDeniedError, NotFoundError, ValidationError
from app.utils.redis_client import redis_client

logger = logging.getLogger(__name__)


def _doc_response(doc, job_extra: dict = None) -> DocumentResponse:
    """Build a DocumentResponse from a Prisma document record."""
    job = None
    if doc.job:
        job = {
            "id": doc.job.id,
            "documentId": doc.job.documentId,
            "celeryTaskId": doc.job.celeryTaskId,
            "status": doc.job.status,
            "retryCount": getattr(doc.job, "retryCount", 0),
            "maxRetries": getattr(doc.job, "maxRetries", 3),
            "startedAt": getattr(doc.job, "startedAt", None),
            "completedAt": getattr(doc.job, "completedAt", None),
            "failedAt": getattr(doc.job, "failedAt", None),
            "errorMessage": getattr(doc.job, "errorMessage", None),
            "createdAt": doc.job.createdAt,
            "updatedAt": doc.job.updatedAt,
        }
        if job_extra:
            job.update(job_extra)

    processed_data = None
    if getattr(doc, "processedData", None):
        pd = doc.processedData
        processed_data = {
            "id": pd.id,
            "extractedText": pd.extractedText,
            "title": pd.title,
            "category": pd.category,
            "summary": pd.summary,
            "keywords": pd.keywords,
            "metadata": pd.metadata,
            "confidenceScore": pd.confidenceScore,
            "isReviewed": pd.isReviewed,
            "isFinalized": pd.isFinalized,
        }

    return DocumentResponse(
        id=doc.id,
        userId=doc.userId,
        filename=doc.filename,
        originalName=doc.originalName,
        fileType=doc.fileType,
        fileSize=doc.fileSize,
        filePath=doc.filePath,
        status=doc.status,
        uploadedAt=doc.uploadedAt,
        updatedAt=doc.updatedAt,
        job=job,
        processedData=processed_data,
    )


async def _get_file_size(file_path: str, file_size_hint: int) -> int:
    """Return actual file size, falling back to HTTP HEAD or disk lookup if needed."""
    if file_size_hint and file_size_hint > 0:
        return file_size_hint
    try:
        if file_path.startswith("http"):
            import httpx
            async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as client:
                resp = await client.head(file_path)
                content_length = resp.headers.get("content-length")
                if content_length and content_length.isdigit():
                    return int(content_length)
        elif os.path.exists(file_path):
            return os.path.getsize(file_path)
    except Exception as e:
        logger.warning(f"Could not determine file size for {file_path}: {e}")
    return 0


class DocumentService:
    def __init__(self):
        self.storage = StorageService()

    async def _get_or_create_user(self, db, user_id: str):
        user = await db.user.find_unique(where={"clerkId": user_id})
        if not user:
            user = await db.user.create(
                data={"clerkId": user_id, "email": f"{user_id}@temp.com"}
            )
        return user

    async def create_documents_from_upload(
        self,
        user_id: str,
        files: List[UploadFile],
        category: Optional[str] = None,
        auto_process: bool = False,
    ) -> List[DocumentResponse]:
        async with shared_db_session() as db:
            user = await self._get_or_create_user(db, user_id)

            # Queue depth guard for batch uploads
            if len(files) >= 2:
                depth = await db.document.count(
                    where={"status": {"in": ["PENDING", "QUEUED", "PROCESSING"]}}
                )
                if depth >= settings.BATCH_UPLOAD_MAX_QUEUE_DEPTH:
                    raise ValidationError(
                        f"System is busy ({depth} documents queued). "
                        f"Max queue depth: {settings.BATCH_UPLOAD_MAX_QUEUE_DEPTH}"
                    )

            # Step 1: Upload all files to storage (outside DB transaction)
            uploads = []
            for file in files:
                file_id = str(uuid.uuid4())
                orig_name = file.filename or "document"
                ext = orig_name.rsplit(".", 1)[-1] if "." in orig_name else ""
                stored_name = f"{file_id}.{ext}" if ext else file_id
                file_path = await self.storage.save_file(
                    file=file, filename=stored_name, folder="uploads"
                )
                size = await _get_file_size(file_path, file.size or 0)
                uploads.append({
                    "file": file,
                    "orig_name": orig_name,
                    "stored_name": stored_name,
                    "file_path": file_path,
                    "size": size,
                })

            # Step 2: Create DB records (short transaction, no I/O)
            created_ids: List[str] = []
            async with db.tx(timeout=timedelta(seconds=30)) as tx:
                for u in uploads:
                    doc = await tx.document.create(
                        data={
                            "userId": user.id,
                            "filename": u["stored_name"],
                            "originalName": u["orig_name"],
                            "fileType": u["file"].content_type or "application/octet-stream",
                            "fileSize": u["size"],
                            "filePath": u["file_path"],
                            "status": "PENDING",
                        }
                    )
                    await tx.job.create(
                        data={
                            "documentId": doc.id,
                            "celeryTaskId": f"pending-{doc.id}",
                            "status": "PENDING",
                            "maxRetries": settings.MAX_RETRIES,
                        }
                    )
                    created_ids.append(doc.id)

            # Only enqueue immediately if auto_process=True; otherwise Step 2
            # (/process or /process-batch) triggers QueueManager cleanly once.
            if auto_process:
                await queue_manager.enqueue_documents(db, redis_client, created_ids)

            docs = await db.document.find_many(
                where={"id": {"in": created_ids}},
                include={"job": True},
            )
            doc_by_id = {d.id: d for d in docs}
            queue_positions = await queue_manager.get_queue_positions(redis_client)

            responses: List[DocumentResponse] = []
            for doc_id in created_ids:
                doc = doc_by_id.get(doc_id)
                if doc:
                    resp = _doc_response(doc)
                    if doc.status == "PENDING" and doc.id in queue_positions:
                        resp.queuePosition = queue_positions[doc.id]
                    responses.append(resp)
            return responses

    async def list_documents(
        self, user_id: str, filters: DocumentFilters
    ) -> DocumentListResponse:
        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                return DocumentListResponse(
                    documents=[],
                    pagination=PaginationResponse(
                        total=0, page=1, limit=filters.limit, pages=0
                    ),
                )

            where: dict = {"userId": user.id}
            if filters.status:
                where["status"] = (
                    {"in": filters.status.split(",")}
                    if "," in filters.status
                    else filters.status
                )
            if filters.search:
                where["originalName"] = {
                    "contains": filters.search,
                    "mode": "insensitive",
                }

            total = await db.document.count(where=where)
            docs = await db.document.find_many(
                where=where,
                include={"job": True, "processedData": True},
                order={filters.sort_by: filters.order},
                skip=(filters.page - 1) * filters.limit,
                take=filters.limit,
            )

            queue_positions = await queue_manager.get_queue_positions(redis_client)

            responses = []
            for doc in docs:
                r = _doc_response(doc)
                if doc.status == "PENDING" and doc.id in queue_positions:
                    r.queuePosition = queue_positions[doc.id]
                responses.append(r)

            return DocumentListResponse(
                documents=responses,
                pagination=PaginationResponse(
                    total=total,
                    page=filters.page,
                    limit=filters.limit,
                    pages=(total + filters.limit - 1) // filters.limit,
                ),
            )

    async def get_document_by_id(
        self, document_id: str, user_id: str
    ) -> Optional[DocumentResponse]:
        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                return None
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id},
                include={"job": True, "processedData": True},
            )
            if not doc:
                return None
            r = _doc_response(doc)
            if doc.status == "PENDING":
                queue_positions = await queue_manager.get_queue_positions(redis_client)
                if doc.id in queue_positions:
                    r.queuePosition = queue_positions[doc.id]
            return r

    async def delete_document(
        self, document_id: str, user_id: str, permanent: bool = False
    ) -> None:
        from app.workers.celery_app import celery_app

        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                raise AccessDeniedError("User not found")
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id}, include={"job": True}
            )
            if not doc:
                raise NotFoundError("Document not found")

            was_active = doc.status in ("PENDING", "QUEUED", "PROCESSING")
            if doc.job and was_active:
                await redis_client.set(f"job:cancel:{doc.job.id}", "1", ex=60)
                if doc.job.celeryTaskId and not doc.job.celeryTaskId.startswith("pending-"):
                    celery_app.control.revoke(
                        doc.job.celeryTaskId, terminate=True, signal="SIGKILL"
                    )
                await db.job.update(where={"id": doc.job.id}, data={"status": "CANCELLED"})

            await queue_manager.remove_from_queue(redis_client, document_id)

            if doc.filePath:
                await self.storage.delete_file(doc.filePath)

            if permanent:
                await db.document.delete(where={"id": document_id})
            else:
                await db.document.update(
                    where={"id": document_id},
                    data={"filePath": "", "status": "CANCELLED"},
                )

            if was_active:
                await queue_manager.dispatch_available_slots(db, redis_client)

    async def cancel_document(self, document_id: str, user_id: str) -> DocumentResponse:
        from app.workers.celery_app import celery_app
        import time

        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                raise AccessDeniedError("User not found")
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id}, include={"job": True}
            )
            if not doc:
                raise NotFoundError("Document not found")
            if doc.status not in ("PROCESSING", "QUEUED", "PENDING"):
                raise ValidationError("Document is not in a cancellable state")

            if doc.job:
                await redis_client.set(f"job:cancel:{doc.job.id}", "1", ex=60)
                if doc.job.celeryTaskId and not doc.job.celeryTaskId.startswith("pending-"):
                    celery_app.control.revoke(
                        doc.job.celeryTaskId, terminate=True, signal="SIGKILL"
                    )
                await db.job.update(where={"id": doc.job.id}, data={"status": "CANCELLED"})

            await db.document.update(where={"id": document_id}, data={"status": "CANCELLED"})
            await queue_manager.remove_from_queue(redis_client, document_id)
            await queue_manager.dispatch_available_slots(db, redis_client)

            if doc.job:
                await redis_client.publish(
                    f"progress:{doc.job.id}",
                    {"type": "job_cancelled", "jobId": doc.job.id, "timestamp": time.time()},
                )

            updated = await db.document.find_unique(
                where={"id": document_id}, include={"job": True}
            )
            return _doc_response(updated)

    async def retry_document(self, document_id: str, user_id: str) -> DocumentResponse:
        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                raise AccessDeniedError("User not found")
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id},
                include={"job": True, "processedData": True},
            )
            if not doc:
                raise NotFoundError("Document not found")
            if doc.status not in ("FAILED", "CANCELLED", "COMPLETED"):
                raise ValidationError(
                    "Only failed, cancelled, or completed documents can be restarted"
                )
            if doc.status == "FAILED" and doc.job and doc.job.retryCount >= doc.job.maxRetries:
                raise ValidationError("Maximum retry attempts exceeded")

            file_path = doc.filePath
            if not file_path or (not file_path.startswith("http") and not os.path.exists(file_path)):
                raise ValidationError("Original file not found, please re-upload")

            if doc.processedData:
                await db.processeddata.delete(where={"id": doc.processedData.id})

            new_retry = (
                doc.job.retryCount + 1
                if doc.status == "FAILED" and doc.job
                else (doc.job.retryCount if doc.job else 0)
            )

            await db.job.update(
                where={"id": doc.job.id},
                data={
                    "status": "PENDING",
                    "retryCount": new_retry,
                    "errorMessage": None,
                    "failedAt": None,
                    "startedAt": None,
                    "completedAt": None,
                },
            )
            await db.document.update(where={"id": document_id}, data={"status": "PENDING"})

            await queue_manager.enqueue_documents(db, redis_client, [document_id])

            updated = await db.document.find_unique(
                where={"id": document_id}, include={"job": True}
            )
            resp = _doc_response(updated)
            if updated and updated.status == "PENDING":
                positions = await queue_manager.get_queue_positions(redis_client)
                resp.queuePosition = positions.get(document_id)
            return resp

    async def update_processed_data(
        self, document_id: str, user_id: str, data: dict
    ) -> dict:
        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                raise AccessDeniedError("User not found")
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id},
                include={"processedData": True},
            )
            if not doc:
                raise NotFoundError("Document not found")
            if not doc.processedData:
                raise ValidationError("No processed data to update")
            updated = await db.processeddata.update(
                where={"id": doc.processedData.id},
                data={k: v for k, v in data.items() if k not in ("id", "documentId")},
            )
            return {"id": updated.id, "message": "Updated successfully"}

    async def finalize_document(self, document_id: str, user_id: str) -> dict:
        async with shared_db_session() as db:
            user = await db.user.find_unique(where={"clerkId": user_id})
            if not user:
                raise AccessDeniedError("User not found")
            doc = await db.document.find_first(
                where={"id": document_id, "userId": user.id},
                include={"processedData": True},
            )
            if not doc or not doc.processedData:
                raise NotFoundError("Document or processed data not found")
            await db.processeddata.update(
                where={"id": doc.processedData.id}, data={"isFinalized": True}
            )
            return {"id": document_id, "message": "Finalized"}

    async def process_document(self, document_id: str, user_id: str) -> dict:
        """Queue a single uploaded document through the bounded-concurrency dispatcher."""
        results = await self.process_documents_batch([document_id], user_id)
        if not results:
            raise NotFoundError("Document not found")
        return results[0]

    async def process_documents_batch(self, document_ids: list, user_id: str) -> list:
        """
        Queue a batch of uploaded documents into the FIFO dispatcher:
        up to MAX_CONCURRENT_JOBS (4) enter QUEUED -> PROCESSING immediately,
        while the remaining stay PENDING in FIFO order until slots open.
        """
        async with shared_db_session() as db:
            user = await self._get_or_create_user(db, user_id)
            docs = await db.document.find_many(
                where={"id": {"in": document_ids}, "userId": user.id},
                include={"job": True},
            )
            if not docs:
                raise NotFoundError("No matching documents found")

            valid_ids = [d.id for d in docs]
            await queue_manager.enqueue_documents(db, redis_client, valid_ids)

            refreshed = await db.document.find_many(
                where={"id": {"in": valid_ids}},
                include={"job": True},
            )
            refreshed_map = {d.id: d for d in refreshed}
            positions = await queue_manager.get_queue_positions(redis_client)

            results = []
            for doc_id in document_ids:
                d = refreshed_map.get(doc_id)
                if d:
                    results.append({
                        "id": d.id,
                        "status": d.status,
                        "queuePosition": positions.get(d.id) if d.status == "PENDING" else None,
                    })
            return results
