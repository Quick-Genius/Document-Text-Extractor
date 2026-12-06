import json
import uuid
import redis.asyncio as redis
from app.core.config import settings

_RELEASE_LOCK_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""


def _build_redis_url() -> str:
    """Build Redis URL from settings."""
    if settings.REDIS_URL:
        return settings.REDIS_URL
    if settings.REDIS_PASSWORD:
        return f"redis://:{settings.REDIS_PASSWORD}@{settings.REDIS_HOST}:{settings.REDIS_PORT}/{settings.REDIS_DB}"
    return f"redis://{settings.REDIS_HOST}:{settings.REDIS_PORT}/{settings.REDIS_DB}"


class _BaseRedisOps:
    """Shared async Redis operations used by both FastAPI and Celery clients."""
    redis = None

    async def _ensure_connected(self):
        raise NotImplementedError

    async def ping(self):
        await self._ensure_connected()
        return await self.redis.ping()

    async def get(self, key):
        await self._ensure_connected()
        return await self.redis.get(key)

    async def set(self, key, value, ex=None, nx=False):
        await self._ensure_connected()
        return await self.redis.set(key, value, ex=ex, nx=nx)

    async def exists(self, key) -> int:
        await self._ensure_connected()
        return await self.redis.exists(key)

    async def hgetall(self, key):
        await self._ensure_connected()
        return await self.redis.hgetall(key)

    async def hset(self, key, mapping):
        await self._ensure_connected()
        return await self.redis.hset(key, mapping=mapping)

    async def publish(self, channel, message):
        await self._ensure_connected()
        payload = json.dumps(message) if not isinstance(message, str) else message
        return await self.redis.publish(channel, payload)

    async def subscribe(self, pattern: str):
        await self._ensure_connected()
        pubsub = self.redis.pubsub()
        if "*" in pattern or "?" in pattern:
            await pubsub.psubscribe(pattern)
        else:
            await pubsub.subscribe(pattern)
        return pubsub

    async def expire(self, key, time):
        await self._ensure_connected()
        return await self.redis.expire(key, time)

    async def delete(self, *keys):
        await self._ensure_connected()
        if keys:
            return await self.redis.delete(*keys)
        return 0

    async def sadd(self, key, *values):
        await self._ensure_connected()
        if not values:
            return 0
        return await self.redis.sadd(key, *values)

    async def srem(self, key, *values):
        await self._ensure_connected()
        if not values:
            return 0
        return await self.redis.srem(key, *values)

    async def scard(self, key):
        await self._ensure_connected()
        return await self.redis.scard(key)

    async def smembers(self, key):
        await self._ensure_connected()
        return await self.redis.smembers(key)

    async def sismember(self, key, value) -> bool:
        await self._ensure_connected()
        return bool(await self.redis.sismember(key, value))

    async def rpush(self, key, *values):
        await self._ensure_connected()
        if not values:
            return 0
        return await self.redis.rpush(key, *values)

    async def lpop(self, key):
        await self._ensure_connected()
        return await self.redis.lpop(key)

    async def lrange(self, key, start: int = 0, end: int = -1):
        await self._ensure_connected()
        return await self.redis.lrange(key, start, end)

    async def lrem(self, key, count: int, value):
        await self._ensure_connected()
        return await self.redis.lrem(key, count, value)

    async def llen(self, key):
        await self._ensure_connected()
        return await self.redis.llen(key)

    async def acquire_lock(self, key: str, ttl: int = 10) -> str | None:
        """Acquire a TTL-bounded distributed lock; returns lock token or None."""
        await self._ensure_connected()
        token = str(uuid.uuid4())
        acquired = await self.redis.set(key, token, ex=ttl, nx=True)
        return token if acquired else None

    async def release_lock(self, key: str, token: str | None) -> bool:
        """Safely release a distributed lock only if we still own the token."""
        if not token:
            return False
        await self._ensure_connected()
        res = await self.redis.eval(_RELEASE_LOCK_LUA, 1, key, token)
        return bool(res)


class RedisClient(_BaseRedisOps):
    """
    Long-lived Redis client for the FastAPI process (lifespan-managed).
    NOT safe for Celery workers — use create_task_redis() instead.
    """
    def __init__(self):
        self.redis = None

    async def connect(self):
        if self.redis:
            return
        self.redis = redis.from_url(
            _build_redis_url(),
            encoding="utf-8",
            decode_responses=True,
        )

    async def _ensure_connected(self):
        if not self.redis:
            await self.connect()

    async def disconnect(self):
        if self.redis:
            await self.redis.aclose()
            self.redis = None


class TaskRedisClient(_BaseRedisOps):
    """
    Short-lived, task-scoped Redis client for Celery workers.
    Each Celery task creates one via create_task_redis() and closes it in finally.
    """
    def __init__(self):
        self.redis = redis.from_url(
            _build_redis_url(),
            encoding="utf-8",
            decode_responses=True,
        )

    async def _ensure_connected(self):
        return

    async def close(self):
        if self.redis:
            try:
                await self.redis.aclose()
            except Exception:
                pass
            try:
                await self.redis.connection_pool.disconnect()
            except Exception:
                pass
            self.redis = None


def create_task_redis() -> TaskRedisClient:
    """Factory: create a short-lived Redis connection for a single Celery task."""
    return TaskRedisClient()


# Global singleton — used only by the FastAPI process (lifespan-managed)
redis_client = RedisClient()
