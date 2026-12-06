"""
Task Scheduler Module

Runs a periodic background sweep that:
1. Reconciles Redis queue/slot state with PostgreSQL on startup.
2. Reclaims dead worker slots and recovers stuck documents.
3. Dispatches waiting PENDING documents whenever active slots < MAX_CONCURRENT_JOBS.
"""
import asyncio
import logging
from typing import Optional

from celery import Celery
from prisma import Prisma

from app.services.queue_manager import ACTIVE_SLOTS_KEY, PENDING_QUEUE_KEY, queue_manager
from app.services.stuck_document_recovery import StuckDocumentRecovery

logger = logging.getLogger(__name__)


class TaskScheduler:
    """Background scheduler for stuck-document recovery and queue slot advancement."""

    def __init__(
        self,
        db: Optional[Prisma],
        celery_app: Celery,
        health_check_interval: int = 15,
    ):
        self.health_check_interval = health_check_interval
        self.db = db
        self.recovery = StuckDocumentRecovery(db=db, celery_app=celery_app)

        self._running = False
        self._scheduler_task: Optional[asyncio.Task] = None

        logger.info(f"TaskScheduler initialized: interval={health_check_interval}s")

    async def _sync_active_documents_on_startup(self) -> None:
        from app.utils.db_pool import shared_db_session
        from app.utils.redis_client import redis_client

        logger.info("[SCHEDULER] Syncing queue and active slots from database on startup...")
        async with shared_db_session() as db:
            await queue_manager.sync_from_db(db, redis_client)

    async def start(self) -> None:
        if self._running:
            logger.warning("TaskScheduler is already running")
            return

        try:
            await self._sync_active_documents_on_startup()
        except Exception as e:
            logger.error(f"Failed to sync queue state on startup: {e}", exc_info=True)

        self._running = True
        self._scheduler_task = asyncio.create_task(self._scheduler_loop())
        logger.info("TaskScheduler started")

    async def stop(self) -> None:
        if not self._running:
            return

        logger.info("Stopping TaskScheduler...")
        self._running = False

        if self._scheduler_task:
            try:
                await asyncio.wait_for(self._scheduler_task, timeout=10.0)
            except asyncio.TimeoutError:
                logger.warning("TaskScheduler did not stop within timeout, cancelling")
                self._scheduler_task.cancel()
                try:
                    await self._scheduler_task
                except asyncio.CancelledError:
                    pass

        self.recovery.inspector.shutdown()
        logger.info("TaskScheduler stopped")

    async def _scheduler_loop(self) -> None:
        logger.info(f"[SCHEDULER] Recovery & dispatch loop started (interval={self.health_check_interval}s)")

        from app.utils.db_pool import shared_db_session
        from app.utils.redis_client import redis_client

        while self._running:
            try:
                active_count = await redis_client.scard(ACTIVE_SLOTS_KEY)
                waiting_count = await redis_client.llen(PENDING_QUEUE_KEY)
                legacy_count = await redis_client.scard("active_documents")

                if active_count > 0 or waiting_count > 0 or legacy_count > 0:
                    async with shared_db_session() as db:
                        self.recovery.db = db
                        result = await self.recovery.recover_stuck_documents()
                        if (
                            result.stuck_documents_recovered
                            or result.slots_reclaimed
                            or result.promoted
                            or result.errors
                        ):
                            logger.info(
                                f"[SCHEDULER] Sweep: recovered={result.stuck_documents_recovered}, "
                                f"reclaimed={result.slots_reclaimed}, promoted={result.promoted}, "
                                f"errors={len(result.errors)}"
                            )
            except Exception as e:
                logger.exception(f"[SCHEDULER] Unexpected error in recovery loop: {e}")

            try:
                await asyncio.sleep(self.health_check_interval)
            except asyncio.CancelledError:
                logger.info("[SCHEDULER] Recovery loop cancelled")
                break

        logger.info("[SCHEDULER] Recovery loop stopped")
