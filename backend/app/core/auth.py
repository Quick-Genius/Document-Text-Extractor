import asyncio
import logging
from functools import lru_cache
from typing import Optional

from fastapi import Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

from app.core.config import settings

logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)


def is_clerk_configured() -> bool:
    return bool(settings.CLERK_SECRET_KEY or settings.CLERK_FRONTEND_API)


@lru_cache(maxsize=1)
def _get_jwk_client() -> jwt.PyJWKClient:
    if settings.CLERK_FRONTEND_API:
        base = settings.CLERK_FRONTEND_API.rstrip("/")
        if not base.startswith("http"):
            base = f"https://{base}"
        return jwt.PyJWKClient(
            f"{base}/.well-known/jwks.json",
            cache_jwk_set=True,
            lifespan=3600,
        )

    return jwt.PyJWKClient(
        "https://api.clerk.com/v1/jwks",
        headers={"Authorization": f"Bearer {settings.CLERK_SECRET_KEY}"},
        cache_jwk_set=True,
        lifespan=3600,
    )


async def verify_clerk_token(raw_token: str) -> str:
    """Verify a Clerk session JWT and return the Clerk user ID (`sub`)."""
    try:
        jwk_client = _get_jwk_client()
        signing_key = await asyncio.to_thread(
            jwk_client.get_signing_key_from_jwt, raw_token
        )
        payload = jwt.decode(
            raw_token,
            signing_key.key,
            algorithms=["RS256"],
            leeway=10,
            options={"verify_aud": False},
        )
        user_id = payload.get("sub")
        if not user_id or not isinstance(user_id, str):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token: missing subject",
            )
        return user_id
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired",
        )
    except Exception as e:
        logger.warning(f"Clerk JWT verification failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )


async def get_current_user_id(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    token: Optional[str] = Query(None),
) -> str:
    """
    Authenticate requests via Clerk JWT (`Authorization: Bearer <token>` or `?token=<token>`).
    Falls back to `dev-user-id` only when Clerk is not configured and DEBUG=True.
    """
    raw_token = credentials.credentials if credentials else token

    if not is_clerk_configured():
        if settings.DEBUG:
            return "dev-user-id"
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication not configured",
        )

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
        )

    return await verify_clerk_token(raw_token)
