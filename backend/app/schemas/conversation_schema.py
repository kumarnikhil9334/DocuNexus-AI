from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


# ==========================================
# CREATE NEW CONVERSATION
# ==========================================

class CreateConversationRequest(BaseModel):

    title: str = Field(
        default="New Chat",
        min_length=1,
        max_length=150
    )


# ==========================================
# UPDATE CONVERSATION TITLE
# ==========================================

class UpdateConversationRequest(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=150
    )


# ==========================================
# CONVERSATION RESPONSE
# ==========================================

class ConversationResponse(BaseModel):

    conversation_id: str
    title: str

    document_ids: list[str] = Field(
        default_factory=list
    )

    message_count: int = 0

    created_at: datetime
    updated_at: datetime


# ==========================================
# MESSAGE SOURCE
# ==========================================

class MessageSource(BaseModel):

    document_id: str
    filename: str
    chunk_id: int
    score: float | None = None


# ==========================================
# CHAT MESSAGE RESPONSE
# ==========================================

class MessageResponse(BaseModel):

    message_id: str
    conversation_id: str

    role: Literal["user", "assistant"]

    content: str

    sources: list[MessageSource] = Field(
        default_factory=list
    )

    document_ids: list[str] = Field(
        default_factory=list
    )

    cached: bool = False
    response_type: str | None = None

    created_at: datetime


# ==========================================
# CONVERSATION LIST
# ==========================================

class ConversationListResponse(BaseModel):

    conversations: list[ConversationResponse]


# ==========================================
# COMPLETE CONVERSATION HISTORY
# ==========================================

class ConversationHistoryResponse(BaseModel):

    conversation: ConversationResponse

    messages: list[MessageResponse]