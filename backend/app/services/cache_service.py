from math import sqrt
from datetime import datetime, timezone

from bson import ObjectId

from app.database.mongodb import cache_collection
from app.config import GEMINI_MODEL, GEMINI_EMBEDDING_MODEL


SIMILARITY_THRESHOLD = 0.90


# Calculate cosine similarity
def cosine_similarity(vector1, vector2):

    if len(vector1) != len(vector2):
        return 0.0

    dot_product = sum(
        a * b for a, b in zip(vector1, vector2)
    )

    norm1 = sqrt(sum(a * a for a in vector1))
    norm2 = sqrt(sum(b * b for b in vector2))

    if norm1 == 0 or norm2 == 0:
        return 0.0

    return dot_product / (norm1 * norm2)


# Search authenticated user's cached answers
def find_cached_answer(
    question_embedding,
    document_scope,
    *,
    user_id: str
):

    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    best_match = None
    best_score = 0.0

    cached_records = cache_collection.find({
        "user_id": user_id,
        "document_scope": document_scope,
        "llm_model": GEMINI_MODEL,
        "embedding_model": GEMINI_EMBEDDING_MODEL
    })

    for record in cached_records:

        score = cosine_similarity(
            question_embedding,
            record["embedding"]
        )

        if (
            score >= SIMILARITY_THRESHOLD
            and score > best_score
        ):
            best_score = score
            best_match = record

    if best_match:
        return {
            "answer": best_match["answer"],
            "sources": best_match["sources"],
            "cached": True,
            "similarity_score": best_score
        }

    return None


# Save newly generated answer with user ownership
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

    cache_collection.insert_one({
        "user_id": user_id,
        "question": question,
        "embedding": question_embedding,
        "answer": answer,
        "sources": sources,
        "document_scope": document_scope,
        "llm_model": GEMINI_MODEL,
        "embedding_model": GEMINI_EMBEDDING_MODEL,
        "created_at": datetime.now(timezone.utc)
    })