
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


def get_authorized_document_ids(
    user_id: str,
    document_ids: list[str] | None = None
) -> list[str]:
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

    return [
        str(document["_id"])
        for document in documents_collection.find(
            document_filter,
            {"_id": 1}
        )
    ]


def fetch_chunk_records(
    matches: list[dict],
    authorized_ids: list[str],
    user_id: str
) -> list[dict]:
    if not matches:
        return []

    vector_ids = list(dict.fromkeys(
        match["id"] for match in matches
    ))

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
    seen_ids = set()

    for match in matches:
        vector_id = match["id"]

        if vector_id in seen_ids:
            continue

        chunk = chunks_by_vector_id.get(vector_id)

        if chunk is None:
            continue

        results.append({
            "document_id": chunk["document_id"],
            "filename": chunk["filename"],
            "chunk_id": chunk["chunk_id"],
            "text": chunk["text"],
            "score": match["score"]
        })

        seen_ids.add(vector_id)

    return results


def search_document_chunks(
    query_vector: list[float],
    namespace: str,
    document_ids: list[str],
    user_id: str,
    limit: int
) -> list[dict]:
    return search_vectors(
        query_vector=query_vector,
        namespace=namespace,
        top_k=limit,
        metadata_filter={
            "user_id": {
                "$eq": user_id
            },
            "document_id": {
                "$in": document_ids
            }
        }
    )


def search_similar_chunks(
    question: str,
    limit: int = 3,
    document_ids: list[str] | None = None,
    query_vector: list[float] | None = None,
    *,
    user_id: str,
    per_document: bool = False,
    chunks_per_document: int = 2
) -> list[dict]:
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    if limit < 1:
        raise ValueError("Search limit must be positive")

    if chunks_per_document < 1:
        raise ValueError(
            "Chunks per document must be positive"
        )

    authorized_ids = get_authorized_document_ids(
        user_id=user_id,
        document_ids=document_ids
    )

    if not authorized_ids:
        return []

    if query_vector is None:
        query_vector = generate_embedding(
            question,
            input_type="query"
        )

    namespace = get_namespace(
        user_id,
        "pdf-chunks"
    )

    if per_document:
        matches = []

        for document_id in authorized_ids:
            document_matches = search_document_chunks(
                query_vector=query_vector,
                namespace=namespace,
                document_ids=[document_id],
                user_id=user_id,
                limit=chunks_per_document
            )

            matches.extend(document_matches)

    else:
        matches = search_document_chunks(
            query_vector=query_vector,
            namespace=namespace,
            document_ids=authorized_ids,
            user_id=user_id,
            limit=limit
        )

    return fetch_chunk_records(
        matches=matches,
        authorized_ids=authorized_ids,
        user_id=user_id
    )
