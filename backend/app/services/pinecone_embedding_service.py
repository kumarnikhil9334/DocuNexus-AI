
import os
import time
import random
import logging
import threading
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from concurrent.futures import ThreadPoolExecutor, wait

import requests

from app.config import (
    PINECONE_API_KEY,
    PINECONE_API_VERSION,
    PINECONE_EMBEDDING_MODEL,
    PINECONE_DIMENSION
)

logger = logging.getLogger(__name__)
EMBEDDING_URL = "https://api.pinecone.io/embed"

HEADERS = {
    "Api-Key": PINECONE_API_KEY,
    "X-Pinecone-API-Version": PINECONE_API_VERSION,
    "Content-Type": "application/json"
}

# The current llama model supports up to 96 inputs per request.
# Keep a conservative default and preserve the old limit for other models.
IS_LLAMA_MODEL = PINECONE_EMBEDDING_MODEL == "llama-text-embed-v2"
MAX_BATCH_SIZE = 96 if IS_LLAMA_MODEL else 16
DEFAULT_BATCH_SIZE = 32 if IS_LLAMA_MODEL else 16

EMBEDDING_BATCH_SIZE = int(
    os.getenv("DOCUNEXUS_EMBEDDING_BATCH_SIZE", str(DEFAULT_BATCH_SIZE))
)
EMBEDDING_WORKERS = int(os.getenv("DOCUNEXUS_EMBEDDING_WORKERS", "4"))

MAX_RETRIES = 3
MAX_RETRY_WAIT = 60
RETRY_STATUS_CODES = {429, 500, 502, 503, 504}

if not 1 <= EMBEDDING_BATCH_SIZE <= MAX_BATCH_SIZE:
    raise ValueError(f"Embedding batch size must be between 1 and {MAX_BATCH_SIZE}")

if not 1 <= EMBEDDING_WORKERS <= 4:
    raise ValueError("Embedding workers must be between 1 and 4")

# Separate query lane so chat does not join the ingestion queue.
query_slots = threading.BoundedSemaphore(2)

# Reuse the connection independently in each calling thread.
thread_local = threading.local()

embedding_executor = ThreadPoolExecutor(
    max_workers=EMBEDDING_WORKERS,
    thread_name_prefix="embedding"
)

# All workers cooperate when the API returns a rate-limit signal.
cooldown_lock = threading.Lock()
cooldown_until = 0.0


def get_session() -> requests.Session:
    if not hasattr(thread_local, "session"):
        thread_local.session = requests.Session()
        thread_local.session.headers.update(HEADERS)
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
                delay = max(0.0, (retry_at - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            pass

    return max(0.25, delay) + random.uniform(0.0, 0.5)


def set_cooldown(delay: float):
    global cooldown_until
    with cooldown_lock:
        cooldown_until = max(cooldown_until, time.monotonic() + delay)


def wait_for_cooldown():
    deadline = time.monotonic() + MAX_RETRY_WAIT
    while True:
        with cooldown_lock:
            remaining = cooldown_until - time.monotonic()

        if remaining <= 0:
            return

        if remaining > deadline - time.monotonic():
            raise RuntimeError("Embedding API rate limited. Please try again later.")

        time.sleep(remaining)


def request_embeddings(
    texts: list[str],
    input_type: str
) -> list[list[float]]:
    if not texts or len(texts) > MAX_BATCH_SIZE:
        raise ValueError("Invalid embedding request size")

    payload = {
        "model": PINECONE_EMBEDDING_MODEL,
        "inputs": [{"text": text} for text in texts],
        "parameters": {
            "input_type": input_type,
            "dimension": PINECONE_DIMENSION,
            "truncate": "END"
        }
    }

    session = get_session()

    for attempt in range(MAX_RETRIES):
        wait_for_cooldown()
        started_at = time.perf_counter()

        try:
            with session.post(
                EMBEDDING_URL,
                json=payload,
                timeout=(10, 120)
            ) as response:
                status = response.status_code

                if status in RETRY_STATUS_CODES:
                    delay = retry_delay(
                        response.headers.get("Retry-After", ""),
                        attempt
                    )

                    if status == 429:
                        set_cooldown(delay)

                    if attempt == MAX_RETRIES - 1 or delay > MAX_RETRY_WAIT:
                        response.raise_for_status()

                    logger.warning(
                        "Embedding API status=%s, retry in %.2fs",
                        status, delay
                    )

                else:
                    response.raise_for_status()
                    data = response.json()["data"]

                    if len(data) != len(texts):
                        raise ValueError("Unexpected embedding count")

                    vectors = [item["values"] for item in data]

                    for vector in vectors:
                        if not isinstance(vector, list) or len(vector) != PINECONE_DIMENSION:
                            raise ValueError("Unexpected embedding dimensions")

                    logger.debug(
                        "Embedding request completed: type=%s, vectors=%s, time=%.2fs",
                        input_type, len(vectors), time.perf_counter() - started_at
                    )

                    return vectors

        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout):
            if attempt == MAX_RETRIES - 1:
                raise

            delay = retry_delay("", attempt)
            logger.warning("Embedding connection failed, retry in %.2fs", delay)

        # Close the response before waiting and retrying.
        time.sleep(delay)

    raise RuntimeError("Embedding request failed")


def generate_embeddings(
    texts: list[str],
    input_type: str = "passage"
) -> list[list[float]]:
    if input_type not in ("query", "passage"):
        raise ValueError("Invalid input type")

    if not texts:
        return []

    if any(not isinstance(text, str) or not text.strip() for text in texts):
        raise ValueError("Embedding text cannot be empty")

    all_vectors = []

    if input_type == "query":
        # At most two concurrent query calls per server process.
        with query_slots:
            for start in range(0, len(texts), EMBEDDING_BATCH_SIZE):
                all_vectors.extend(request_embeddings(
                    texts[start:start + EMBEDDING_BATCH_SIZE], "query"
                ))
        return all_vectors

    window_size = EMBEDDING_BATCH_SIZE * EMBEDDING_WORKERS

    for window_start in range(0, len(texts), window_size):
        window = texts[window_start:window_start + window_size]
        batches = [
            window[start:start + EMBEDDING_BATCH_SIZE]
            for start in range(0, len(window), EMBEDDING_BATCH_SIZE)
        ]

        started_at = time.perf_counter()
        futures = []

        try:
            for batch in batches:
                futures.append(embedding_executor.submit(
                    request_embeddings, batch, "passage"
                ))

            # Read results in input order, not completion order.
            for future in futures:
                all_vectors.extend(future.result())

        except Exception:
            for future in futures:
                future.cancel()
            wait(futures)
            raise

        logger.info(
            "Embedding window completed: chunks=%s, batches=%s, time=%.2fs",
            len(window), len(batches), time.perf_counter() - started_at
        )

    return all_vectors


def generate_embedding(
    text: str,
    input_type: str = "query"
) -> list[float]:
    return generate_embeddings([text], input_type=input_type)[0]
