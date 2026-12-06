"""
Database connection pool manager for Prisma.

In the FastAPI process, we reuse a single long-lived Prisma client protected by
an asyncio.Lock so concurrent requests do not spawn dozens of Prisma query
engine child processes.

In Celery prefork worker processes (where each task runs in a fresh event loop),
each task obtains its own short-lived Prisma client via get_prisma_with_pool()
and disconnects it cleanly in a finally block.
"""
import asyncio
from contextlib import asynccontextmanager
import logging
import sys
from typing import Optional

from prisma import Prisma

logger = logging.getLogger(__name__)

_shared_prisma: Optional[Prisma] = None
_shared_lock: Optional[asyncio.Lock] = None
_shared_loop: Optional[asyncio.AbstractEventLoop] = None


def _get_shared_lock() -> asyncio.Lock:
    global _shared_lock, _shared_loop
    loop = asyncio.get_running_loop()
    if _shared_lock is None or _shared_loop is not loop:
        _shared_lock = asyncio.Lock()
        _shared_loop = loop
    return _shared_lock


def get_prisma_with_pool() -> Prisma:
    """Create a task-scoped Prisma client (used by Celery workers)."""
    return Prisma()


@asynccontextmanager
async def shared_db_session(timeout: int = 30):
    """
    Async context manager yielding a shared, connected Prisma client for the
    FastAPI process. Reconnects safely if disconnected or bound to an old loop.
    """
    global _shared_prisma, _shared_loop
    loop = asyncio.get_running_loop()
    lock = _get_shared_lock()

    async with lock:
        if _shared_prisma is None or _shared_loop is not loop:
            _shared_prisma = Prisma()
            _shared_loop = loop

        if not _shared_prisma.is_connected():
            await connect_prisma_with_timeout(_shared_prisma, timeout=timeout)

        db = _shared_prisma

    yield db


async def close_shared_prisma(timeout: int = 10) -> None:
    """Disconnect the shared FastAPI Prisma client on shutdown."""
    global _shared_prisma
    if _shared_prisma is not None:
        if _shared_prisma.is_connected():
            await disconnect_prisma_with_timeout(_shared_prisma, timeout=timeout)
        _shared_prisma = None


async def connect_prisma_with_timeout(db: Prisma, timeout: int = 30):
    """Connect to Prisma with timeout protection."""
    original_stdout, original_stderr = sys.stdout, sys.stderr
    try:
        if not hasattr(sys.stdout, "fileno"):
            sys.stdout = sys.__stdout__
        if not hasattr(sys.stderr, "fileno"):
            sys.stderr = sys.__stderr__

        await asyncio.wait_for(db.connect(), timeout=timeout)
    except asyncio.TimeoutError:
        raise Exception(f"Database connection timeout after {timeout}s")
    finally:
        sys.stdout, sys.stderr = original_stdout, original_stderr


async def disconnect_prisma_with_timeout(db: Prisma, timeout: int = 10):
    """
    Disconnect from Prisma with timeout protection.

    In Celery prefork workers, SIGINT is set to SIG_IGN and inherited by child
    subprocesses such as prisma-query-engine. Prisma's default disconnect()
    sends SIGINT and calls process.wait(timeout=None), which deadlocks forever.
    We close the async client cleanly, terminate the engine with SIGTERM
    (escalating to SIGKILL if needed), and reap the subprocess.
    """
    from datetime import timedelta

    try:
        if not db.is_connected():
            return

        engine = getattr(db, "_internal_engine", None)
        proc = getattr(engine, "process", None) if engine is not None else None

        if engine is not None and proc is not None:
            db._internal_engine = None
            try:
                await asyncio.wait_for(
                    engine.aclose(timeout=timedelta(seconds=min(timeout, 3))),
                    timeout=min(timeout, 3),
                )
            except Exception:
                pass

            if proc.poll() is None:
                proc.terminate()
                try:
                    await asyncio.to_thread(proc.wait, min(timeout, 3))
                except Exception:
                    proc.kill()
                    try:
                        await asyncio.to_thread(proc.wait, 2)
                    except Exception:
                        pass
            engine.process = None
        else:
            await asyncio.wait_for(
                db.disconnect(timeout=timedelta(seconds=min(timeout, 3))),
                timeout=timeout,
            )
    except asyncio.TimeoutError:
        logger.warning(f"Database disconnection timeout after {timeout}s")
    except Exception as e:
        logger.warning(f"Database disconnection error: {e}")
