import requests

from app.config import (
    PINECONE_API_KEY,
    PINECONE_INDEX_NAME,
    PINECONE_INDEX_HOST,
    PINECONE_DIMENSION,
    PINECONE_VECTOR_API_VERSION
)


BASE_URL = "https://api.pinecone.io"

HEADERS = {
    "Api-Key": PINECONE_API_KEY,
    "X-Pinecone-API-Version": PINECONE_VECTOR_API_VERSION,
    "Content-Type": "application/json"
}

VALID_MODULES = {
    "pdf-chunks",
    "semantic-cache",
    "long-term-memory"
}


def list_indexes():
    response = requests.get(
        f"{BASE_URL}/indexes",
        headers=HEADERS,
        timeout=30
    )
    response.raise_for_status()
    return response.json()


def test_connection():
    response = requests.get(
        f"{BASE_URL}/indexes/{PINECONE_INDEX_NAME}",
        headers=HEADERS,
        timeout=30
    )
    response.raise_for_status()

    index = response.json()

    if not index["status"]["ready"]:
        raise RuntimeError("Pinecone index is not ready")

    if index["dimension"] != PINECONE_DIMENSION:
        raise ValueError("Pinecone dimension mismatch")

    return "Pinecone connected successfully"


def get_namespace(user_id: str, module: str) -> str:
    if not user_id or not user_id.strip():
        raise ValueError("User ID is required")

    if module not in VALID_MODULES:
        raise ValueError("Invalid namespace module")

    return f"{module}-{user_id}"


def upsert_vectors(vectors: list[dict], namespace: str):
    if not namespace:
        raise ValueError("Namespace is required")

    if not vectors:
        raise ValueError("Vectors cannot be empty")

    for vector in vectors:
        if len(vector["values"]) != PINECONE_DIMENSION:
            raise ValueError("Invalid vector dimensions")

    response = requests.post(
        f"{PINECONE_INDEX_HOST}/vectors/upsert",
        headers=HEADERS,
        json={
            "vectors": vectors,
            "namespace": namespace
        },
        timeout=60
    )
    response.raise_for_status()
    return response.json()


def search_vectors(
    query_vector: list[float],
    namespace: str,
    top_k: int = 5,
    metadata_filter: dict | None = None
):
    if not namespace:
        raise ValueError("Namespace is required")

    if len(query_vector) != PINECONE_DIMENSION:
        raise ValueError("Invalid query vector dimensions")

    payload = {
        "vector": query_vector,
        "namespace": namespace,
        "topK": top_k,
        "includeMetadata": True,
        "includeValues": False
    }

    if metadata_filter:
        payload["filter"] = metadata_filter

    response = requests.post(
        f"{PINECONE_INDEX_HOST}/query",
        headers=HEADERS,
        json=payload,
        timeout=60
    )
    response.raise_for_status()

    return response.json().get("matches", [])


def delete_vectors(vector_ids: list[str], namespace: str):
    if not namespace:
        raise ValueError("Namespace is required")

    if not vector_ids:
        raise ValueError("Vector IDs are required")

    response = requests.post(
        f"{PINECONE_INDEX_HOST}/vectors/delete",
        headers=HEADERS,
        json={
            "ids": vector_ids,
            "namespace": namespace
        },
        timeout=30
    )
    response.raise_for_status()
    return response.json()


def get_index_stats():
    response = requests.post(
        f"{PINECONE_INDEX_HOST}/describe_index_stats",
        headers=HEADERS,
        json={},
        timeout=30
    )
    response.raise_for_status()
    return response.json()