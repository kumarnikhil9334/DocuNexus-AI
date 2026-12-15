import os
import logging

from pypdf import PdfReader
from app.services.ocr_service import extract_text_from_scanned_page


logger = logging.getLogger(__name__)


def extract_text_from_pdf(file_path: str) -> str:

    reader = PdfReader(file_path)
    extracted_pages = []

    ocr_enabled = (
        os.getenv("DOCUNEXUS_OCR_ENABLED", "false").lower()
        == "true"
    )

    for page_number, page in enumerate(reader.pages, start=1):

        page_text = (page.extract_text() or "").strip()

        if page_text:
            extracted_pages.append(page_text)
            continue

        contents = page.get_contents()

        if contents is None or not contents.operations:
            continue

        if not ocr_enabled:
            logger.warning("OCR disabled for page %s", page_number)
            continue

        try:
            ocr_text = extract_text_from_scanned_page(page)

            if ocr_text.strip():
                extracted_pages.append(ocr_text)
                logger.info("OCR successful on page %s", page_number)

        except Exception as error:
            logger.exception("OCR failed on page %s", page_number)

            raise ValueError(
                f"Unable to extract text from page {page_number}"
            ) from error

    return "\n".join(extracted_pages)
