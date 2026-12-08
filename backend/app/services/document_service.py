import logging
from pathlib import Path
from datetime import datetime, timezone

from bson import ObjectId

from app.config import PINECONE_EMBEDDING_MODEL

from app.database.mongodb import (
    documents_collection,
    chunks_collection
)

from app.database.pinecone_db import (
    get_namespace,
    upsert_vectors,
    delete_vectors
)

from app.services.pdf_service import extract_text_from_pdf
from app.utils.chunking import split_text_into_chunks
from app.services.embedding_service import embed_chunks


logger = logging.getLogger(__name__)

VECTOR_BATCH_SIZE = 100


def process_and_store_pdf(
    file_path: str,
    user_id: str
):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    stored_filename = Path(file_path).name
    filename = stored_filename.split("_", 1)[-1]

    text = extract_text_from_pdf(file_path)

    if not text.strip():
        raise ValueError("No text found in PDF")

    chunks = split_text_into_chunks(text)

    if not chunks:
        raise ValueError("No chunks generated from PDF")

    embedded_chunks = embed_chunks(chunks)

    document_object_id = ObjectId()
    document_id = str(document_object_id)

    created_at = datetime.now(timezone.utc)

    namespace = get_namespace(user_id, "pdf-chunks")

    document = {
        "_id": document_object_id,
        "user_id": user_id,
        "filename": filename,
        "stored_filename": stored_filename,
        "total_chunks": len(chunks),
        "total_characters": len(text),
        "file_size": Path(file_path).stat().st_size,
        "embedding_provider": "pinecone",
        "embedding_model": PINECONE_EMBEDDING_MODEL,
        "vector_namespace": namespace,
        "created_at": created_at
    }

    vectors = []
    chunk_records = []

    for chunk in embedded_chunks:
        chunk_id = chunk["chunk_id"]
        vector_id = f"{document_id}-{chunk_id}"

        vectors.append({
            "id": vector_id,
            "values": chunk["embedding"],
            "metadata": {
                "user_id": user_id,
                "document_id": document_id,
                "chunk_id": chunk_id,
                "filename": filename
            }
        })

        chunk_records.append({
            "user_id": user_id,
            "document_id": document_id,
            "chunk_id": chunk_id,
            "vector_id": vector_id,
            "filename": filename,
            "text": chunk["text"],
            "character_count": len(chunk["text"]),
            "embedding_dimensions": len(chunk["embedding"]),
            "embedding_provider": "pinecone",
            "embedding_model": PINECONE_EMBEDDING_MODEL,
            "created_at": created_at
        })

    attempted_vector_ids = []

    try:
        for start in range(0, len(vectors), VECTOR_BATCH_SIZE):
            batch = vectors[start:start + VECTOR_BATCH_SIZE]

            attempted_vector_ids.extend(
                vector["id"] for vector in batch
            )

            result = upsert_vectors(batch, namespace)

            if result.get("upsertedCount") != len(batch):
                raise RuntimeError("Incomplete vector storage")

        chunks_collection.insert_many(chunk_records)

        documents_collection.insert_one(document)

    except Exception:
        logger.exception(
            "PDF processing failed for document %s",
            document_id
        )

        try:
            for start in range(
                0,
                len(attempted_vector_ids),
                VECTOR_BATCH_SIZE
            ):
                batch_ids = attempted_vector_ids[
                    start:start + VECTOR_BATCH_SIZE
                ]

                delete_vectors(batch_ids, namespace)

        except Exception:
            logger.exception("Pinecone cleanup failed")

        try:
            chunks_collection.delete_many({
                "document_id": document_id,
                "user_id": user_id
            })

            documents_collection.delete_one({
                "_id": document_object_id,
                "user_id": user_id
            })

        except Exception:
            logger.exception("MongoDB cleanup failed")

        raise

    return {
        "message": "PDF processed and stored successfully",
        "document_id": document_id,
        "filename": filename,
        "total_chunks": len(chunks),
        "total_characters": len(text),
        "file_size": document["file_size"]
    }