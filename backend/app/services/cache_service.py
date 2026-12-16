
import logging
from datetime import datetime, timezone

from bson import ObjectId

from app.config import (
    GROQ_MODEL,
    PINECONE_EMBEDDING_MODEL,
    PINECONE_DIMENSION
)

from app.database.mongodb import cache_collection

from app.database.pinecone_db import (
    get_namespace,
    search_vectors,
    upsert_vectors,
    delete_vectors
)


logger = logging.getLogger(__name__)

SIMILARITY_THRESHOLD = 0.90

CACHE_POLICY_VERSION = "document-only-v1"


def build_cache_metadata(user_id, document_scope):
    return {
        "user_id": user_id,
        "document_scope": document_scope,
        "llm_provider": "groq",
        "llm_model": GROQ_MODEL,
        "embedding_provider": "pinecone",
        "embedding_model": PINECONE_EMBEDDING_MODEL,
        "cache_policy_version": CACHE_POLICY_VERSION
    }


def find_cached_answer(
    question_embedding,
    document_scope,
    *,
    user_id: str
):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if len(question_embedding) != PINECONE_DIMENSION:
        raise ValueError("Invalid embedding dimensions")

    namespace = get_namespace(
        user_id,
        "semantic-cache"
    )

    cache_filter = build_cache_metadata(
        user_id,
        document_scope
    )

    metadata_filter = {
        key: {"$eq": value}
        for key, value in cache_filter.items()
    }

    try:
        matches = search_vectors(
            query_vector=question_embedding,
            namespace=namespace,
            top_k=5,
            metadata_filter=metadata_filter
        )

        for match in matches:
            score = match["score"]

            if score < SIMILARITY_THRESHOLD:
                continue

            cache_id = match["id"]

            if not ObjectId.is_valid(cache_id):
                continue

            record = cache_collection.find_one({
                "_id": ObjectId(cache_id),
                **cache_filter
            })

            if record is None:
                continue

            answer = record.get("answer")
            sources = record.get("sources")

            # Do not return answers without document sources.
            if not answer or not answer.strip() or not sources:
                continue

            return {
                "answer": answer,
                "sources": sources,
                "cached": True,
                "similarity_score": score
            }

    except Exception:
        logger.exception("Semantic cache lookup failed")

    return None


def save_to_cache(
    question,
    question_embedding,
    answer,
    sources,
    document_scope,
    *,
    user_id: str
):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if len(question_embedding) != PINECONE_DIMENSION:
        raise ValueError("Invalid embedding dimensions")

    # Cache only answers containing document sources.
    if not answer or not answer.strip() or not sources:
        return

    cache_object_id = ObjectId()
    cache_id = str(cache_object_id)

    namespace = get_namespace(
        user_id,
        "semantic-cache"
    )

    metadata = build_cache_metadata(
        user_id,
        document_scope
    )

    record = {
        "_id": cache_object_id,
        **metadata,
        "question": question,
        "answer": answer,
        "sources": sources,
        "vector_id": cache_id,
        "embedding_dimensions": PINECONE_DIMENSION,
        "created_at": datetime.now(timezone.utc)
    }

    try:
        cache_collection.insert_one(record)

        result = upsert_vectors(
            vectors=[
                {
                    "id": cache_id,
                    "values": question_embedding,
                    "metadata": metadata
                }
            ],
            namespace=namespace
        )

        if result.get("upsertedCount") != 1:
            raise RuntimeError("Cache vector storage failed")

    except Exception:
        logger.exception("Failed to save semantic cache")

        try:
            delete_vectors(
                [cache_id],
                namespace
            )

        except Exception:
            logger.exception("Cache vector cleanup failed")

        try:
            cache_collection.delete_one({
                "_id": cache_object_id,
                "user_id": user_id
            })

        except Exception:
            logger.exception("Cache record cleanup failed")
