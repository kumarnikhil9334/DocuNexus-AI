from bson import ObjectId

from app.database.mongodb import (
    chunks_collection,
    documents_collection
)

from app.services.gemini_service import generate_embedding


def search_similar_chunks(
    question: str,
    limit: int = 3,
    document_ids: list[str] | None = None,
    query_vector: list[float] | None = None,
    *,
    user_id: str
):

    # Validate user ID
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    # Find documents owned by the current user
    document_filter = {
        "user_id": user_id
    }

    # Filter selected documents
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

    # Get authorized document IDs
    authorized_ids = [
        str(doc["_id"])
        for doc in documents_collection.find(
            document_filter,
            {"_id": 1}
        )
    ]

    if not authorized_ids:
        return []

    # Generate question embedding if required
    if query_vector is None:
        query_vector = generate_embedding(question)

    # Vector search within authorized documents
    vector_search = {
        "index": "pdf_vector_index",
        "path": "embedding",
        "queryVector": query_vector,
        "numCandidates": 100,
        "limit": limit,
        "filter": {
            "document_id": {
                "$in": authorized_ids
            }
        }
    }

    pipeline = [
        {
            "$vectorSearch": vector_search
        },
        {
            "$match": {
                "user_id": user_id,
                "document_id": {
                    "$in": authorized_ids
                }
            }
        },
        {
            "$project": {
                "_id": 0,
                "document_id": 1,
                "filename": 1,
                "chunk_id": 1,
                "text": 1,
                "score": {
                    "$meta": "vectorSearchScore"
                }
            }
        }
    ]

    return list(
        chunks_collection.aggregate(pipeline)
    )