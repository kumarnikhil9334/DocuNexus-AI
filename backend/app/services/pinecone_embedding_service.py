import requests

from app.config import (
    PINECONE_API_KEY,
    PINECONE_API_VERSION,
    PINECONE_EMBEDDING_MODEL,
    PINECONE_DIMENSION
)


EMBEDDING_URL = "https://api.pinecone.io/embed"

HEADERS = {
    "Api-Key": PINECONE_API_KEY,
    "X-Pinecone-API-Version": PINECONE_API_VERSION,
    "Content-Type": "application/json"
}


def generate_embedding(
    text: str,
    input_type: str = "query"
) -> list[float]:

    if not text.strip():
        raise ValueError("Embedding text cannot be empty")

    if input_type not in ("query", "passage"):
        raise ValueError("Invalid input type")

    response = requests.post(
        EMBEDDING_URL,
        headers=HEADERS,
        json={
            "model": PINECONE_EMBEDDING_MODEL,
            "inputs": [{"text": text}],
            "parameters": {
                "input_type": input_type,
                "dimension": PINECONE_DIMENSION,
                "truncate": "END"
            }
        },
        timeout=60
    )

    response.raise_for_status()

    vector = response.json()["data"][0]["values"]

    if len(vector) != PINECONE_DIMENSION:
        raise ValueError("Unexpected embedding dimensions")

    return vector