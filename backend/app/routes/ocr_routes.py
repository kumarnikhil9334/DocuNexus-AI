
import os
import logging

from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    UploadFile,
    HTTPException
)

from pypdf import PdfReader

from app.routes.auth_routes import get_current_user

from app.services.ocr_service import (
    MAX_IMAGE_BYTES,
    extract_text_from_image,
    extract_text_from_pdf_page
)


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/ocr",
    tags=["OCR"],
    dependencies=[Depends(get_current_user)]
)


MAX_PDF_MB = int(
    os.getenv("DOCUNEXUS_MAX_PDF_MB", "100")
)

MAX_FILE_SIZE = MAX_PDF_MB * 1024 * 1024

MAX_IMAGE_SIZE = MAX_IMAGE_BYTES

MAX_PAGES = int(
    os.getenv("DOCUNEXUS_MAX_PDF_PAGES", "10000")
)

MAX_SCAN_PAGES = int(
    os.getenv("DOCUNEXUS_OCR_SCAN_MAX_PAGES", "25")
)

UPLOAD_CHUNK_SIZE = 1024 * 1024


if MAX_PDF_MB < 1:
    raise ValueError("Invalid PDF size limit")

if not 1 <= MAX_SCAN_PAGES <= MAX_PAGES:
    raise ValueError("Invalid OCR page limits")


# Dynamic frontend configuration

@router.get("/limits")
def get_ocr_limits():

    return {
        "max_pdf_mb": MAX_PDF_MB,
        "max_pdf_pages": MAX_PAGES,
        "max_scan_pages": MAX_SCAN_PAGES,
        "max_image_bytes": MAX_IMAGE_SIZE
    }


# Save large PDF in bounded chunks

def save_pdf_upload(file, file_path):

    total_bytes = 0

    header = file.file.read(5)

    if header != b"%PDF-":

        raise HTTPException(
            status_code=400,
            detail="Invalid PDF document."
        )

    file.file.seek(0)

    with open(file_path, "wb") as output:

        while True:

            chunk = file.file.read(
                UPLOAD_CHUNK_SIZE
            )

            if not chunk:
                break

            total_bytes += len(chunk)

            if total_bytes > MAX_FILE_SIZE:

                raise HTTPException(
                    status_code=413,
                    detail=(
                        f"PDF exceeds {MAX_PDF_MB} MB limit."
                    )
                )

            output.write(chunk)


# Image and camera OCR

def scan_image(file, filename):

    content = file.file.read(
        MAX_IMAGE_SIZE + 1
    )

    if not content:

        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    if len(content) > MAX_IMAGE_SIZE:

        raise HTTPException(
            status_code=413,
            detail="Image exceeds OCR size limit."
        )

    if not content.startswith(b"\xff\xd8\xff"):

        raise HTTPException(
            status_code=400,
            detail="Invalid JPEG image."
        )

    try:

        text = extract_text_from_image(
            content
        ).strip()

    except Exception:

        logger.exception("Image OCR failed")

        raise HTTPException(
            status_code=422,
            detail="Unable to extract text from image."
        )

    return {
        "filename": filename,
        "total_pages": 1,
        "scanned_pages": 1,
        "from_page": 1,
        "to_page": 1,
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


# Selected-range PDF extraction

def scan_pdf(
    file_path,
    filename,
    from_page,
    to_page
):

    with open(file_path, "rb") as pdf_file:

        try:

            reader = PdfReader(pdf_file)

            if reader.is_encrypted:

                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Password-protected PDFs "
                        "are not supported."
                    )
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
                detail=(
                    f"Maximum {MAX_PAGES} pages are allowed."
                )
            )

        if from_page > total_pages:

            raise HTTPException(
                status_code=400,
                detail=(
                    f"This PDF contains {total_pages} pages."
                )
            )

        if to_page is None:

            to_page = min(
                from_page + MAX_SCAN_PAGES - 1,
                total_pages
            )

        if to_page > total_pages:

            raise HTTPException(
                status_code=400,
                detail=(
                    f"This PDF contains only "
                    f"{total_pages} pages."
                )
            )

        if to_page < from_page:

            raise HTTPException(
                status_code=400,
                detail="Invalid page range."
            )

        if to_page - from_page + 1 > MAX_SCAN_PAGES:

            raise HTTPException(
                status_code=400,
                detail=(
                    f"Select up to {MAX_SCAN_PAGES} "
                    "pages per scan."
                )
            )

        pages = []
        ocr_pages = 0

        logger.info(
            "OCR scan started: total_pages=%s, "
            "from_page=%s, to_page=%s",
            total_pages,
            from_page,
            to_page
        )

        for page_number in range(
            from_page,
            to_page + 1
        ):

            try:

                page = reader.pages[page_number - 1]

                force_render = False

                try:

                    text = (
                        page.extract_text() or ""
                    ).strip()

                except Exception:

                    text = ""
                    force_render = True

                method = "Native text"

                if not text:

                    has_content = True

                    if not force_render:

                        try:

                            contents = page.get_contents()

                            has_content = bool(
                                page.get("/Annots")
                                or (
                                    contents is not None
                                    and contents.operations
                                )
                            )

                        except Exception:

                            force_render = True

                    if has_content:

                        text = (
                            extract_text_from_pdf_page(
                                page=page,
                                file_path=str(file_path),
                                page_number=page_number,
                                force_render=force_render
                            ) or ""
                        ).strip()

                        method = "Vision OCR"
                        ocr_pages += 1

                    else:

                        method = "Blank page"

                pages.append({
                    "page_number": page_number,
                    "method": method,
                    "text": text
                })

                logger.info(
                    "OCR page %s completed: %s",
                    page_number,
                    method
                )

            except Exception:

                logger.exception(
                    "OCR failed on page %s",
                    page_number
                )

                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"Unable to process page {page_number}. "
                        "Try a smaller page range."
                    )
                )

    return {
        "filename": filename,
        "total_pages": total_pages,
        "scanned_pages": len(pages),
        "from_page": from_page,
        "to_page": to_page,
        "ocr_pages": ocr_pages,
        "pages": pages,

        "text": "\n\n".join(
            page["text"] for page in pages
        )
    }


# Main OCR endpoint

@router.post("/scan")
def scan_document(
    file: UploadFile = File(...),
    from_page: int = Form(1, ge=1),
    to_page: int | None = Form(None, ge=1)
):

    filename = Path(
        file.filename or "document"
    ).name

    extension = Path(filename).suffix.lower()

    try:

        if extension in (".jpg", ".jpeg"):

            return scan_image(
                file,
                filename
            )

        if extension != ".pdf":

            raise HTTPException(
                status_code=400,
                detail="Please upload a PDF or JPEG image."
            )

        # Temporary PDF is removed after scanning

        with TemporaryDirectory(
            prefix="docunexus-ocr-"
        ) as temp_dir:

            file_path = (
                Path(temp_dir) / "document.pdf"
            )

            save_pdf_upload(
                file,
                file_path
            )

            return scan_pdf(
                file_path=file_path,
                filename=filename,
                from_page=from_page,
                to_page=to_page
            )

    finally:

        file.file.close()
