
from app.database.mongodb import chunks_collection
from app.services.gemini_service import generate_embedding


def search_similar_chunks(
    question: str,
    limit: int = 3,
    document_ids: list[str] | None = None,
    query_vector: list[float] | None = None
):
    if query_vector is None:
        query_vector = generate_embedding(question)

    vector_search = {
        "index": "pdf_vector_index",
        "path": "embedding",
        "queryVector": query_vector,
        "numCandidates": 100,
        "limit": limit
    }

    # Search only selected documents
    if document_ids is not None:
        if not document_ids:
            return []

        vector_search["filter"] = {
            "document_id": {
                "$in": document_ids
            }
        }

    pipeline = [
        {
            "$vectorSearch": vector_search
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

    return list(chunks_collection.aggregate(pipeline))
