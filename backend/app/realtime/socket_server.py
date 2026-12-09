import asyncio
import logging
import re

from threading import Event

import socketio

from bson import ObjectId
from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError

from app.database.mongodb import users_collection
from app.utils.security import decode_access_token

from app.routes.chat_routes import (
    ChatRequest,
    process_chat
)


logger = logging.getLogger(__name__)


ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173"
]


sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=ALLOWED_ORIGINS
)


active_chats: dict[str, Event] = {}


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

    cancellation = active_chats.get(sid)

    if cancellation:
        cancellation.set()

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

    cancellation = Event()

    active_chats[sid] = cancellation

    try:

        # Verify socket session

        session = await sio.get_session(sid)

        token = session.get("token")

        user_id = await authenticate_user(token)

        if (
            not user_id
            or user_id != session.get("user_id")
        ):

            await send_chat_error(
                sid,
                request_id,
                "Session expired. Please sign in again."
            )

            await sio.disconnect(sid)

            return

        # Validate incoming chat payload

        request = ChatRequest.model_validate(data)

        if not request.question.strip():

            await send_chat_error(
                sid,
                request_id,
                "Question cannot be empty."
            )

            return

        if cancellation.is_set():
            return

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

            if cancellation.is_set():
                raise RuntimeError("Socket disconnected")

            if decode_access_token(token) != user_id:
                raise RuntimeError("Socket session expired")

            await sio.emit(
                "chat_token",
                {
                    "request_id": request_id,
                    "content": content
                },
                to=sid
            )

        # Bridge synchronous Groq streaming to async Socket.IO

        def on_token(content: str):

            if cancellation.is_set():
                raise RuntimeError("Socket disconnected")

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

        # Process RAG, memory and cache without blocking the event loop

        result = await asyncio.to_thread(
            process_chat,
            request=request,
            user_id=user_id,
            on_token=on_token
        )

        if cancellation.is_set():
            return

        # Recheck token before returning the complete answer

        if decode_access_token(token) != user_id:

            await send_chat_error(
                sid,
                request_id,
                "Session expired. Please sign in again."
            )

            await sio.disconnect(sid)

            return

        # Return complete answer, sources and conversation metadata

        await sio.emit(
            "chat_complete",
            {
                **jsonable_encoder(result),
                "request_id": request_id
            },
            to=sid
        )

        logger.info(
            "Streaming chat completed: %s",
            request_id
        )

    except ValidationError:

        if not cancellation.is_set():

            await send_chat_error(
                sid,
                request_id,
                "Invalid question or document selection."
            )

    except HTTPException as error:

        if not cancellation.is_set():

            message = (
                error.detail
                if error.status_code < 500
                and isinstance(error.detail, str)
                else "Unable to process question."
            )

            await send_chat_error(
                sid,
                request_id,
                message
            )

    except Exception:

        logger.exception(
            "Streaming chat failed"
        )

        if not cancellation.is_set():

            await send_chat_error(
                sid,
                request_id,
                "Unable to generate a response."
            )

    finally:

        cancellation.set()

        if active_chats.get(sid) is cancellation:
            active_chats.pop(sid, None)