
import logging
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor, wait
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId

from app.config import PINECONE_EMBEDDING_MODEL
from app.database.mongodb import documents_collection, chunks_collection
from app.database.pinecone_db import get_namespace, upsert_vectors, delete_vectors
from app.services.pdf_service import iter_pdf_pages
from app.utils.chunking import split_text_into_chunks
from app.services.embedding_service import embed_chunks

logger = logging.getLogger(__name__)

INDEX_BATCH_SIZE = 64
UPSERT_BATCH_SIZE = 64
DELETE_BATCH_SIZE = 100

# Separate from the embedding service's own executor.
# Shared across users to bound simultaneous indexing operations.
INDEX_WORKERS = 3
MAX_IN_FLIGHT_BATCHES = 3

_index_executor = ThreadPoolExecutor(
    max_workers=INDEX_WORKERS,
    thread_name_prefix="document-index"
)


def store_chunk_batch(
    batch: list[tuple[int, str]],
    *,
    start_chunk_id: int,
    document_id: str,
    user_id: str,
    filename: str,
    namespace: str,
    created_at: datetime
) -> int:
    if not batch:
        return 0

    started = time.perf_counter()
    embedded = embed_chunks(
        chunks=[text for _, text in batch],
        start_chunk_id=start_chunk_id
    )

    if len(embedded) != len(batch):
        raise RuntimeError("Incomplete embedding generation")

    embedding_time = time.perf_counter() - started
    vectors = []
    records = []

    for offset, ((page, text), chunk) in enumerate(zip(batch, embedded)):
        chunk_id = start_chunk_id + offset
        if chunk["chunk_id"] != chunk_id or chunk["text"] != text:
            raise RuntimeError("Embedding chunk order mismatch")

        vector_id = f"{document_id}-{chunk_id}"
        metadata = {
            "user_id": user_id,
            "document_id": document_id,
            "chunk_id": chunk_id,
            "page_number": page,
            "filename": filename
        }
        vector = chunk["embedding"]

        vectors.append({
            "id": vector_id,
            "values": vector,
            "metadata": metadata
        })

        records.append({
            **metadata,
            "vector_id": vector_id,
            "text": text,
            "character_count": len(text),
            "embedding_dimensions": len(vector),
            "embedding_provider": "pinecone",
            "embedding_model": PINECONE_EMBEDDING_MODEL,
            "created_at": created_at
        })

    vector_started = time.perf_counter()

    for start in range(0, len(vectors), UPSERT_BATCH_SIZE):
        part = vectors[start:start + UPSERT_BATCH_SIZE]
        result = upsert_vectors(part, namespace)
        if result.get("upsertedCount") != len(part):
            raise RuntimeError("Incomplete vector storage")

    vector_time = time.perf_counter() - vector_started
    mongo_started = time.perf_counter()
    chunks_collection.insert_many(records)
    mongo_time = time.perf_counter() - mongo_started

    logger.info(
        "Batch indexed: doc=%s, chunks=%s, embedding=%.2fs, "
        "pinecone=%.2fs, mongodb=%.2fs, total=%.2fs",
        document_id, len(records), embedding_time,
        vector_time, mongo_time, time.perf_counter() - started
    )

    return len(records)


def cleanup_failed_document(
    *,
    document_object_id: ObjectId,
    document_id: str,
    user_id: str,
    namespace: str,
    attempted_chunks: int
):
    try:
        documents_collection.delete_one({
            "_id": document_object_id,
            "user_id": user_id
        })
    except Exception:
        logger.exception("Document record cleanup failed")

    try:
        chunks_collection.delete_many({
            "document_id": document_id,
            "user_id": user_id
        })
    except Exception:
        logger.exception("MongoDB chunk cleanup failed")

    for start in range(1, attempted_chunks + 1, DELETE_BATCH_SIZE):
        end = min(start + DELETE_BATCH_SIZE, attempted_chunks + 1)
        ids = [f"{document_id}-{i}" for i in range(start, end)]
        try:
            delete_vectors(ids, namespace)
        except Exception:
            logger.exception("Pinecone cleanup failed for %s", document_id)


def process_and_store_pdf(file_path: str, user_id: str):
    if not ObjectId.is_valid(user_id):
        raise ValueError("Invalid user ID")

    started = time.perf_counter()
    path = Path(file_path)
    file_size = path.stat().st_size
    stored_filename = path.name
    filename = stored_filename.split("_", 1)[-1]

    object_id = ObjectId()
    document_id = str(object_id)
    created_at = datetime.now(timezone.utc)
    namespace = get_namespace(user_id, "pdf-chunks")

    total_pages = processed_pages = text_pages = 0
    total_characters = total_chunks = attempted_chunks = 0
    pending_batch = []
    in_flight = deque()

    def collect_batch():
        nonlocal total_chunks
        future, expected_count = in_flight.popleft()
        stored = future.result()
        if stored != expected_count:
            raise RuntimeError("Incomplete batch indexing")
        total_chunks += stored

    def flush_batch():
        nonlocal attempted_chunks
        if not pending_batch:
            return

        # Backpressure: do not queue unlimited pages or vectors.
        if len(in_flight) >= MAX_IN_FLIGHT_BATCHES:
            collect_batch()

        batch = pending_batch.copy()
        pending_batch.clear()
        first_id = attempted_chunks + 1
        attempted_chunks += len(batch)

        future = _index_executor.submit(
            store_chunk_batch,
            batch=batch,
            start_chunk_id=first_id,
            document_id=document_id,
            user_id=user_id,
            filename=filename,
            namespace=namespace,
            created_at=created_at
        )
        in_flight.append((future, len(batch)))

    try:
        logger.info("Document processing started: %s", document_id)

        with closing(iter_pdf_pages(file_path)) as pages:
            for page_number, page_count, page_text in pages:
                total_pages = page_count
                processed_pages = page_number

                if page_text.strip():
                    if text_pages:
                        total_characters += 1
                    total_characters += len(page_text)
                    text_pages += 1

                    for chunk in split_text_into_chunks(page_text):
                        if not chunk.strip():
                            continue
                        pending_batch.append((page_number, chunk))

                        if len(pending_batch) >= INDEX_BATCH_SIZE:
                            flush_batch()

                # Collect completed jobs without blocking extraction.
                while in_flight and in_flight[0][0].done():
                    collect_batch()

                if page_number % 25 == 0 or page_number == total_pages:
                    logger.info(
                        "Document %s: pages=%s/%s, stored_chunks=%s, "
                        "submitted_chunks=%s, elapsed=%.2fs",
                        document_id, processed_pages, total_pages,
                        total_chunks, attempted_chunks,
                        time.perf_counter() - started
                    )

        flush_batch()

        # Do not expose a document until all writes have completed.
        while in_flight:
            collect_batch()

        if not total_characters or not total_chunks:
            raise ValueError("No text or chunks found in PDF")

        if total_chunks != attempted_chunks:
            raise RuntimeError("Incomplete document indexing")

        document = {
            "_id": object_id,
            "user_id": user_id,
            "filename": filename,
            "stored_filename": stored_filename,
            "total_pages": total_pages,
            "processed_pages": processed_pages,
            "text_pages": text_pages,
            "total_chunks": total_chunks,
            "total_characters": total_characters,
            "file_size": file_size,
            "embedding_provider": "pinecone",
            "embedding_model": PINECONE_EMBEDDING_MODEL,
            "vector_namespace": namespace,
            "status": "ready",
            "created_at": created_at
        }

        documents_collection.insert_one(document)

    except Exception:
        logger.exception("PDF processing failed for %s", document_id)

        # Stop jobs that have not started. Wait for active jobs before
        # cleanup so no worker can recreate deleted chunks or vectors.
        futures = [future for future, _ in in_flight]
        for future in futures:
            future.cancel()
        wait(futures)

        cleanup_failed_document(
            document_object_id=object_id,
            document_id=document_id,
            user_id=user_id,
            namespace=namespace,
            attempted_chunks=attempted_chunks
        )
        raise

    processing_time = round(time.perf_counter() - started, 2)

    logger.info(
        "Document processing completed: id=%s, pages=%s, chunks=%s, time=%.2fs",
        document_id, total_pages, total_chunks, processing_time
    )

    return {
        "message": "PDF processed and stored successfully",
        "document_id": document_id,
        "filename": filename,
        "total_pages": total_pages,
        "processed_pages": processed_pages,
        "total_chunks": total_chunks,
        "total_characters": total_characters,
        "file_size": file_size,
        "processing_time_seconds": processing_time,
        "indexing_status": "ready"
    }
