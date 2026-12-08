from app.services.pinecone_embedding_service import generate_embedding


def embed_chunks(chunks: list[str]) -> list[dict]:
    results = []

    for index, chunk in enumerate(chunks):
        vector = generate_embedding(
            chunk,
            input_type="passage"
        )

        results.append({
            "chunk_id": index + 1,
            "text": chunk,
            "embedding": vector
        })

    return results