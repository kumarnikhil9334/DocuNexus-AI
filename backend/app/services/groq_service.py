from groq import Groq

from app.config import GROQ_API_KEY, GROQ_MODEL


client = Groq(api_key=GROQ_API_KEY)


def generate_answer(question: str) -> str:
    response = client.chat.completions.create(
        model=GROQ_MODEL,
        messages=[
            {"role": "user", "content": question}
        ],
        temperature=0.2
    )

    return response.choices[0].message.content or ""