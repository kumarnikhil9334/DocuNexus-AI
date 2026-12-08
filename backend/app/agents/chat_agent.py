from hashlib import sha256

from app.config import PINECONE_EMBEDDING_MODEL

from app.services.pinecone_embedding_service import generate_embedding
from app.services.cache_service import (
    find_cached_answer,
    save_to_cache
)
from app.services.rag_service import generate_rag_answer
from app.services.context_service import resolve_context


def get_document_scope(
    document_ids: list[str],
    *,
    user_id: str
):
    scope = "|".join(
        [user_id, PINECONE_EMBEDDING_MODEL]
        + sorted(set(document_ids))
    )

    return sha256(scope.encode("utf-8")).hexdigest()


def process_question(
    question: str,
    document_ids: list[str] | None = None,
    *,
    user_id: str,
    conversation_id: str | None = None
):
    question = question.strip()

    if not question:
        raise ValueError("Question cannot be empty")

    context = resolve_context(
        question=question,
        user_id=user_id,
        conversation_id=conversation_id,
        document_ids=document_ids
    )

    selected_ids = context["document_ids"]
    conversation_context = context["conversation_context"]
    allow_cache = context["allow_semantic_cache"]
    selection_reason = context["selection_reason"]

    if not selected_ids:
        return {
            "question": question,
            "answer": "Please upload or select a PDF first.",
            "sources": [],
            "document_ids": [],
            "cached": False,
            "response_type": "no_documents"
        }

    document_scope = get_document_scope(
        selected_ids,
        user_id=user_id
    )

    retrieval_question = question

    if conversation_context:
        retrieval_question = (
            f"Relevant conversation context:\n"
            f"{conversation_context[-2000:]}\n\n"
            f"Current question:\n{question}"
        )

    question_embedding = generate_embedding(
        retrieval_question,
        input_type="query"
    )

    if allow_cache and not conversation_context:
        cached_result = find_cached_answer(
            question_embedding=question_embedding,
            document_scope=document_scope,
            user_id=user_id
        )

        if cached_result:
            return {
                "question": question,
                **cached_result,
                "document_ids": selected_ids,
                "cached": True,
                "response_type": "semantic_cache",
                "selection_reason": selection_reason,
                "context_used": False
            }

    result = generate_rag_answer(
        question=question,
        document_ids=selected_ids,
        query_vector=question_embedding,
        user_id=user_id,
        conversation_context=conversation_context,
        retrieval_question=retrieval_question
    )

    if (
        allow_cache
        and not conversation_context
        and result.get("answer")
        and result.get("sources")
    ):
        save_to_cache(
            question=question,
            question_embedding=question_embedding,
            answer=result["answer"],
            sources=result["sources"],
            document_scope=document_scope,
            user_id=user_id
        )

    return {
        "question": question,
        **result,
        "document_ids": selected_ids,
        "cached": False,
        "response_type": "rag",
        "selection_reason": selection_reason,
        "context_used": bool(conversation_context)
    }