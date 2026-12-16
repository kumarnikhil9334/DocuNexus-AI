
from app.services.pinecone_embedding_service import (
    generate_embeddings
)


def embed_chunks(
    chunks: list[str],
    start_chunk_id: int = 1
) -> list[dict]:

    if not chunks:
        return []

    if start_chunk_id < 1:
        raise ValueError("Invalid starting chunk ID")

    vectors = generate_embeddings(
        texts=chunks,
        input_type="passage"
    )

    if len(vectors) != len(chunks):
        raise ValueError("Embedding count mismatch")

    return [
        {
            "chunk_id": start_chunk_id + index,
            "text": chunk,
            "embedding": vector
        }
        for index, (chunk, vector)
        in enumerate(zip(chunks, vectors))
    ]
