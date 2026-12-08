import logging
from datetime import datetime, timezone

from bson import ObjectId

from app.config import PINECONE_EMBEDDING_MODEL
from app.database.mongodb import memory_collection
from app.database.pinecone_db import (
    get_namespace,
    upsert_vectors,
    search_vectors,
    delete_vectors
)
from app.services.pinecone_embedding_service import (
    generate_embedding
)


logger = logging.getLogger(__name__)

MEMORY_SIMILARITY_THRESHOLD = 0.65
MAX_MEMORY_LENGTH = 2000


def format_memory(memory: dict) -> dict:
    return {
        "memory_id": str(memory["_id"]),
        "content": memory["content"],
        "created_at": memory["created_at"]
    }


def save_memory(user_id: str, content: str) -> dict:
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    content = content.strip()

    if not content:
        raise ValueError("Memory cannot be empty")

    if len(content) > MAX_MEMORY_LENGTH:
        raise ValueError("Memory content is too long")

    existing = memory_collection.find_one({
        "user_id": user_id,
        "content": content,
        "embedding_model": PINECONE_EMBEDDING_MODEL
    })

    if existing:
        return format_memory(existing)

    memory_id = ObjectId()
    vector_id = str(memory_id)

    namespace = get_namespace(
        user_id,
        "long-term-memory"
    )

    embedding = generate_embedding(
        content,
        input_type="passage"
    )

    memory = {
        "_id": memory_id,
        "user_id": user_id,
        "content": content,
        "vector_id": vector_id,
        "embedding_model": PINECONE_EMBEDDING_MODEL,
        "embedding_dimensions": len(embedding),
        "created_at": datetime.now(timezone.utc)
    }

    vector = {
        "id": vector_id,
        "values": embedding,
        "metadata": {
            "user_id": user_id,
            "memory_id": vector_id,
            "embedding_model": PINECONE_EMBEDDING_MODEL
        }
    }

    try:
        result = upsert_vectors(
            vectors=[vector],
            namespace=namespace
        )

        if result.get("upsertedCount") != 1:
            raise RuntimeError("Memory vector storage failed")

        memory_collection.insert_one(memory)

    except Exception:
        try:
            delete_vectors(
                vector_ids=[vector_id],
                namespace=namespace
            )
        except Exception:
            logger.exception("Memory vector cleanup failed")

        raise

    return format_memory(memory)


def get_memories(user_id: str) -> list[dict]:
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    memories = memory_collection.find({
        "user_id": user_id
    }).sort([
        ("created_at", -1),
        ("_id", -1)
    ])

    return [
        format_memory(memory)
        for memory in memories
    ]


def retrieve_memories(
    user_id: str,
    question: str,
    limit: int = 3
) -> list[dict]:
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if not question.strip():
        return []

    limit = max(1, min(limit, 10))

    if not memory_collection.find_one(
        {
            "user_id": user_id,
            "embedding_model": PINECONE_EMBEDDING_MODEL
        },
        {"_id": 1}
    ):
        return []

    namespace = get_namespace(
        user_id,
        "long-term-memory"
    )

    query_vector = generate_embedding(
        question,
        input_type="query"
    )

    matches = search_vectors(
        query_vector=query_vector,
        namespace=namespace,
        top_k=limit,
        metadata_filter={
            "user_id": {"$eq": user_id},
            "embedding_model": {
                "$eq": PINECONE_EMBEDDING_MODEL
            }
        }
    )

    memories = []

    for match in matches:
        score = float(match.get("score", 0))

        if score < MEMORY_SIMILARITY_THRESHOLD:
            continue

        memory_id = match.get("id", "")

        if not ObjectId.is_valid(memory_id):
            continue

        memory = memory_collection.find_one({
            "_id": ObjectId(memory_id),
            "user_id": user_id,
            "embedding_model": PINECONE_EMBEDDING_MODEL
        })

        if memory:
            memories.append({
                **format_memory(memory),
                "score": score
            })

    return memories


def delete_memory(
    user_id: str,
    memory_id: str
) -> bool:
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if not ObjectId.is_valid(memory_id):
        raise ValueError("Invalid memory ID")

    memory = memory_collection.find_one({
        "_id": ObjectId(memory_id),
        "user_id": user_id
    })

    if not memory:
        return False

    namespace = get_namespace(
        user_id,
        "long-term-memory"
    )

    delete_vectors(
        vector_ids=[memory["vector_id"]],
        namespace=namespace
    )

    result = memory_collection.delete_one({
        "_id": ObjectId(memory_id),
        "user_id": user_id
    })

    return result.deleted_count == 1