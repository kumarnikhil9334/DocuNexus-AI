import argparse

from bson import ObjectId
from datetime import datetime, timezone

from app.config import (
    PINECONE_EMBEDDING_MODEL,
    PINECONE_DIMENSION
)

from app.database.mongodb import (
    documents_collection,
    chunks_collection,
    users_collection
)

from app.database.pinecone_db import (
    get_namespace,
    upsert_vectors
)

from app.services.pinecone_embedding_service import generate_embedding


BATCH_SIZE = 100


def migrate_document(document, execute=False):
    document_id = str(document["_id"])
    user_id = document.get("user_id")
    filename = document.get("filename", "Unknown PDF")

    if not isinstance(user_id, str) or not ObjectId.is_valid(user_id):
        print(f"Skipped: {filename} - Invalid ownership")
        return False

    user = users_collection.find_one({
        "_id": ObjectId(user_id)
    })

    if user is None:
        print(f"Skipped: {filename} - User not found")
        return False

    chunks = list(
        chunks_collection.find({
            "document_id": document_id
        }).sort("chunk_id", 1)
    )

    if not chunks:
        print(f"Skipped: {filename} - No chunks found")
        return False

    if any(chunk.get("user_id") != user_id for chunk in chunks):
        print(f"Skipped: {filename} - Ownership mismatch")
        return False

    if len(chunks) != document.get("total_chunks"):
        print(f"Skipped: {filename} - Chunk count mismatch")
        return False

    if any(not chunk.get("text", "").strip() for chunk in chunks):
        print(f"Skipped: {filename} - Empty chunk text")
        return False

    chunk_ids = [chunk["chunk_id"] for chunk in chunks]

    if len(chunk_ids) != len(set(chunk_ids)):
        print(f"Skipped: {filename} - Duplicate chunk IDs")
        return False

    print(f"\nDocument: {filename}")
    print(f"Chunks: {len(chunks)}")

    if not execute:
        print("Status: Ready for migration")
        return True

    namespace = get_namespace(user_id, "pdf-chunks")

    vectors = []
    chunk_updates = []

    for chunk in chunks:
        vector_id = f"{document_id}-{chunk['chunk_id']}"

        embedding = generate_embedding(
            chunk["text"],
            input_type="passage"
        )

        vectors.append({
            "id": vector_id,
            "values": embedding,
            "metadata": {
                "user_id": user_id,
                "document_id": document_id,
                "chunk_id": chunk["chunk_id"],
                "filename": filename
            }
        })

        chunk_updates.append({
            "chunk_object_id": chunk["_id"],
            "vector_id": vector_id
        })

        print(f"Embedded chunk: {chunk['chunk_id']}")

    for start in range(0, len(vectors), BATCH_SIZE):
        batch = vectors[start:start + BATCH_SIZE]

        result = upsert_vectors(batch, namespace)

        if result.get("upsertedCount") != len(batch):
            raise RuntimeError("Incomplete vector migration")

    migrated_at = datetime.now(timezone.utc)

    for chunk in chunk_updates:
        result = chunks_collection.update_one(
            {
                "_id": chunk["chunk_object_id"],
                "user_id": user_id,
                "document_id": document_id
            },
            {
                "$set": {
                    "vector_id": chunk["vector_id"],
                    "embedding_provider": "pinecone",
                    "embedding_model": PINECONE_EMBEDDING_MODEL,
                    "embedding_dimensions": PINECONE_DIMENSION,
                    "migrated_at": migrated_at
                }
            }
        )

        if result.matched_count != 1:
            raise RuntimeError("Chunk metadata update failed")

    result = documents_collection.update_one(
        {
            "_id": document["_id"],
            "user_id": user_id
        },
        {
            "$set": {
                "embedding_provider": "pinecone",
                "embedding_model": PINECONE_EMBEDDING_MODEL,
                "vector_namespace": namespace,
                "migrated_at": migrated_at
            }
        }
    )

    if result.matched_count != 1:
        raise RuntimeError("Document metadata update failed")

    print("Status: Migration completed")

    return True


def migrate_documents(execute=False):
    documents = list(
        documents_collection.find({
            "embedding_provider": {
                "$ne": "pinecone"
            }
        })
    )

    successful = 0
    skipped = 0
    failed = 0

    print("Mode:", "Migration" if execute else "Dry run")
    print("Legacy documents:", len(documents))

    for document in documents:
        try:
            if migrate_document(document, execute):
                successful += 1
            else:
                skipped += 1

        except Exception as error:
            failed += 1
            print(f"Migration failed: {type(error).__name__}")

    print("\nMigration Summary")
    print("Eligible:", successful)
    print("Skipped:", skipped)
    print("Failed:", failed)

    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--execute",
        action="store_true"
    )

    args = parser.parse_args()

    migrate_documents(execute=args.execute)