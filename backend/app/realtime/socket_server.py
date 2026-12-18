import asyncio
import logging
import re

import socketio

from bson import ObjectId
from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError

from app.database.mongodb import users_collection
from app.utils.security import decode_access_token

from app.utils.cancellation import (
    ChatCancellation,
    ChatCancelled
)

from app.routes.chat_routes import (
    ChatRequest,
    process_chat
)


logger = logging.getLogger(__name__)


# Allowed frontend origins

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://docunexusai-two.vercel.app"
]


sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=ALLOWED_ORIGINS
)


active_chats: dict[
    str,
    tuple[str, ChatCancellation]
] = {}


# Validate authenticated user

async def authenticate_user(token):

    if not isinstance(token, str) or not token:
        return None

    user_id = decode_access_token(token)

    if not user_id or not ObjectId.is_valid(user_id):
        return None

    user = await asyncio.to_thread(
        users_collection.find_one,
        {"_id": ObjectId(user_id)},
        {"_id": 1}
    )

    if not user:
        return None

    return str(user["_id"])


# Establish authenticated connection

@sio.event
async def connect(sid, environ, auth=None):

    if not isinstance(auth, dict):
        return False

    token = auth.get("token")

    try:

        user_id = await authenticate_user(token)

        if not user_id:

            logger.warning(
                "Unauthorized socket connection rejected"
            )

            return False

        await sio.save_session(
            sid,
            {
                "user_id": user_id,
                "token": token
            }
        )

        logger.info(
            "Authenticated socket connected: %s",
            sid
        )

        await sio.emit(
            "connection_status",
            {
                "status": "connected",
                "message": (
                    "Authenticated real-time "
                    "connection established"
                )
            },
            to=sid
        )

    except Exception:

        logger.exception(
            "Socket authentication failed"
        )

        return False


# Handle socket disconnection

@sio.event
async def disconnect(sid, reason=None):

    active_chat = active_chats.get(sid)

    if active_chat:

        request_id, cancellation = active_chat

        cancellation.cancel()

    logger.info(
        "Socket client disconnected: %s",
        sid
    )


# Verify active connection

@sio.on("ping_server")
async def ping_server(sid):

    try:

        session = await sio.get_session(sid)

        user_id = await authenticate_user(
            session.get("token")
        )

        if (
            not user_id
            or user_id != session.get("user_id")
        ):

            await sio.disconnect(sid)

            return

        await sio.emit(
            "pong_server",
            {
                "status": "active",
                "authenticated": True
            },
            to=sid
        )

    except Exception:

        logger.exception(
            "Socket session validation failed"
        )

        await sio.disconnect(sid)


# Send chat error to the current client

async def send_chat_error(
    sid,
    request_id,
    message
):

    await sio.emit(
        "chat_error",
        {
            "request_id": request_id,
            "message": message
        },
        to=sid
    )


# Stop an active chat generation

@sio.on("chat_stop")
async def chat_stop(sid, data=None):

    if not isinstance(data, dict):

        return {
            "accepted": False,
            "message": "Invalid stop request."
        }

    request_id = data.get("request_id")

    active_chat = active_chats.get(sid)

    if not active_chat:

        return {
            "accepted": False,
            "request_id": request_id,
            "message": "No active chat request."
        }

    active_request_id, cancellation = active_chat

    if request_id != active_request_id:

        return {
            "accepted": False,
            "request_id": request_id,
            "message": "Request ID does not match."
        }

    accepted = cancellation.cancel()

    if not accepted:

        return {
            "accepted": False,
            "request_id": request_id,
            "message": "The response is already being finalized."
        }

    logger.info(
        "Cancellation requested: %s",
        request_id
    )

    return {
        "accepted": True,
        "request_id": request_id,
        "message": "Stopping generation..."
    }


# Process real-time chat request

@sio.on("chat_start")
async def chat_start(sid, data=None):

    if not isinstance(data, dict):

        await send_chat_error(
            sid,
            None,
            "Invalid chat request."
        )

        return

    request_id = data.get("request_id")

    if (
        not isinstance(request_id, str)
        or not re.fullmatch(
            r"[a-zA-Z0-9_-]{1,128}",
            request_id
        )
    ):

        await send_chat_error(
            sid,
            None,
            "Invalid request ID."
        )

        return

    # Prevent overlapping requests on the same socket

    if sid in active_chats:

        await send_chat_error(
            sid,
            request_id,
            "A chat request is already running."
        )

        return

    cancellation = ChatCancellation()

    active_chats[sid] = (
        request_id,
        cancellation
    )

    terminal_event = None
    terminal_payload = None
    disconnect_after = False

    try:

        # Verify socket session

        session = await sio.get_session(sid)

        token = session.get("token")

        user_id = await authenticate_user(token)

        if (
            not user_id
            or user_id != session.get("user_id")
        ):

            disconnect_after = True

            raise HTTPException(
                status_code=401,
                detail="Session expired. Please sign in again."
            )

        cancellation.check()

        # Validate incoming chat payload

        request = ChatRequest.model_validate(data)

        if not request.question.strip():

            raise HTTPException(
                status_code=400,
                detail="Question cannot be empty."
            )

        cancellation.check()

        await sio.emit(
            "chat_status",
            {
                "request_id": request_id,
                "status": "processing",
                "message": "Analyzing your knowledge base..."
            },
            to=sid
        )

        loop = asyncio.get_running_loop()

        # Forward generated text to the authenticated socket

        async def emit_token(content):

            cancellation.check()

            if decode_access_token(token) != user_id:

                raise HTTPException(
                    status_code=401,
                    detail="Session expired. Please sign in again."
                )

            await sio.emit(
                "chat_token",
                {
                    "request_id": request_id,
                    "content": content
                },
                to=sid
            )

            cancellation.check()

        # Bridge synchronous Groq streaming to async Socket.IO

        def on_token(content: str):

            cancellation.check()

            if not content:
                return

            future = asyncio.run_coroutine_threadsafe(
                emit_token(content),
                loop
            )

            try:

                future.result(timeout=15)

            except Exception:

                future.cancel()

                raise

            cancellation.check()

        # Process RAG, memory and cache in a separate thread

        result = await asyncio.to_thread(
            process_chat,
            request=request,
            user_id=user_id,
            on_token=on_token,
            cancellation=cancellation
        )

        cancellation.check()

        # Recheck authentication

        if decode_access_token(token) != user_id:

            disconnect_after = True

            raise HTTPException(
                status_code=401,
                detail="Session expired. Please sign in again."
            )

        # Protect final response delivery

        cancellation.begin_commit()

        terminal_event = "chat_complete"

        terminal_payload = {
            **jsonable_encoder(result),
            "request_id": request_id
        }

        logger.info(
            "Streaming chat completed: %s",
            request_id
        )

    # Handle user cancellation

    except ChatCancelled:

        logger.info(
            "Chat generation cancelled: %s",
            request_id
        )

        terminal_event = "chat_cancelled"

        terminal_payload = {
            "request_id": request_id,
            "status": "cancelled",
            "message": "Generation stopped by user."
        }

    except ValidationError:

        terminal_event = "chat_error"

        terminal_payload = {
            "request_id": request_id,
            "message": (
                "Invalid question or document selection."
            )
        }

    except HTTPException as error:

        if error.status_code == 401:
            disconnect_after = True

        message = (
            error.detail
            if error.status_code < 500
            and isinstance(error.detail, str)
            else "Unable to process question."
        )

        terminal_event = "chat_error"

        terminal_payload = {
            "request_id": request_id,
            "message": message
        }

    except Exception:

        logger.exception(
            "Streaming chat failed"
        )

        terminal_event = "chat_error"

        terminal_payload = {
            "request_id": request_id,
            "message": "Unable to generate a response."
        }

    finally:

        # Cancellation takes priority over an ordinary error

        if cancellation.is_cancelled():

            terminal_event = "chat_cancelled"

            terminal_payload = {
                "request_id": request_id,
                "status": "cancelled",
                "message": "Generation stopped by user."
            }

        # Remove only this request from the active registry

        current_chat = active_chats.get(sid)

        if (
            current_chat
            and current_chat[0] == request_id
            and current_chat[1] is cancellation
        ):

            active_chats.pop(sid, None)

        # Send the final event after request cleanup

        if terminal_event and terminal_payload:

            await sio.emit(
                terminal_event,
                terminal_payload,
                to=sid
            )

        if disconnect_after:

            await sio.disconnect(sid)