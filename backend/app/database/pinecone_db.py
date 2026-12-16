
import json
import time
import random
import logging
import threading
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import requests

from app.config import (
    PINECONE_API_KEY,
    PINECONE_INDEX_NAME,
    PINECONE_INDEX_HOST,
    PINECONE_DIMENSION,
    PINECONE_VECTOR_API_VERSION
)

logger = logging.getLogger(__name__)
BASE_URL = "https://api.pinecone.io"
INDEX_HOST = PINECONE_INDEX_HOST.rstrip("/")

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

# Conservative payload cap below Pinecone's 2 MB request limit.
MAX_REQUEST_BYTES = 1_800_000
MAX_VECTORS_PER_REQUEST = 1000
MAX_ATTEMPTS = 3
MAX_RETRY_WAIT = 60
RETRY_STATUS_CODES = {429, 500, 502, 503, 504}

thread_local = threading.local()


def get_session() -> requests.Session:
    if not hasattr(thread_local, "session"):
        session = requests.Session()
        session.headers.update(HEADERS)
        thread_local.session = session
    return thread_local.session


def retry_delay(header: str, attempt: int) -> float:
    delay = float(2 ** attempt)

    if header:
        try:
            if header.strip().isdigit():
                delay = float(header.strip())
            else:
                retry_at = parsedate_to_datetime(header)
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                delay = max(
                    0.0,
                    (retry_at - datetime.now(timezone.utc)).total_seconds()
                )
        except (ValueError, TypeError, OverflowError):
            pass

    return max(0.25, delay) + random.uniform(0, 0.5)


def request_json(
    method: str,
    url: str,
    *,
    payload: dict | None = None,
    body: bytes | None = None,
    timeout: tuple[int, int] = (10, 60)
) -> dict:
    session = get_session()

    for attempt in range(MAX_ATTEMPTS):
        try:
            with session.request(
                method,
                url,
                json=payload,
                data=body,
                timeout=timeout
            ) as response:
                status = response.status_code

                if status not in RETRY_STATUS_CODES:
                    response.raise_for_status()
                    return response.json()

                delay = retry_delay(
                    response.headers.get("Retry-After", ""),
                    attempt
                )

                if attempt == MAX_ATTEMPTS - 1 or delay > MAX_RETRY_WAIT:
                    response.raise_for_status()

                logger.warning(
                    "Pinecone status=%s; retry in %.2fs",
                    status, delay
                )

        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout):
            if attempt == MAX_ATTEMPTS - 1:
                raise

            delay = retry_delay("", attempt)
            logger.warning(
                "Pinecone connection failed; retry in %.2fs", delay
            )

        time.sleep(delay)

    raise RuntimeError("Pinecone request failed")


def list_indexes():
    return request_json(
        "GET", f"{BASE_URL}/indexes", timeout=(10, 30)
    )


def test_connection():
    index = request_json(
        "GET",
        f"{BASE_URL}/indexes/{PINECONE_INDEX_NAME}",
        timeout=(10, 30)
    )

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


def validate_namespace(namespace: str):
    if not isinstance(namespace, str) or not namespace.strip():
        raise ValueError("Namespace is required")


def encode_json(value) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False
    ).encode("utf-8")


def iter_upsert_payloads(vectors: list[dict], namespace: str):
    # Construct and measure the exact UTF-8 request body before sending.
    prefix = b'{"namespace":' + encode_json(namespace) + b',"vectors":['
    suffix = b']}'
    overhead = len(prefix) + len(suffix)

    parts = []
    size = overhead

    for vector in vectors:
        encoded = encode_json(vector)

        if overhead + len(encoded) > MAX_REQUEST_BYTES:
            raise ValueError("Single vector exceeds maximum request size")

        extra = len(encoded) + (1 if parts else 0)

        if parts and (
            size + extra > MAX_REQUEST_BYTES
            or len(parts) >= MAX_VECTORS_PER_REQUEST
        ):
            yield prefix + b",".join(parts) + suffix, len(parts)
            parts = []
            size = overhead

        size += len(encoded) + (1 if parts else 0)
        parts.append(encoded)

    if parts:
        yield prefix + b",".join(parts) + suffix, len(parts)


def upsert_vectors(vectors: list[dict], namespace: str):
    validate_namespace(namespace)

    if not vectors:
        raise ValueError("Vectors cannot be empty")

    for vector in vectors:
        if not isinstance(vector.get("id"), str) or not vector["id"].strip():
            raise ValueError("Vector ID is required")

        if len(vector["values"]) != PINECONE_DIMENSION:
            raise ValueError("Invalid vector dimensions")

    total = 0

    for body, expected in iter_upsert_payloads(vectors, namespace):
        started = time.perf_counter()

        # Retries send the identical vector IDs and request body.
        result = request_json(
            "POST",
            f"{INDEX_HOST}/vectors/upsert",
            body=body
        )

        count = result.get("upsertedCount")

        if count != expected:
            raise RuntimeError("Incomplete vector upsert")

        total += count

        logger.info(
            "Pinecone upsert: vectors=%s, bytes=%s, time=%.2fs",
            count, len(body), time.perf_counter() - started
        )

    return {"upsertedCount": total}


def search_vectors(
    query_vector: list[float],
    namespace: str,
    top_k: int = 5,
    metadata_filter: dict | None = None
):
    validate_namespace(namespace)

    if len(query_vector) != PINECONE_DIMENSION:
        raise ValueError("Invalid query vector dimensions")

    if top_k < 1:
        raise ValueError("Search limit must be positive")

    payload = {
        "vector": query_vector,
        "namespace": namespace,
        "topK": top_k,
        "includeMetadata": True,
        "includeValues": False
    }

    if metadata_filter:
        payload["filter"] = metadata_filter

    result = request_json(
        "POST", f"{INDEX_HOST}/query", payload=payload
    )

    return result.get("matches", [])


def delete_vectors(vector_ids: list[str], namespace: str):
    validate_namespace(namespace)

    if not vector_ids:
        raise ValueError("Vector IDs are required")

    return request_json(
        "POST",
        f"{INDEX_HOST}/vectors/delete",
        payload={"ids": vector_ids, "namespace": namespace},
        timeout=(10, 30)
    )


def get_index_stats():
    return request_json(
        "POST",
        f"{INDEX_HOST}/describe_index_stats",
        payload={},
        timeout=(10, 30)
    )
