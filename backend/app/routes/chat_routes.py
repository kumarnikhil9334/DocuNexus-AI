import logging

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field

from app.agents.chat_agent import process_question
from app.routes.auth_routes import get_current_user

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


# ==========================================
# CHAT REQUEST SCHEMA
# ==========================================

class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=4000
    )

    document_ids: list[str] | None = None

    conversation_id: str | None = None


# ==========================================
# CHAT ENDPOINT
# ==========================================

@router.post("/")
def chat(
    request: ChatRequest,
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    try:

        question = request.question.strip()

        if not question:

            raise ValueError(
                "Question cannot be empty"
            )

        conversation_id = request.conversation_id

        # ======================================
        # VERIFY CONVERSATION OWNERSHIP
        # ======================================

        if conversation_id:

            conversation = get_owned_conversation(
                conversation_id=conversation_id,
                user_id=user_id
            )

            conversation_id = str(
                conversation["_id"]
            )

        # ======================================
        # PROCESS QUESTION WITH CHAT CONTEXT
        # ======================================

        result = process_question(
            question=question,
            document_ids=request.document_ids,
            user_id=user_id,
            conversation_id=conversation_id
        )

        # ======================================
        # CHECK DOCUMENT AVAILABILITY
        # ======================================

        if result.get("response_type") == "no_documents":

            return {
                **result,
                "conversation_id": conversation_id
            }

        # ======================================
        # CREATE CONVERSATION IF REQUIRED
        # ======================================

        if not conversation_id:

            conversation = create_conversation(
                user_id=user_id,
                title="New Chat"
            )

            conversation_id = conversation[
                "conversation_id"
            ]

        active_document_ids = result.get(
            "document_ids",
            []
        )

        # ======================================
        # SAVE USER QUESTION
        # ======================================

        user_message = save_message(
            conversation_id=conversation_id,
            user_id=user_id,
            role="user",
            content=question,
            document_ids=active_document_ids
        )

        # ======================================
        # SAVE AI RESPONSE
        # ======================================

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
            response_type=result.get("response_type")
        )

        # ======================================
        # RETURN COMPLETE RESPONSE
        # ======================================

        return {
            **result,

            "conversation_id": conversation_id,

            "user_message_id": user_message[
                "message_id"
            ],

            "assistant_message_id": assistant_message[
                "message_id"
            ]
        }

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