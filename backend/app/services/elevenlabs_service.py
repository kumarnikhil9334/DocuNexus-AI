import logging
import os
import re
from pathlib import Path

import httpx
from dotenv import dotenv_values, load_dotenv


logger = logging.getLogger(__name__)


ENV_FILE = Path(__file__).resolve().parents[2] / ".env"

load_dotenv(ENV_FILE, override=False)


MAX_TEXT_LENGTH = 3000
DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"


class VoiceServiceError(Exception):
    pass


# Extract provider error reason safely

def get_provider_reason(
    response: httpx.Response
) -> str:

    try:
        data = response.json()

        if isinstance(data, dict):
            detail = data.get("detail")

            for item in (detail, data):

                if not isinstance(item, dict):
                    continue

                for key in ("status", "code"):

                    value = item.get(key)

                    if isinstance(value, str) and re.fullmatch(
                        r"[A-Za-z][A-Za-z0-9_-]{0,79}",
                        value
                    ):
                        return value

    except ValueError:
        pass

    return "unknown"


# Generate speech using ElevenLabs

async def generate_speech(text: str) -> bytes:

    text = text.strip()

    if not text:
        raise ValueError("Text cannot be empty")

    if len(text) > MAX_TEXT_LENGTH:
        raise ValueError("Text exceeds 3000 characters")

    api_key = (
        os.getenv("ELEVENLABS_API_KEY") or ""
    ).strip()

    voice_id = os.getenv(
        "ELEVENLABS_VOICE_ID",
        DEFAULT_VOICE_ID
    ).strip()

    if not api_key:

        logger.error(
            "ElevenLabs API key is not configured"
        )

        raise VoiceServiceError(
            "ElevenLabs API key is not configured"
        )

    if not re.fullmatch(
        r"[A-Za-z0-9_-]+",
        voice_id
    ):

        logger.error(
            "Invalid ElevenLabs voice ID configuration"
        )

        raise VoiceServiceError(
            "Invalid ElevenLabs voice ID configuration"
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

        async with httpx.AsyncClient(
            timeout=httpx.Timeout(
                60.0,
                connect=10.0
            )
        ) as client:

            response = await client.post(
                url,
                headers=headers,
                params={
                    "output_format": "mp3_44100_128"
                },
                json=payload
            )

    except httpx.TimeoutException as error:

        logger.error(
            "ElevenLabs request timed out"
        )

        raise VoiceServiceError(
            "Voice service request timed out"
        ) from error

    except httpx.RequestError as error:

        logger.error(
            "ElevenLabs connection failed: %s",
            type(error).__name__
        )

        raise VoiceServiceError(
            "Voice service connection failed"
        ) from error

    # Check provider response

    if response.status_code != 200:

        reason = get_provider_reason(response)

        logger.error(
            "ElevenLabs Error: %s | Reason: %s",
            response.status_code,
            reason
        )

        # Detect conflicting API key configuration

        if response.status_code in (401, 403):

            try:

                file_key = (
                    dotenv_values(ENV_FILE).get(
                        "ELEVENLABS_API_KEY"
                    ) or ""
                ).strip()

                if file_key and file_key != api_key:

                    logger.warning(
                        "ElevenLabs API key differs from backend .env; "
                        "check the process environment and restart"
                    )

            except (OSError, ValueError):

                logger.warning(
                    "Unable to check backend .env"
                )

        raise VoiceServiceError(
            f"Voice provider error: {response.status_code}"
        )

    # Validate generated audio

    content_type = response.headers.get(
        "content-type",
        ""
    ).strip().lower()

    if (
        not response.content
        or not content_type.startswith("audio/")
    ):

        logger.error(
            "ElevenLabs returned an invalid audio response"
        )

        raise VoiceServiceError(
            "Invalid audio response"
        )

    return response.content