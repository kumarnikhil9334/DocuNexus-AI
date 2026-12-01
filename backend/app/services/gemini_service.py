from google import genai
from app.config import (
    GEMINI_API_KEY,
    GEMINI_MODEL,
    GEMINI_EMBEDDING_MODEL
)

client = genai.Client(api_key=GEMINI_API_KEY)


# LLM Model - Generate Answer
def generate_answer(question: str):
    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=question
    )

    return response.text


# Embedding Model - Generate Vector
def generate_embedding(text: str):
    response = client.models.embed_content(
        model=GEMINI_EMBEDDING_MODEL,
        contents=text
    )

    return response.embeddings[0].values