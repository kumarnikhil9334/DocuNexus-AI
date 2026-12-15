from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from app.routes.auth_routes import get_current_user

from app.services.elevenlabs_service import (
    generate_speech,
    VoiceServiceError,
    MAX_TEXT_LENGTH
)


router = APIRouter(
    prefix="/voice",
    tags=["Voice"],
    dependencies=[Depends(get_current_user)]
)


class SpeechRequest(BaseModel):

    text: str = Field(
        min_length=1,
        max_length=MAX_TEXT_LENGTH
    )


@router.post(
    "/speak",
    response_class=Response,
    responses={
        200: {
            "content": {
                "audio/mpeg": {}
            }
        }
    }
)
async def speak(request: SpeechRequest):

    try:
        audio = await generate_speech(request.text)

        return Response(
            content=audio,
            media_type="audio/mpeg",
            headers={
                "Cache-Control": "no-store"
            }
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        ) from error

    except VoiceServiceError as error:

        raise HTTPException(
            status_code=502,
            detail=str(error)
        ) from error