"""
Stuck Document Recovery & Slot Watchdog Module.

Reconciles Redis active_slots / slot_lease with PostgreSQL and Celery worker
state to guarantee:
1. Healthy queued/running tasks are never duplicated.
2. Crashed or SIGKILLed tasks whose lease expired and that are absent from
   Celery active/reserved sets have their slots reclaimed and are cleanly
   re-queued (up to maxRetries) or marked FAILED so the queue never deadlocks.
3. Any waiting PENDING documents are promoted whenever slots open.
"""
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
import logging
from typing import List

from celery import Celery
from prisma import Prisma

from app.core.config import settings
from app.services.celery_inspector import CeleryInspector
from app.services.queue_manager import (
    ACTIVE_SLOTS_KEY,
    LEGACY_ACTIVE_DOCS_KEY,
    QueueManager,
    queue_manager,
    slot_lease_key,
)

logger = logging.getLogger(__name__)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


@dataclass
class RecoveryResult:
    """Result of a stuck-document recovery sweep."""
    stuck_documents_recovered: int = 0
    slots_reclaimed: int = 0
    promoted: int = 0
    errors: List[str] = field(default_factory=list)


class StuckDocumentRecovery:
    """Finds genuinely stuck QUEUED/PROCESSING documents and reclaims dead slots."""

    def __init__(self, db: Prisma, celery_app: Celery, manager: QueueManager | None = None):
        self.db = db
        self.inspector = CeleryInspector(celery_app)
        self.manager = manager or queue_manager

    async def recover_stuck_documents(self) -> RecoveryResult:
        from app.utils.redis_client import redis_client

        result = RecoveryResult()
        try:
            stuck_doc_ids, reclaimed = await self._detect_stuck_documents(redis_client)
            result.slots_reclaimed = reclaimed
        except Exception as e:
            logger.error(f"Stuck document detection failed: {e}", exc_info=True)
            result.errors.append(f"Stuck detection failed: {e}")
            return result

        for doc_id in stuck_doc_ids:
            try:
                await self._recover(doc_id, redis_client)
                result.stuck_documents_recovered += 1
            except Exception as e:
                logger.error(f"[RECOVERY] Failed to recover document {doc_id}: {e}", exc_info=True)
                result.errors.append(f"Recovery failed for {doc_id}: {e}")

        # Always attempt to fill any open slots from the waiting FIFO queue
        try:
            promoted = await self.manager.dispatch_available_slots(self.db, redis_client)
            result.promoted = len(promoted)
        except Exception as e:
            logger.error(f"[RECOVERY] Slot dispatch failed: {e}", exc_info=True)
            result.errors.append(f"Slot dispatch failed: {e}")

        return result

    async def _detect_stuck_documents(self, redis) -> tuple[List[str], int]:
        tracked_ids = set(await redis.smembers(ACTIVE_SLOTS_KEY)) | set(
            await redis.smembers(LEGACY_ACTIVE_DOCS_KEY)
        )
        if not tracked_ids:
            return [], 0

        docs = await self.db.document.find_many(
            where={"id": {"in": list(tracked_ids)}},
            include={"job": True},
        )
        doc_map = {d.id: d for d in docs}

        reclaimed = 0
        for doc_id in list(tracked_ids):
            doc = doc_map.get(doc_id)
            if not doc or doc.status not in ("QUEUED", "PROCESSING"):
                await self.manager.release_slot(redis, doc_id)
                reclaimed += 1

        active_docs = [d for d in docs if d.status in ("QUEUED", "PROCESSING")]
        if not active_docs:
            return [], reclaimed

        known_task_ids, workers_reachable = await self.inspector.get_known_task_ids()
        now = datetime.now(timezone.utc)
        stuck_cutoff = now - timedelta(seconds=settings.SCHEDULER_STUCK_THRESHOLD)
        offline_queued_cutoff = now - timedelta(seconds=60)

        stuck_ids: List[str] = []
        for doc in active_docs:
            if not doc.job:
                await self.manager.release_slot(redis, doc.id)
                reclaimed += 1
                continue

            # If Celery actively owns or reserved this task, it is NOT stuck
            if workers_reachable and doc.job.celeryTaskId in known_task_ids:
                continue

            # If the worker recently refreshed its lease, it is NOT stuck
            lease_alive = await redis.exists(slot_lease_key(doc.id))
            if lease_alive and workers_reachable:
                continue

            ref_time = _as_utc(
                doc.job.startedAt if doc.status == "PROCESSING" else doc.job.updatedAt
            )
            if not ref_time:
                continue

            # When workers are unreachable (or dead), recover QUEUED docs once lease expires / > 60s
            # When workers are reachable and task is missing from active+reserved, use 60s for QUEUED
            # and SCHEDULER_STUCK_THRESHOLD for PROCESSING.
            cutoff = offline_queued_cutoff if doc.status == "QUEUED" else stuck_cutoff
            if not lease_alive and workers_reachable and doc.status == "PROCESSING":
                cutoff = now - timedelta(seconds=min(settings.SCHEDULER_STUCK_THRESHOLD, 90))

            if ref_time < cutoff:
                age = (now - ref_time).total_seconds()
                logger.warning(
                    f"[RECOVERY] Stuck {doc.status} document: doc_id={doc.id}, "
                    f"task_id={doc.job.celeryTaskId}, age={age:.0f}s, "
                    f"lease_alive={bool(lease_alive)}, workers_reachable={workers_reachable}"
                )
                stuck_ids.append(doc.id)

        return stuck_ids, reclaimed

    async def _recover(self, document_id: str, redis) -> None:
        """Reclaim a dead slot and either re-queue into FIFO or mark permanently FAILED."""
        doc = await self.db.document.find_unique(
            where={"id": document_id},
            include={"job": True},
        )
        if not doc or doc.status not in ("PROCESSING", "QUEUED") or not doc.job:
            await self.manager.release_slot(redis, document_id)
            return

        await self.manager.release_slot(redis, document_id)

        if doc.job.retryCount >= doc.job.maxRetries:
            logger.error(
                f"[RECOVERY] Max retries ({doc.job.maxRetries}) reached for {document_id}; marking FAILED"
            )
            await self.db.job.update(
                where={"id": doc.job.id},
                data={
                    "status": "FAILED",
                    "failedAt": datetime.now(timezone.utc),
                    "errorMessage": "Worker failed or timed out repeatedly; max retries exceeded",
                },
            )
            await self.db.document.update(where={"id": document_id}, data={"status": "FAILED"})
            return

        # Re-queue cleanly via QueueManager (increments retryCount so recovery cannot loop forever)
        await self.db.job.update(
            where={"id": doc.job.id},
            data={
                "status": "PENDING",
                "retryCount": doc.job.retryCount + 1,
                "errorMessage": "Recovered from interrupted worker; re-queued",
                "failedAt": None,
            },
        )
        await self.db.document.update(where={"id": document_id}, data={"status": "PENDING"})
        await self.manager.enqueue_documents(self.db, redis, [document_id])
        logger.info(
            f"[RECOVERY] Re-queued document {document_id} (attempt {doc.job.retryCount + 1}/{doc.job.maxRetries})"
        )
