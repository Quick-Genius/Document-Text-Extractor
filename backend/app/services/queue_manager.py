"""
Bounded Concurrency Queue Manager.

Guarantees:
1. At most MAX_CONCURRENT_JOBS (default 4) documents occupy active Celery
   execution slots at any time.
2. Excess documents remain in an ordered Redis FIFO queue (status=PENDING in DB)
   with live 1-based queuePosition.
3. Whenever any active document completes, fails, or is cancelled, its slot is
   released in a guaranteed finally block and the next waiting document is
   immediately promoted to QUEUED and dispatched to RabbitMQ.
4. Distributed locks use short TTLs + Lua compare-and-delete, and slot leases
   use heartbeats + recovery sweeps so worker crashes cannot deadlock the queue.
"""
import asyncio
from datetime import datetime, timezone
import logging
from typing import Callable, Dict, Iterable, List, Optional
import uuid

from app.core.config import settings

logger = logging.getLogger(__name__)

PENDING_QUEUE_KEY = "docflow:pending_queue"
QUEUED_SET_KEY = "docflow:queued_set"
ACTIVE_SLOTS_KEY = "docflow:active_slots"
LEGACY_ACTIVE_DOCS_KEY = "active_documents"
DISPATCH_LOCK_KEY = "docflow:dispatch_lock"


def slot_lease_key(document_id: str) -> str:
    return f"docflow:slot_lease:{document_id}"


def doc_lock_key(document_id: str) -> str:
    return f"docflow:doc_lock:{document_id}"


def _default_dispatch_fn(document_id: str, file_path: str, task_id: str) -> None:
    from app.workers.tasks import process_document_task
    process_document_task.apply_async(args=[document_id, file_path], task_id=task_id)


class QueueManager:
    """Coordinates bounded concurrent execution slots and FIFO waiting queue."""

    def __init__(self, dispatch_fn: Optional[Callable[[str, str, str], None]] = None):
        self._dispatch_fn = dispatch_fn or _default_dispatch_fn

    async def enqueue_documents(
        self,
        db,
        redis,
        document_ids: Iterable[str],
    ) -> List[str]:
        """
        Idempotently enqueue documents into the FIFO waiting queue, then promote
        as many as free concurrency slots allow.
        """
        seen = set()
        unique_ids: List[str] = []
        for doc_id in document_ids:
            if doc_id and doc_id not in seen:
                seen.add(doc_id)
                unique_ids.append(doc_id)

        if not unique_ids:
            return []

        docs = await db.document.find_many(
            where={"id": {"in": unique_ids}},
            include={"job": True},
        )
        doc_map = {d.id: d for d in docs}

        enqueued_ids: List[str] = []
        for doc_id in unique_ids:
            doc = doc_map.get(doc_id)
            if not doc or not doc.job:
                continue

            # Never double-enqueue documents already holding an active slot or in-flight
            if doc.status in ("QUEUED", "PROCESSING") and await redis.sismember(ACTIVE_SLOTS_KEY, doc_id):
                logger.info(f"[QUEUE] Skipping duplicate enqueue for active document {doc_id}")
                continue

            if doc.status != "PENDING":
                await db.document.update(where={"id": doc_id}, data={"status": "PENDING"})
                await db.job.update(
                    where={"id": doc.job.id},
                    data={"status": "PENDING", "errorMessage": None, "failedAt": None},
                )

            already_queued = await redis.sismember(QUEUED_SET_KEY, doc_id)
            if not already_queued:
                await redis.sadd(QUEUED_SET_KEY, doc_id)
                await redis.rpush(PENDING_QUEUE_KEY, doc_id)
            enqueued_ids.append(doc_id)

        await self.dispatch_available_slots(db, redis)
        return enqueued_ids

    async def dispatch_available_slots(self, db, redis) -> List[str]:
        """
        Promote waiting documents from PENDING -> QUEUED while active slots < MAX_CONCURRENT_JOBS.
        Protected by a short-lived distributed lock so concurrent callers never over-dispatch.
        """
        lock_token = None
        for _ in range(60):  # bounded ~3s wait
            lock_token = await redis.acquire_lock(DISPATCH_LOCK_KEY, ttl=10)
            if lock_token:
                break
            await asyncio.sleep(0.05)

        if not lock_token:
            logger.debug("[QUEUE] Dispatch lock busy; skipping redundant dispatch")
            return []

        dispatched: List[str] = []
        try:
            await self._prune_finished_slots(db, redis)
            active_count = await redis.scard(ACTIVE_SLOTS_KEY)

            while active_count < settings.MAX_CONCURRENT_JOBS:
                doc_id = await redis.lpop(PENDING_QUEUE_KEY)
                if not doc_id:
                    break

                await redis.srem(QUEUED_SET_KEY, doc_id)

                doc = await db.document.find_unique(
                    where={"id": doc_id},
                    include={"job": True},
                )
                if not doc or not doc.job:
                    continue

                if doc.status in ("COMPLETED", "CANCELLED"):
                    continue

                if doc.status in ("QUEUED", "PROCESSING") and await redis.sismember(ACTIVE_SLOTS_KEY, doc_id):
                    continue

                task_id = str(uuid.uuid4())

                # Reserve slot, lease, and DB state BEFORE pushing to RabbitMQ
                # so the worker never starts before DB reflects the new task_id.
                await redis.sadd(ACTIVE_SLOTS_KEY, doc_id)
                await redis.sadd(LEGACY_ACTIVE_DOCS_KEY, doc_id)
                await redis.set(slot_lease_key(doc_id), task_id, ex=settings.SLOT_LEASE_TTL)

                await db.job.update(
                    where={"id": doc.job.id},
                    data={
                        "celeryTaskId": task_id,
                        "status": "QUEUED",
                        "errorMessage": None,
                        "failedAt": None,
                    },
                )
                await db.document.update(
                    where={"id": doc_id},
                    data={"status": "QUEUED"},
                )

                try:
                    self._dispatch_fn(doc_id, doc.filePath, task_id)
                    dispatched.append(doc_id)
                    active_count += 1
                    logger.info(
                        f"[QUEUE] Dispatched doc={doc_id} task={task_id} "
                        f"(active_slots={active_count}/{settings.MAX_CONCURRENT_JOBS})"
                    )
                except Exception as exc:
                    logger.error(f"[QUEUE] Broker dispatch failed for {doc_id}: {exc}")
                    await redis.srem(ACTIVE_SLOTS_KEY, doc_id)
                    await redis.srem(LEGACY_ACTIVE_DOCS_KEY, doc_id)
                    await redis.delete(slot_lease_key(doc_id))
                    await db.document.update(where={"id": doc_id}, data={"status": "FAILED"})
                    await db.job.update(
                        where={"id": doc.job.id},
                        data={
                            "status": "FAILED",
                            "failedAt": datetime.now(timezone.utc),
                            "errorMessage": f"Queue dispatch failed: {exc}",
                        },
                    )
        finally:
            await redis.release_lock(DISPATCH_LOCK_KEY, lock_token)

        return dispatched

    async def _prune_finished_slots(self, db, redis) -> None:
        """Remove any terminal/deleted documents still lingering in active_slots."""
        active_ids = list(await redis.smembers(ACTIVE_SLOTS_KEY))
        if not active_ids:
            return

        docs = await db.document.find_many(
            where={"id": {"in": active_ids}},
            include={"job": True},
        )
        doc_map = {d.id: d for d in docs}

        for doc_id in active_ids:
            doc = doc_map.get(doc_id)
            if not doc or doc.status not in ("QUEUED", "PROCESSING"):
                logger.info(
                    f"[QUEUE] Pruning non-active slot doc={doc_id} "
                    f"(status={doc.status if doc else 'DELETED'})"
                )
                await redis.srem(ACTIVE_SLOTS_KEY, doc_id)
                await redis.srem(LEGACY_ACTIVE_DOCS_KEY, doc_id)
                await redis.delete(slot_lease_key(doc_id))

    async def release_slot(self, redis, document_id: str) -> None:
        """Release a document's active execution slot and lease."""
        await redis.srem(ACTIVE_SLOTS_KEY, document_id)
        await redis.srem(LEGACY_ACTIVE_DOCS_KEY, document_id)
        await redis.delete(slot_lease_key(document_id))

    async def release_and_dispatch(self, db, redis, document_id: str) -> List[str]:
        """Release the current slot and immediately promote the next queued document."""
        await self.release_slot(redis, document_id)
        return await self.dispatch_available_slots(db, redis)

    async def remove_from_queue(self, redis, document_id: str) -> None:
        """Remove a document completely from waiting queue and active slots."""
        await redis.lrem(PENDING_QUEUE_KEY, 0, document_id)
        await redis.srem(QUEUED_SET_KEY, document_id)
        await self.release_slot(redis, document_id)

    async def refresh_lease(self, redis, document_id: str, task_id: str) -> None:
        """Refresh the worker slot heartbeat lease while processing."""
        await redis.set(slot_lease_key(document_id), task_id, ex=settings.SLOT_LEASE_TTL)

    async def get_queue_positions(self, redis) -> Dict[str, int]:
        """Return 1-based FIFO queue positions for all waiting documents."""
        waiting = await redis.lrange(PENDING_QUEUE_KEY, 0, -1)
        return {doc_id: idx + 1 for idx, doc_id in enumerate(waiting)}

    async def sync_from_db(self, db, redis) -> None:
        """
        Reconcile Redis queue/slot state with PostgreSQL on startup or recovery:
        - Re-registers any DB PENDING docs missing from pending_queue in FIFO order.
        - Re-registers any DB QUEUED/PROCESSING docs missing from active_slots.
        """
        in_flight = await db.document.find_many(
            where={"status": {"in": ["QUEUED", "PROCESSING"]}},
            include={"job": True},
        )
        for doc in in_flight:
            await redis.sadd(ACTIVE_SLOTS_KEY, doc.id)
            await redis.sadd(LEGACY_ACTIVE_DOCS_KEY, doc.id)
            if not await redis.exists(slot_lease_key(doc.id)):
                task_id = doc.job.celeryTaskId if doc.job else doc.id
                await redis.set(slot_lease_key(doc.id), task_id, ex=settings.SLOT_LEASE_TTL)

        pending = await db.document.find_many(
            where={"status": "PENDING"},
            order={"uploadedAt": "asc"},
            include={"job": True},
        )
        for doc in pending:
            if not doc.job:
                continue
            if not await redis.sismember(QUEUED_SET_KEY, doc.id):
                await redis.sadd(QUEUED_SET_KEY, doc.id)
                await redis.rpush(PENDING_QUEUE_KEY, doc.id)

        await self.dispatch_available_slots(db, redis)


queue_manager = QueueManager()
