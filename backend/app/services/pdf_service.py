
import os
import logging
import time

from contextlib import closing
from typing import Iterator

from pypdf import PdfReader
from app.services import ocr_service

logger = logging.getLogger(__name__)

MAX_PDF_PAGES = int(os.getenv("DOCUNEXUS_MAX_PDF_PAGES", "10000"))
MAX_OCR_PAGES = int(os.getenv("DOCUNEXUS_MAX_OCR_PAGES", "25"))

# Use the same lock as the OCR rendering service.
# PDFium must not be called concurrently from different threads.
PDF_RENDER_LOCK = getattr(ocr_service, "PDF_RENDER_LOCK", None)

# These operators only configure graphics or text state; they do not
# paint visible content. Unknown operators still require inspection/OCR.
NON_PAINTING_OPERATORS = {
    b"q", b"Q", b"cm", b"BT", b"ET", b"Tf", b"TL",
    b"Tc", b"Tw", b"Tz", b"Tr", b"Ts", b"Td", b"TD", b"Tm", b"T*",
    b"w", b"J", b"j", b"M", b"d", b"ri", b"i",
    b"G", b"g", b"RG", b"rg", b"K", b"k", b"CS", b"cs",
    b"SC", b"SCN", b"sc", b"scn"
}


def normalize_text(text: str) -> str:
    return (text or "").replace("\r\n", "\n").replace("\r", "\n").strip()


def usable_native_text(text: str) -> bool:
    # Fall back when the fast extractor returns missing or suspicious text.
    return bool(text and any(char.isalnum() for char in text)
                and "\ufffd" not in text and "\x00" not in text)


def open_pdfium(file_path: str, total_pages: int):
    engine = os.getenv("DOCUNEXUS_PDF_ENGINE", "pdfium").strip().lower()

    if engine == "pypdf":
        return None

    if engine != "pdfium":
        raise ValueError("DOCUNEXUS_PDF_ENGINE must be pdfium or pypdf")

    if PDF_RENDER_LOCK is None:
        logger.warning("Shared PDFium lock unavailable; using pypdf")
        return None

    try:
        import pypdfium2 as pdfium

        with PDF_RENDER_LOCK:
            document = pdfium.PdfDocument(file_path)
            try:
                if len(document) != total_pages:
                    raise ValueError("PDF page count mismatch")
            except Exception:
                document.close()
                raise

        logger.info("Using PDFium native text extraction")
        return document

    except Exception:
        logger.exception("PDFium unavailable; using pypdf")
        return None


def extract_pdfium_page(document, page_number: int) -> str:
    # All page handles are closed before releasing the shared lock.
    with PDF_RENDER_LOCK:
        with closing(document[page_number - 1]) as page:
            with closing(page.get_textpage()) as text_page:
                text = text_page.get_text_bounded(errors="strict")

    return normalize_text(text)


def iter_pdf_pages(file_path: str) -> Iterator[tuple[int, int, str]]:
    ocr_enabled = (
        os.getenv("DOCUNEXUS_OCR_ENABLED", "false").lower() == "true"
    )

    ocr_pages = 0
    text_pages = 0
    empty_pages = 0
    skipped_pages = 0
    pdfium_pages = 0
    pypdf_pages = 0
    started = time.perf_counter()

    with open(file_path, "rb") as pdf_file:
        reader = PdfReader(pdf_file)

        if reader.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported")

        total_pages = len(reader.pages)

        if total_pages == 0:
            raise ValueError("PDF does not contain any pages")

        if total_pages > MAX_PDF_PAGES:
            raise ValueError(
                f"PDF exceeds the maximum {MAX_PDF_PAGES} pages limit"
            )

        logger.info("PDF extraction started: pages=%s", total_pages)
        pdfium_document = open_pdfium(file_path, total_pages)

        try:
            for page_number in range(1, total_pages + 1):
                # Fast path: PDFium native text.
                if pdfium_document is not None:
                    try:
                        text = extract_pdfium_page(
                            pdfium_document, page_number
                        )
                        if usable_native_text(text):
                            pdfium_pages += 1
                            text_pages += 1
                        else:
                            text = ""
                    except Exception as error:
                        logger.warning(
                            "PDFium extraction failed on page %s: %s",
                            page_number, error
                        )
                        text = ""

                    if text:
                        yield page_number, total_pages, text
                        continue

                # Compatibility path: pypdf native text.
                page = reader.pages[page_number - 1]
                force_render = False
                page_text = ""

                try:
                    page_text = normalize_text(page.extract_text())
                except Exception as error:
                    logger.warning(
                        "pypdf extraction failed on page %s: %s",
                        page_number, error
                    )

                    if not ocr_enabled:
                        raise ValueError(
                            f"Unable to extract text from page {page_number}"
                        ) from error

                    force_render = True

                if page_text:
                    pypdf_pages += 1
                    text_pages += 1
                    yield page_number, total_pages, page_text
                    continue

                # Do not send genuinely blank pages to the OCR API.
                if not force_render:
                    try:
                        contents = page.get_contents()

                        if (
                            (
                                contents is None
                                or all(
                                    operator in NON_PAINTING_OPERATORS
                                    for _, operator in contents.operations
                                )
                            )
                            and not page.get("/Annots")
                        ):
                            empty_pages += 1
                            yield page_number, total_pages, ""
                            continue

                    except Exception as error:
                        logger.warning(
                            "Page inspection failed on page %s: %s",
                            page_number, error
                        )

                        if not ocr_enabled:
                            raise ValueError(
                                f"Unable to inspect page {page_number}"
                            ) from error

                        force_render = True

                if not ocr_enabled:
                    skipped_pages += 1
                    logger.warning("OCR disabled for page %s", page_number)
                    yield page_number, total_pages, ""
                    continue

                if ocr_pages >= MAX_OCR_PAGES:
                    raise ValueError(
                        f"PDF requires OCR for more than {MAX_OCR_PAGES} "
                        "pages. Please split the scanned PDF "
                        "into smaller documents."
                    )

                ocr_pages += 1

                try:
                    # No PDFium lock is held here. The OCR service
                    # takes its own shared lock only when rendering.
                    ocr_text = normalize_text(
                        ocr_service.extract_text_from_pdf_page(
                            page=page,
                            file_path=file_path,
                            page_number=page_number,
                            force_render=force_render
                        )
                    )
                    if ocr_text:
                        text_pages += 1
                        logger.info("OCR successful on page %s", page_number)
                    else:
                        empty_pages += 1
                        logger.info(
                            "No visible text detected on page %s", page_number
                        )

                except Exception as error:
                    logger.exception("OCR failed on page %s", page_number)
                    raise ValueError(
                        f"Unable to extract text from page {page_number}"
                    ) from error

                yield page_number, total_pages, ocr_text

            logger.info(
                "PDF extraction completed: total_pages=%s, "
                "text_pages=%s, pdfium_pages=%s, pypdf_pages=%s, "
                "empty_pages=%s, skipped_pages=%s, ocr_pages=%s, "
                "wall_time=%.2fs",
                total_pages, text_pages, pdfium_pages, pypdf_pages,
                empty_pages, skipped_pages, ocr_pages,
                time.perf_counter() - started
            )

        finally:
            if pdfium_document is not None:
                with PDF_RENDER_LOCK:
                    pdfium_document.close()


# Retained for backward compatibility.
def extract_text_from_pdf(file_path: str) -> str:
    with closing(iter_pdf_pages(file_path)) as pages:
        return "\n".join(
            page_text
            for _, _, page_text in pages
            if page_text.strip()
        )
