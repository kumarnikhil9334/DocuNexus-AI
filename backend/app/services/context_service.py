import re

from pathlib import Path

from app.database.mongodb import documents_collection

from app.services.conversation_service import (
    get_owned_conversation,
    get_recent_messages
)


# ==========================================
# NORMALIZE TEXT
# ==========================================

def normalize_text(text: str):

    return re.sub(
        r"[\W_]+",
        " ",
        text.lower()
    ).strip()


# ==========================================
# DETECT FOLLOW-UP QUESTIONS
# ==========================================

def is_follow_up_question(question: str):

    question = normalize_text(question)

    follow_up_keywords = [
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
    ]

    return any(
        re.search(
            r"\b" + re.escape(keyword) + r"\b",
            question
        )
        for keyword in follow_up_keywords
    )


# ==========================================
# DETECT ALL DOCUMENT REQUEST
# ==========================================

def is_all_documents_request(question: str):

    question = normalize_text(question)

    keywords = [
        "all documents",
        "all pdfs",
        "compare all",
        "sabhi pdf",
        "sari pdf",
        "saari pdf",
        "sabhi documents"
    ]

    return any(
        keyword in question
        for keyword in keywords
    )


# ==========================================
# DETECT OLD DOCUMENT REQUEST
# ==========================================

def is_old_document_request(question: str):

    question = normalize_text(question)

    keywords = [
        "old pdf",
        "previous pdf",
        "old document",
        "previous document",
        "purani pdf",
        "purana document",
        "pichli pdf"
    ]

    return any(
        keyword in question
        for keyword in keywords
    )


# ==========================================
# GET USER DOCUMENTS
# ==========================================

def get_user_documents(user_id: str):

    return list(
        documents_collection.find(
            {"user_id": user_id},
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


# ==========================================
# FIND DOCUMENTS MENTIONED IN QUESTION
# ==========================================

def find_mentioned_documents(
    question: str,
    documents: list
):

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


# ==========================================
# FORMAT RECENT CONVERSATION CONTEXT
# ==========================================

def build_conversation_context(
    conversation_id: str,
    user_id: str,
    limit: int = 6,
    max_characters: int = 6000
):

    messages = get_recent_messages(
        conversation_id=conversation_id,
        user_id=user_id,
        limit=limit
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


# ==========================================
# RESOLVE DOCUMENT AND CHAT CONTEXT
# ==========================================

def resolve_context(
    question: str,
    user_id: str,
    conversation_id: str | None = None,
    document_ids: list[str] | None = None
):

    documents = get_user_documents(user_id)

    available_ids = {
        str(document["_id"])
        for document in documents
    }

    previous_document_ids = []

    # Load existing conversation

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

    # ======================================
    # PRIORITY 1: EXPLICIT DOCUMENT SELECTION
    # ======================================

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
                "are unavailable."
            )

        selection_reason = "manual_selection"

    # ======================================
    # PRIORITY 2: ALL DOCUMENTS
    # ======================================

    elif is_all_documents_request(question):

        selected_ids = [
            str(document["_id"])
            for document in documents
        ]

        selection_reason = "all_documents"

    # ======================================
    # PRIORITY 3: DOCUMENT NAME IN QUESTION
    # ======================================

    elif mentioned_ids:

        selected_ids = mentioned_ids

        selection_reason = "mentioned_document"

    # ======================================
    # PRIORITY 4: OLD DOCUMENT REQUEST
    # ======================================

    elif is_old_document_request(question):

        raise ValueError(
            "Please specify the previous PDF filename "
            "or select it from the document list."
        )

    # ======================================
    # PRIORITY 5: ACTIVE CONVERSATION PDF
    # ======================================

    elif previous_document_ids:

        selected_ids = previous_document_ids

        selection_reason = "conversation_document"

    # ======================================
    # PRIORITY 6: LATEST UPLOADED PDF
    # ======================================

    elif documents:

        selected_ids = [
            str(documents[0]["_id"])
        ]

        selection_reason = "latest_document"

    else:

        selected_ids = []

        selection_reason = "no_documents"

    # Detect document switching

    document_changed = (
        set(selected_ids)
        != set(previous_document_ids)
    )

    conversation_context = ""

    # Use previous chat only when document scope matches

    if (
        conversation_id
        and previous_document_ids
        and not document_changed
        and selected_ids
    ):

        conversation_context = (
            build_conversation_context(
                conversation_id=conversation_id,
                user_id=user_id
            )
        )

    # Avoid reusing context-independent cached answers
    # when previous conversation can affect the answer

    allow_semantic_cache = not (
        follow_up or conversation_context
    )

    return {
        "document_ids": selected_ids,

        "conversation_context": conversation_context,

        "is_follow_up": follow_up,

        "document_changed": document_changed,

        "selection_reason": selection_reason,

        "allow_semantic_cache": allow_semantic_cache
    }