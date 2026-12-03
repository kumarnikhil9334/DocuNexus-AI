from fastapi import APIRouter, Depends, Query

from app.routes.auth_routes import get_current_user

from app.schemas.conversation_schema import (
    CreateConversationRequest,
    UpdateConversationRequest,
    ConversationResponse,
    ConversationListResponse,
    ConversationHistoryResponse
)

from app.services.conversation_service import (
    create_conversation,
    get_conversations,
    get_conversation_history,
    rename_conversation,
    delete_conversation
)


router = APIRouter(
    prefix="/conversations",
    tags=["Conversations"]
)


# ==========================================
# CREATE NEW CONVERSATION
# ==========================================

@router.post(
    "/",
    response_model=ConversationResponse,
    status_code=201
)
def create_new_conversation(
    request: CreateConversationRequest,
    user=Depends(get_current_user)
):

    return create_conversation(
        user_id=str(user["_id"]),
        title=request.title
    )


# ==========================================
# GET ALL CONVERSATIONS AND SEARCH
# ==========================================

@router.get(
    "/",
    response_model=ConversationListResponse
)
def list_conversations(
    search: str = Query(default="", max_length=150),
    user=Depends(get_current_user)
):

    conversations = get_conversations(
        user_id=str(user["_id"]),
        search=search
    )

    return {
        "conversations": conversations
    }


# ==========================================
# GET COMPLETE CONVERSATION HISTORY
# ==========================================

@router.get(
    "/{conversation_id}",
    response_model=ConversationHistoryResponse
)
def conversation_history(
    conversation_id: str,
    user=Depends(get_current_user)
):

    return get_conversation_history(
        conversation_id=conversation_id,
        user_id=str(user["_id"])
    )


# ==========================================
# RENAME CONVERSATION
# ==========================================

@router.patch(
    "/{conversation_id}",
    response_model=ConversationResponse
)
def update_conversation(
    conversation_id: str,
    request: UpdateConversationRequest,
    user=Depends(get_current_user)
):

    return rename_conversation(
        conversation_id=conversation_id,
        user_id=str(user["_id"]),
        title=request.title
    )


# ==========================================
# DELETE CONVERSATION
# ==========================================

@router.delete("/{conversation_id}")
def remove_conversation(
    conversation_id: str,
    user=Depends(get_current_user)
):

    return delete_conversation(
        conversation_id=conversation_id,
        user_id=str(user["_id"])
    )