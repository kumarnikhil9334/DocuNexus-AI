
import re
from hashlib import sha256
from pathlib import Path

from app.database.mongodb import documents_collection
from app.services.gemini_service import generate_embedding
from app.services.cache_service import (
    find_cached_answer,
    save_to_cache
)
from app.services.rag_service import generate_rag_answer


def clean_filename(filename):
    return re.sub(r"^[a-f0-9]{32}_", "", filename)


def normalize(text):
    return re.sub(r"[\W_]+", " ", text.lower()).strip()


def select_documents(question, document_ids=None):

    documents = list(
        documents_collection.find().sort(
            [("created_at", -1), ("_id", -1)]
        )
    )

    if not documents:
        return []

    # Explicitly selected documents
    if document_ids is not None:
        available_ids = {
            str(doc["_id"]) for doc in documents
        }

        return [
            doc_id for doc_id in document_ids
            if doc_id in available_ids
        ]

    query = normalize(question)

    # Search all documents when explicitly requested
    all_keywords = [
        "all documents",
        "all pdfs",
        "compare all",
        "sabhi pdf",
        "sari pdf"
    ]

    if any(word in query for word in all_keywords):
        return [str(doc["_id"]) for doc in documents]

    # Identify documents using their filenames
    matched_documents = []

    for doc in documents:
        filename = clean_filename(doc["filename"])
        name = normalize(Path(filename).stem)

        if name and name in query:
            matched_documents.append(str(doc["_id"]))

    if matched_documents:
        return matched_documents

    # Avoid guessing when an old document is requested
    old_keywords = [
        "old pdf",
        "previous pdf",
        "purani pdf",
        "old document",
        "previous document"
    ]

    if any(word in query for word in old_keywords):
        raise ValueError(
            "Please specify the old PDF filename "
            "or select it from the document list."
        )

    # Default: latest uploaded PDF
    return [str(documents[0]["_id"])]


def get_document_scope(document_ids):

    scope = "|".join(sorted(set(document_ids)))

    return sha256(
        scope.encode("utf-8")
    ).hexdigest()


def process_question(question, document_ids=None):

    question = question.strip()

    if not question:
        raise ValueError("Question cannot be empty")

    selected_ids = select_documents(
        question,
        document_ids
    )

    if not selected_ids:
        return {
            "question": question,
            "answer": "Please upload or select a PDF first.",
            "sources": [],
            "cached": False,
            "response_type": "no_documents"
        }

    document_scope = get_document_scope(selected_ids)

    question_embedding = generate_embedding(question)

    cached_result = find_cached_answer(
        question_embedding,
        document_scope
    )

    if cached_result:
        return {
            "question": question,
            **cached_result,
            "document_ids": selected_ids,
            "response_type": "semantic_cache"
        }

    result = generate_rag_answer(
        question=question,
        document_ids=selected_ids,
        query_vector=question_embedding
    )

    if result.get("answer") and result.get("sources"):

        save_to_cache(
            question=question,
            question_embedding=question_embedding,
            answer=result["answer"],
            sources=result["sources"],
            document_scope=document_scope
        )

    return {
        "question": question,
        **result,
        "document_ids": selected_ids,
        "cached": False,
        "response_type": "rag"
    }
