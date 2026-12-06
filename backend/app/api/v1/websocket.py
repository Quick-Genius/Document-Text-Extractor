import logging
from typing import Optional

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.core.auth import is_clerk_configured, verify_clerk_token
from app.core.config import settings
from app.core.websocket_manager import websocket_manager

router = APIRouter()
logger = logging.getLogger(__name__)


async def get_current_user_id_from_token(token: Optional[str]) -> str:
    if not is_clerk_configured():
        if settings.DEBUG:
            return token or "dev-user-id"
        raise ValueError("Authentication not configured")

    if not token:
        raise ValueError("Missing authentication token")

    return await verify_clerk_token(token)


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: Optional[str] = None):
    user_id: Optional[str] = None
    try:
        user_id = await get_current_user_id_from_token(token)
        await websocket_manager.connect(websocket, user_id)
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")
            if msg_type == "subscribe" and data.get("jobId"):
                await websocket_manager.subscribe(user_id, data["jobId"])
            elif msg_type == "unsubscribe" and data.get("jobId"):
                await websocket_manager.unsubscribe(user_id, data["jobId"])
            elif msg_type == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        if user_id:
            await websocket_manager.disconnect(websocket, user_id)
            logger.info(f"User {user_id} disconnected")
    except Exception as e:
        logger.warning(f"WebSocket connection error: {e}")
        if user_id:
            await websocket_manager.disconnect(websocket, user_id)
        else:
            try:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            except Exception:
                pass
