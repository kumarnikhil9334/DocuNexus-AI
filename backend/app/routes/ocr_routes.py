from io import BytesIO

from fastapi import APIRouter, Depends, File, UploadFile, HTTPException
from pypdf import PdfReader

from app.routes.auth_routes import get_current_user
from app.services.ocr_service import (
    extract_text_from_image,
    extract_text_from_scanned_page,
)


router = APIRouter(
    prefix="/ocr",
    tags=["OCR"],
    dependencies=[Depends(get_current_user)]
)

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_IMAGE_SIZE = 3 * 1024 * 1024
MAX_PAGES = 5


@router.post("/scan")
def scan_document(file: UploadFile = File(...)):

    filename = file.filename or "document"
    extension = filename.lower().rsplit(".", 1)[-1]

    if extension not in ("pdf", "jpg", "jpeg"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a PDF or JPEG image."
        )

    limit = (
        MAX_FILE_SIZE
        if extension == "pdf"
        else MAX_IMAGE_SIZE
    )

    content = file.file.read(limit + 1)

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty."
        )

    if len(content) > limit:
        raise HTTPException(
            status_code=413,
            detail="File exceeds the allowed size."
        )

    # Image and camera OCR
    if extension in ("jpg", "jpeg"):

        if not content.startswith(b"\xff\xd8\xff"):
            raise HTTPException(
                status_code=400,
                detail="Invalid JPEG image."
            )

        try:
            text = extract_text_from_image(content).strip()

        except Exception:
            raise HTTPException(
                status_code=422,
                detail="Unable to extract text from image."
            )

        return {
            "filename": filename,
            "total_pages": 1,
            "ocr_pages": 1,
            "pages": [
                {
                    "page_number": 1,
                    "method": "Vision OCR",
                    "text": text
                }
            ],
            "text": text
        }

    # PDF OCR
    try:
        reader = PdfReader(BytesIO(content))

        if reader.is_encrypted:
            raise HTTPException(
                status_code=400,
                detail="Password-protected PDFs are not supported."
            )

        total_pages = len(reader.pages)

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF document."
        )

    if total_pages == 0:
        raise HTTPException(
            status_code=400,
            detail="PDF contains no pages."
        )

    if total_pages > MAX_PAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {MAX_PAGES} pages are allowed."
        )

    pages = []
    ocr_pages = 0

    for page_number, page in enumerate(reader.pages, start=1):

        try:
            text = (page.extract_text() or "").strip()
            method = "Native text"

            if not text and page.get_contents() is not None:

                text = extract_text_from_scanned_page(page)
                method = "Vision OCR"
                ocr_pages += 1

            pages.append({
                "page_number": page_number,
                "method": method,
                "text": text
            })

        except Exception:
            raise HTTPException(
                status_code=422,
                detail=f"Unable to process page {page_number}."
            )

    return {
        "filename": filename,
        "total_pages": total_pages,
        "ocr_pages": ocr_pages,
        "pages": pages,
        "text": "\n\n".join(
            page["text"] for page in pages
        )
    }