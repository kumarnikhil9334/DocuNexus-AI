
import re
from pathlib import Path

from app.config import PINECONE_EMBEDDING_MODEL
from app.database.mongodb import documents_collection
from app.services.conversation_service import (
    get_owned_conversation,
    get_recent_messages
)


FOLLOW_UP_KEYWORDS = (
    "this project",
    "this document",
    "this pdf",
    "this system",
    "that project",
    "it",
    "its",
    "they",
    "their",
    "explain more",
    "tell me more",
    "more details",
    "previous answer",
    "continue",
    "above",
    "same project",
    "same document",
    "iske",
    "iska",
    "iski",
    "isme",
    "uska",
    "uske",
    "usme",
    "aur batao",
    "or batao",
    "detail mein",
    "detail mai",
    "samjhao"
)

ALL_DOCUMENT_PATTERNS = (
    r"\ball\s*(?:pdfs?|documents?|files?)\b",
    r"\ball\s+(?:\w+\s+){0,5}(?:pdfs?|documents?|files?)\b",
    r"\beach\s+(?:\w+\s+){0,6}(?:pdfs?|documents?|files?)\b",
    r"\bevery\s+(?:\w+\s+){0,4}(?:pdfs?|documents?|files?)\b",
    r"\bcompare all\b",
    r"\b(?:sabhi|sab|sari|saari|saare|sare)\s*"
    r"(?:pdfs?|documents?|files?)\b",
    r"\b(?:pdfs?|documents?|files?)\s+"
    r"(?:sabhi|sab|sari|saari|saare|sare)\b"
)

OLD_DOCUMENT_KEYWORDS = (
    "old pdf",
    "previous pdf",
    "old document",
    "previous document",
    "purani pdf",
    "purana document",
    "pichli pdf"
)


def normalize_text(text: str) -> str:
    return re.sub(
        r"[\W_]+",
        " ",
        text.lower()
    ).strip()


def contains_keyword(
    text: str,
    keywords: tuple
) -> bool:
    normalized = normalize_text(text)

    return any(
        re.search(
            r"\b" + re.escape(keyword) + r"\b",
            normalized
        )
        for keyword in keywords
    )


def is_follow_up_question(question: str) -> bool:
    return contains_keyword(
        question,
        FOLLOW_UP_KEYWORDS
    )


def is_all_documents_request(question: str) -> bool:
    normalized = normalize_text(question)

    return any(
        re.search(pattern, normalized)
        for pattern in ALL_DOCUMENT_PATTERNS
    )


def is_old_document_request(question: str) -> bool:
    return contains_keyword(
        question,
        OLD_DOCUMENT_KEYWORDS
    )


def get_user_documents(user_id: str) -> list:
    return list(
        documents_collection.find(
            {
                "user_id": user_id,
                "embedding_provider": "pinecone",
                "embedding_model": PINECONE_EMBEDDING_MODEL
            },
            {
                "_id": 1,
                "filename": 1,
                "created_at": 1
            }
        ).sort([
            ("created_at", -1),
            ("_id", -1)
        ])
    )


def find_mentioned_documents(
    question: str,
    documents: list
) -> list[str]:
    normalized_question = normalize_text(question)
    matched_ids = []

    for document in documents:
        filename = document.get("filename", "")

        filename = re.sub(
            r"^[a-f0-9]{32}_",
            "",
            filename
        )

        document_name = normalize_text(
            Path(filename).stem
        )

        if not document_name:
            continue

        pattern = (
            r"\b"
            + re.escape(document_name)
            + r"\b"
        )

        if re.search(pattern, normalized_question):
            matched_ids.append(
                str(document["_id"])
            )

    return matched_ids


def build_conversation_context(
    conversation_id: str,
    user_id: str,
    limit: int = 6,
    max_characters: int = 6000,
    document_ids: list[str] | None = None
) -> str:
    messages = get_recent_messages(
        conversation_id=conversation_id,
        user_id=user_id,
        limit=limit,
        document_ids=document_ids
    )

    context_parts = []
    remaining = max_characters

    for message in reversed(messages):
        if remaining <= 0:
            break

        role = (
            "User"
            if message["role"] == "user"
            else "Assistant"
        )

        content = message["content"][:2000]
        part = f"{role}: {content}"

        if len(part) > remaining:
            part = part[:remaining]

        context_parts.append(part)
        remaining -= len(part) + 2

    context_parts.reverse()

    return "\n\n".join(context_parts)


def resolve_context(
    question: str,
    user_id: str,
    conversation_id: str | None = None,
    document_ids: list[str] | None = None
) -> dict:
    documents = get_user_documents(user_id)

    available_ids = {
        str(document["_id"])
        for document in documents
    }

    previous_document_ids = []

    if conversation_id:
        conversation = get_owned_conversation(
            conversation_id=conversation_id,
            user_id=user_id
        )

        previous_document_ids = [
            document_id
            for document_id in conversation.get(
                "document_ids",
                []
            )
            if document_id in available_ids
        ]

    mentioned_ids = find_mentioned_documents(
        question=question,
        documents=documents
    )

    follow_up = is_follow_up_question(question)
    all_documents = is_all_documents_request(question)

    if document_ids is not None:
        selected_ids = list(
            dict.fromkeys(document_ids)
        )

        if any(
            doc_id not in available_ids
            for doc_id in selected_ids
        ):
            raise ValueError(
                "One or more selected documents "
                "are unavailable for retrieval."
            )

        selection_reason = "manual_selection"

    elif all_documents:
        selected_ids = [
            str(document["_id"])
            for document in documents
        ]

        selection_reason = "all_documents"

    elif mentioned_ids:
        selected_ids = mentioned_ids
        selection_reason = "mentioned_document"

    elif is_old_document_request(question):
        raise ValueError(
            "Please specify the previous PDF filename "
            "or select it from the document list."
        )

    elif previous_document_ids:
        selected_ids = previous_document_ids
        selection_reason = "conversation_document"

    elif documents:
        selected_ids = [
            str(documents[0]["_id"])
        ]

        selection_reason = "latest_document"

    else:
        selected_ids = []
        selection_reason = "no_documents"

    document_changed = (
        set(selected_ids)
        != set(previous_document_ids)
    )

    conversation_context = ""

    if (
        conversation_id
        and previous_document_ids
        and not document_changed
        and selected_ids
    ):
        conversation_context = build_conversation_context(
            conversation_id=conversation_id,
            user_id=user_id,
            document_ids=selected_ids
        )

    allow_semantic_cache = not (
        follow_up
        or conversation_context
        or all_documents
        or len(selected_ids) > 1
    )

    return {
        "document_ids": selected_ids,
        "conversation_context": conversation_context,
        "is_follow_up": follow_up,
        "document_changed": document_changed,
        "selection_reason": selection_reason,
        "allow_semantic_cache": allow_semantic_cache
    }
