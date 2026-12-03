from pathlib import Path
from datetime import datetime, timezone

from bson import ObjectId

from app.database.mongodb import (
    documents_collection,
    chunks_collection
)

from app.services.pdf_service import extract_text_from_pdf
from app.utils.chunking import split_text_into_chunks
from app.services.embedding_service import embed_chunks


def process_and_store_pdf(
    file_path: str,
    user_id: str
):

    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    stored_filename = Path(file_path).name

    # Remove generated UUID prefix
    filename = stored_filename.split("_", 1)[-1]

    # Extract PDF text
    text = extract_text_from_pdf(file_path)

    if not text.strip():
        raise ValueError("No text found in PDF")

    # Create chunks
    chunks = split_text_into_chunks(text)

    # Generate embeddings
    embedded_chunks = embed_chunks(chunks)

    # Generate document ID
    document_object_id = ObjectId()
    document_id = str(document_object_id)

    created_at = datetime.now(timezone.utc)

    # Store document details
    document = {
        "_id": document_object_id,
        "user_id": user_id,
        "filename": filename,
        "stored_filename": stored_filename,
        "total_chunks": len(chunks),
        "total_characters": len(text),
        "file_size": Path(file_path).stat().st_size,
        "created_at": created_at
    }

    # Prepare chunks with user ownership
    for chunk in embedded_chunks:

        chunk["user_id"] = user_id
        chunk["document_id"] = document_id
        chunk["filename"] = filename
        chunk["character_count"] = len(chunk["text"])
        chunk["embedding_dimensions"] = len(
            chunk["embedding"]
        )
        chunk["created_at"] = created_at

    try:

        # Store chunks and embeddings
        chunks_collection.insert_many(embedded_chunks)

        # Store document metadata
        documents_collection.insert_one(document)

    except Exception:

        # Clean up incomplete database records
        chunks_collection.delete_many({
            "document_id": document_id,
            "user_id": user_id
        })

        documents_collection.delete_one({
            "_id": document_object_id,
            "user_id": user_id
        })

        raise

    return {
        "message": "PDF processed and stored successfully",
        "document_id": document_id,
        "filename": filename,
        "total_chunks": len(chunks),
        "total_characters": len(text),
        "file_size": document["file_size"]
    }