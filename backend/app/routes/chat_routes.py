
import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.agents.chat_agent import process_question


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/chat",
    tags=["Chat"]
)


class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=4000
    )

    document_ids: list[str] | None = None


@router.post("/")
def chat(request: ChatRequest):

    try:
        return process_question(
            question=request.question,
            document_ids=request.document_ids
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except Exception as error:

        logger.exception("Chat processing failed")

        raise HTTPException(
            status_code=500,
            detail="Unable to process question"
        ) from error
