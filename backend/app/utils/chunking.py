
import os
import re

DEFAULT_CHUNK_SIZE = int(os.getenv("DOCUNEXUS_CHUNK_SIZE", "1600"))
DEFAULT_OVERLAP = int(os.getenv("DOCUNEXUS_CHUNK_OVERLAP", "160"))

# Conservative UTF-8 byte budget, not an exact model token count.
MAX_CHUNK_BYTES = 1800

PARAGRAPH_BOUNDARY = re.compile(r"\n[ \t]*\n")
SENTENCE_BOUNDARY = re.compile(r'[.!?।॥！？]+["”’\)\]]*\s+')
WORD_BOUNDARY = re.compile(r"\s+")


def bounded_end(text: str, start: int, chunk_size: int) -> int:
    part = text[start:start + chunk_size]
    encoded = part.encode("utf-8")

    if len(encoded) <= MAX_CHUNK_BYTES:
        return start + len(part)

    # Ignore only an incomplete UTF-8 character at the slice boundary.
    # The remaining text is included in the next chunk.
    prefix = encoded[:MAX_CHUNK_BYTES].decode("utf-8", errors="ignore")
    return start + len(prefix)


def preferred_end(text: str, start: int, limit: int) -> int:
    if limit >= len(text):
        return limit

    # Prefer natural boundaries in the final 20% of the candidate.
    # This avoids unnecessarily short chunks.
    span = limit - start
    search_start = start + max(1, span * 4 // 5)

    for pattern in (
        PARAGRAPH_BOUNDARY,
        SENTENCE_BOUNDARY,
        WORD_BOUNDARY
    ):
        last = None
        for match in pattern.finditer(text, search_start, limit):
            last = match.end()

        if last is not None and last > start:
            return last

    # Hard split for very long words, URLs or uninterrupted text.
    return limit


def split_text_into_chunks(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_OVERLAP
) -> list[str]:
    if chunk_size < 1 or not 0 <= overlap < chunk_size:
        raise ValueError("Invalid chunk size or overlap")

    if not isinstance(text, str):
        raise TypeError("Text must be a string")

    if not text.strip():
        return []

    chunks = []
    start = 0

    while start < len(text):
        limit = bounded_end(text, start, chunk_size)
        end = preferred_end(text, start, limit)

        if end <= start:
            raise RuntimeError("Chunking failed to make progress")

        # Preserve the original text, including punctuation and spacing.
        chunks.append(text[start:end])

        if end >= len(text):
            break

        # Adapt overlap for shorter Unicode or boundary-limited chunks.
        # Always move forward and never leave a gap.
        effective_overlap = min(overlap, (end - start) // 2)
        start = end - effective_overlap

    return chunks
