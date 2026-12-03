from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.database.mongodb import (
    conversations_collection,
    messages_collection
)


# ==========================================
# VALIDATE OBJECT ID
# ==========================================

def validate_id(value: str):

    if not ObjectId.is_valid(value):
        raise HTTPException(
            status_code=400,
            detail="Invalid ID"
        )

    return ObjectId(value)


# ==========================================
# FORMAT CONVERSATION
# ==========================================

def format_conversation(conversation):

    return {
        "conversation_id": str(conversation["_id"]),
        "title": conversation["title"],
        "document_ids": conversation.get("document_ids", []),
        "message_count": conversation.get("message_count", 0),
        "created_at": conversation["created_at"],
        "updated_at": conversation["updated_at"]
    }


# ==========================================
# FORMAT MESSAGE
# ==========================================

def format_message(message):

    return {
        "message_id": str(message["_id"]),
        "conversation_id": message["conversation_id"],
        "role": message["role"],
        "content": message["content"],
        "sources": message.get("sources", []),
        "document_ids": message.get("document_ids", []),
        "cached": message.get("cached", False),
        "response_type": message.get("response_type"),
        "created_at": message["created_at"]
    }


# ==========================================
# VERIFY CONVERSATION OWNERSHIP
# ==========================================

def get_owned_conversation(
    conversation_id: str,
    user_id: str
):

    object_id = validate_id(conversation_id)

    conversation = conversations_collection.find_one({
        "_id": object_id,
        "user_id": user_id
    })

    if not conversation:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    return conversation


# ==========================================
# CREATE NEW CONVERSATION
# ==========================================

def create_conversation(
    user_id: str,
    title: str = "New Chat"
):

    validate_id(user_id)

    now = datetime.now(timezone.utc)

    conversation = {
        "user_id": user_id,
        "title": title.strip() or "New Chat",
        "document_ids": [],
        "message_count": 0,
        "created_at": now,
        "updated_at": now
    }

    result = conversations_collection.insert_one(
        conversation
    )

    conversation["_id"] = result.inserted_id

    return format_conversation(conversation)


# ==========================================
# GET ALL USER CONVERSATIONS
# ==========================================

def get_conversations(
    user_id: str,
    search: str = ""
):

    import re

    query = {
        "user_id": user_id
    }

    if search.strip():

        query["title"] = {
            "$regex": re.escape(search.strip()[:150]),
            "$options": "i"
        }

    conversations = conversations_collection.find(
        query
    ).sort([
        ("updated_at", -1),
        ("_id", -1)
    ])

    return [
        format_conversation(conversation)
        for conversation in conversations
    ]


# ==========================================
# GET COMPLETE CHAT HISTORY
# ==========================================

def get_conversation_history(
    conversation_id: str,
    user_id: str
):

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    conversation_id = str(conversation["_id"])

    messages = messages_collection.find({
        "conversation_id": conversation_id,
        "user_id": user_id
    }).sort([
        ("created_at", 1),
        ("_id", 1)
    ])

    return {
        "conversation": format_conversation(conversation),

        "messages": [
            format_message(message)
            for message in messages
        ]
    }


# ==========================================
# SAVE CHAT MESSAGE
# ==========================================

def save_message(
    conversation_id: str,
    user_id: str,
    role: str,
    content: str,
    sources: list | None = None,
    document_ids: list[str] | None = None,
    cached: bool = False,
    response_type: str | None = None
):

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    conversation_id = str(conversation["_id"])

    if role not in ["user", "assistant"]:

        raise ValueError("Invalid message role")

    if not content.strip():

        raise ValueError("Message cannot be empty")

    now = datetime.now(timezone.utc)

    message = {
        "conversation_id": conversation_id,
        "user_id": user_id,
        "role": role,
        "content": content,
        "sources": sources or [],
        "document_ids": document_ids or [],
        "cached": cached,
        "response_type": response_type,
        "created_at": now
    }

    result = messages_collection.insert_one(message)

    message["_id"] = result.inserted_id

    update_fields = {
        "updated_at": now
    }

    # Save active document context

    if document_ids is not None:

        update_fields["document_ids"] = document_ids

    try:

        updated = conversations_collection.update_one(
            {
                "_id": conversation["_id"],
                "user_id": user_id
            },
            {
                "$set": update_fields,
                "$inc": {
                    "message_count": 1
                }
            }
        )

        if updated.matched_count == 0:

            raise HTTPException(
                status_code=404,
                detail="Conversation not found"
            )

    except Exception:

        messages_collection.delete_one({
            "_id": result.inserted_id,
            "user_id": user_id
        })

        raise

    # Automatically generate title from first question

    if role == "user":

        title = " ".join(content.split())

        if len(title) > 60:

            title = title[:57] + "..."

        conversations_collection.update_one(
            {
                "_id": conversation["_id"],
                "user_id": user_id,
                "title": "New Chat"
            },
            {
                "$set": {
                    "title": title
                }
            }
        )

    return format_message(message)


# ==========================================
# GET RECENT MESSAGES FOR AI CONTEXT
# ==========================================

def get_recent_messages(
    conversation_id: str,
    user_id: str,
    limit: int = 10
):

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    limit = max(1, min(limit, 50))

    messages = list(
        messages_collection.find({
            "conversation_id": str(conversation["_id"]),
            "user_id": user_id
        }).sort([
            ("created_at", -1),
            ("_id", -1)
        ]).limit(limit)
    )

    messages.reverse()

    return [
        {
            "role": message["role"],
            "content": message["content"]
        }
        for message in messages
    ]


# ==========================================
# RENAME CONVERSATION
# ==========================================

def rename_conversation(
    conversation_id: str,
    user_id: str,
    title: str
):

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    title = title.strip()

    if not title or len(title) > 150:

        raise HTTPException(
            status_code=400,
            detail="Invalid conversation title"
        )

    conversations_collection.update_one(
        {
            "_id": conversation["_id"],
            "user_id": user_id
        },
        {
            "$set": {
                "title": title,
                "updated_at": datetime.now(timezone.utc)
            }
        }
    )

    return format_conversation(
        get_owned_conversation(
            conversation_id,
            user_id
        )
    )


# ==========================================
# DELETE CONVERSATION
# ==========================================

def delete_conversation(
    conversation_id: str,
    user_id: str
):

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    conversation_id = str(conversation["_id"])

    conversations_collection.delete_one({
        "_id": conversation["_id"],
        "user_id": user_id
    })

    messages_collection.delete_many({
        "conversation_id": conversation_id,
        "user_id": user_id
    })

    return {
        "message": "Conversation deleted successfully",
        "conversation_id": conversation_id
    }