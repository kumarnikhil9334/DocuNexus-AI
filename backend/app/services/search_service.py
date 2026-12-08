from bson import ObjectId

from app.config import PINECONE_EMBEDDING_MODEL

from app.database.mongodb import (
    chunks_collection,
    documents_collection
)

from app.database.pinecone_db import (
    get_namespace,
    search_vectors
)

from app.services.pinecone_embedding_service import generate_embedding


def search_similar_chunks(
    question: str,
    limit: int = 3,
    document_ids: list[str] | None = None,
    query_vector: list[float] | None = None,
    *,
    user_id: str
):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if limit < 1:
        raise ValueError("Search limit must be positive")

    document_filter = {
        "user_id": user_id,
        "embedding_provider": "pinecone",
        "embedding_model": PINECONE_EMBEDDING_MODEL
    }

    if document_ids is not None:
        if not document_ids:
            return []

        valid_ids = [
            ObjectId(doc_id)
            for doc_id in document_ids
            if ObjectId.is_valid(doc_id)
        ]

        if not valid_ids:
            return []

        document_filter["_id"] = {
            "$in": valid_ids
        }

    authorized_ids = [
        str(doc["_id"])
        for doc in documents_collection.find(
            document_filter,
            {"_id": 1}
        )
    ]

    if not authorized_ids:
        return []

    if query_vector is None:
        query_vector = generate_embedding(
            question,
            input_type="query"
        )

    namespace = get_namespace(user_id, "pdf-chunks")

    matches = search_vectors(
        query_vector=query_vector,
        namespace=namespace,
        top_k=limit,
        metadata_filter={
            "user_id": {
                "$eq": user_id
            },
            "document_id": {
                "$in": authorized_ids
            }
        }
    )

    if not matches:
        return []

    vector_ids = [
        match["id"]
        for match in matches
    ]

    chunk_records = chunks_collection.find(
        {
            "user_id": user_id,
            "document_id": {
                "$in": authorized_ids
            },
            "vector_id": {
                "$in": vector_ids
            },
            "embedding_model": PINECONE_EMBEDDING_MODEL
        },
        {
            "_id": 0,
            "vector_id": 1,
            "document_id": 1,
            "filename": 1,
            "chunk_id": 1,
            "text": 1
        }
    )

    chunks_by_vector_id = {
        chunk["vector_id"]: chunk
        for chunk in chunk_records
    }

    results = []

    for match in matches:
        chunk = chunks_by_vector_id.get(match["id"])

        if chunk is None:
            continue

        results.append({
            "document_id": chunk["document_id"],
            "filename": chunk["filename"],
            "chunk_id": chunk["chunk_id"],
            "text": chunk["text"],
            "score": match["score"]
        })

    return results