import os
import httpx

from dotenv import load_dotenv

load_dotenv()

MAX_TEXT_LENGTH = 3000


class VoiceServiceError(Exception):
    pass


async def generate_speech(text: str) -> bytes:

    text = text.strip()

    if not text:
        raise ValueError("Text cannot be empty")

    if len(text) > MAX_TEXT_LENGTH:
        raise ValueError("Text exceeds 3000 characters")

    api_key = os.getenv("ELEVENLABS_API_KEY")

    voice_id = os.getenv(
        "ELEVENLABS_VOICE_ID",
        "JBFqnCBsd6RMkjVDRZzb"
    )

    if not api_key:
        raise VoiceServiceError(
            "ElevenLabs API key is not configured"
        )

    url = (
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    )

    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg"
    }

    payload = {
        "text": text,
        "model_id": "eleven_multilingual_v2"
    }

    try:
        async with httpx.AsyncClient(timeout=60) as client:

            response = await client.post(
                url,
                headers=headers,
                params={
                    "output_format": "mp3_44100_128"
                },
                json=payload
            )

    except httpx.RequestError as error:
        raise VoiceServiceError(
            "Voice service connection failed"
        ) from error

    if response.status_code != 200:
        raise VoiceServiceError(
            f"Voice provider error: {response.status_code}"
        )

    if not response.content or not response.headers.get(
        "content-type", ""
    ).startswith("audio/"):
        raise VoiceServiceError("Invalid audio response")

    return response.content