"""
Celery Inspector Wrapper Module

Queries Celery workers for active and reserved tasks (and worker liveness) so
recovery sweeps can distinguish slow running/queued tasks from genuinely dead ones.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import logging
from typing import Any, Dict, List, Set

from celery import Celery
from celery.app.control import Inspect

logger = logging.getLogger(__name__)


class CeleryInspector:
    """Wrapper class for querying Celery worker state."""

    def __init__(self, celery_app: Celery, timeout: int = 5):
        self.celery_app = celery_app
        self.timeout = timeout
        self._executor = ThreadPoolExecutor(max_workers=1)

    def _get_inspector(self) -> Inspect:
        return self.celery_app.control.inspect(timeout=min(self.timeout, 3))

    async def get_active_tasks(self) -> List[Dict[str, Any]]:
        """Get currently executing tasks across all Celery workers."""
        try:
            loop = asyncio.get_running_loop()
            inspector = self._get_inspector()
            active_tasks_dict = await asyncio.wait_for(
                loop.run_in_executor(self._executor, inspector.active),
                timeout=self.timeout,
            )
            return self._flatten_task_dict(active_tasks_dict)
        except (asyncio.TimeoutError, FuturesTimeoutError):
            logger.warning(f"Celery active inspect timed out after {self.timeout}s")
            return []
        except Exception as e:
            logger.error(f"Failed to inspect active Celery tasks: {e}")
            return []

    async def get_known_task_ids(self) -> tuple[Set[str], bool]:
        """
        Return (set of active + reserved task IDs, workers_reachable).
        If workers_reachable is False, callers must NOT treat tasks as dead merely
        because the inspect call timed out under heavy CPU load.
        """
        try:
            loop = asyncio.get_running_loop()
            inspector = self._get_inspector()

            def _fetch():
                active = inspector.active()
                reserved = inspector.reserved()
                return active, reserved

            active_dict, reserved_dict = await asyncio.wait_for(
                loop.run_in_executor(self._executor, _fetch),
                timeout=self.timeout,
            )

            if active_dict is None and reserved_dict is None:
                return set(), False

            known: Set[str] = set()
            for task in self._flatten_task_dict(active_dict):
                if task.get("id"):
                    known.add(task["id"])
            for task in self._flatten_task_dict(reserved_dict):
                if task.get("id"):
                    known.add(task["id"])
            return known, True
        except (asyncio.TimeoutError, FuturesTimeoutError):
            logger.warning(f"Celery inspect timed out after {self.timeout}s")
            return set(), False
        except Exception as e:
            logger.error(f"Failed to inspect Celery tasks: {e}")
            return set(), False

    @staticmethod
    def _flatten_task_dict(tasks_dict: Any) -> List[Dict[str, Any]]:
        if not tasks_dict:
            return []
        all_tasks: List[Dict[str, Any]] = []
        for worker_name, tasks in tasks_dict.items():
            for task in tasks or []:
                all_tasks.append({
                    "id": task.get("id"),
                    "name": task.get("name"),
                    "worker": worker_name,
                    "worker_pid": task.get("worker_pid"),
                    "args": task.get("args", []),
                    "kwargs": task.get("kwargs", {}),
                })
        return all_tasks

    def shutdown(self):
        self._executor.shutdown(wait=False)
