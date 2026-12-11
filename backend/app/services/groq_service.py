from contextlib import closing
from typing import Iterator, Callable

from groq import Groq
from app.config import GROQ_API_KEY, GROQ_MODEL


client = Groq(api_key=GROQ_API_KEY)


# Generate streaming response

def stream_answer(question: str) -> Iterator[str]:

    stream = client.chat.completions.create(
        model=GROQ_MODEL,
        messages=[
            {
                "role": "user",
                "content": question
            }
        ],
        temperature=0.2,
        stream=True
    )

    try:

        for chunk in stream:

            if not chunk.choices:
                continue

            content = chunk.choices[0].delta.content

            if content:
                yield content

    finally:

        stream.close()


# Generate normal or streaming answer

def generate_answer(
    question: str,
    *,
    on_token: Callable[[str], None] | None = None
) -> str:

    # Normal REST API response

    if on_token is None:

        response = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": question
                }
            ],
            temperature=0.2
        )

        return response.choices[0].message.content or ""

    # Real-time streaming response

    answer_parts = []

    with closing(stream_answer(question)) as tokens:

        for content in tokens:

            on_token(content)

            answer_parts.append(content)

    return "".join(answer_parts)