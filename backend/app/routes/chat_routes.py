import logging

from typing import Callable

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field

from app.agents.chat_agent import process_question
from app.routes.auth_routes import get_current_user

from app.utils.cancellation import (
    ChatCancellation,
    ChatCancelled
)

from app.services.conversation_service import (
    create_conversation,
    get_owned_conversation,
    save_message
)


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/chat",
    tags=["Chat"]
)


MEMORY_RESPONSE_TYPES = {
    "memory_saved",
    "memory_recall"
}


class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=4000
    )

    document_ids: list[str] | None = None

    conversation_id: str | None = None


# Common chat processing for REST API and Socket.IO

def process_chat(
    request: ChatRequest,
    *,
    user_id: str,
    on_token: Callable[[str], None] | None = None,
    cancellation: ChatCancellation | None = None
) -> dict:

    try:

        if cancellation is not None:
            cancellation.check()

        question = request.question.strip()

        if not question:

            raise ValueError(
                "Question cannot be empty"
            )

        conversation_id = request.conversation_id

        previous_document_ids = []

        # Verify existing conversation ownership

        if conversation_id:

            conversation = get_owned_conversation(
                conversation_id=conversation_id,
                user_id=user_id
            )

            conversation_id = str(
                conversation["_id"]
            )

            previous_document_ids = conversation.get(
                "document_ids",
                []
            )

        if cancellation is not None:
            cancellation.check()

        # Process question with streaming and cancellation

        result = process_question(
            question=question,
            document_ids=request.document_ids,
            user_id=user_id,
            conversation_id=conversation_id,
            on_token=on_token,
            cancellation=cancellation
        )

        # Prevent cancelled responses from being saved

        if cancellation is not None:
            cancellation.check()

        response_type = result.get("response_type")

        # Do not create empty conversations

        if response_type == "no_documents":

            return {
                **result,
                "conversation_id": conversation_id
            }

        # Protect the database persistence stage

        if cancellation is not None:
            cancellation.begin_commit()

        # Create conversation when required

        if not conversation_id:

            conversation = create_conversation(
                user_id=user_id,
                title="New Chat"
            )

            conversation_id = conversation[
                "conversation_id"
            ]

        # Preserve document context for memory responses

        is_memory_response = (
            response_type in MEMORY_RESPONSE_TYPES
        )

        active_document_ids = (
            None
            if is_memory_response
            else result.get("document_ids", [])
        )

        # Save user question

        user_message = save_message(
            conversation_id=conversation_id,
            user_id=user_id,
            role="user",
            content=question,
            document_ids=active_document_ids
        )

        # Save complete AI response

        assistant_message = save_message(
            conversation_id=conversation_id,
            user_id=user_id,
            role="assistant",
            content=(
                result.get("answer")
                or "No answer returned."
            ),
            sources=result.get("sources") or [],
            document_ids=active_document_ids,
            cached=result.get("cached", False),
            response_type=response_type
        )

        # Return final response with conversation details

        return {
            **result,

            "document_ids": (
                previous_document_ids
                if is_memory_response
                else active_document_ids
            ),

            "conversation_id": conversation_id,

            "user_message_id": user_message[
                "message_id"
            ],

            "assistant_message_id": assistant_message[
                "message_id"
            ]
        }

    except ChatCancelled:

        logger.info(
            "Chat generation cancelled by user"
        )

        raise

    except HTTPException:
        raise

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except Exception as error:

        logger.exception(
            "Chat processing failed"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to process question"
        ) from error


# Existing authenticated REST chat endpoint

@router.post("/")
def chat(
    request: ChatRequest,
    user=Depends(get_current_user)
):

    return process_chat(
        request=request,
        user_id=str(user["_id"])
    )