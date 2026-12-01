from pathlib import Path
from datetime import datetime, timezone

from app.database.mongodb import (
    documents_collection,
    chunks_collection
)

from app.services.pdf_service import extract_text_from_pdf
from app.utils.chunking import split_text_into_chunks
from app.services.embedding_service import embed_chunks


def process_and_store_pdf(file_path: str):

    filename = Path(file_path).name

    # Extract PDF text
    text = extract_text_from_pdf(file_path)

    if not text.strip():
        raise ValueError("No text found in PDF")

    # Create chunks
    chunks = split_text_into_chunks(text)

    # Generate embeddings
    embedded_chunks = embed_chunks(chunks)

    # Store document details
    document = {
        "filename": filename,
        "total_chunks": len(chunks),
        "total_characters": len(text),
        "created_at": datetime.now(timezone.utc)
    }

    result = documents_collection.insert_one(document)

    document_id = str(result.inserted_id)

    # Store chunks and embeddings
    for chunk in embedded_chunks:
        chunk["document_id"] = document_id
        chunk["filename"] = filename

    chunks_collection.insert_many(embedded_chunks)

    return {
        "message": "PDF processed and stored successfully",
        "document_id": document_id,
        "filename": filename,
        "total_chunks": len(chunks)
    }