
from fastapi import APIRouter, UploadFile, File
from typing import List, Annotated
from pathlib import Path
from uuid import uuid4

from app.services.document_service import process_and_store_pdf
from app.database.mongodb import documents_collection


router = APIRouter(
    prefix="/documents",
    tags=["Documents"]
)

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024


# Upload multiple PDF documents
@router.post("/upload")
def upload_documents(
    files: Annotated[
        List[UploadFile],
        File(
            description="Upload multiple PDF files",
            json_schema_extra={
                "items": {
                    "type": "string",
                    "format": "binary"
                }
            }
        )
    ]
):

    results = []

    for file in files:

        filename = Path(file.filename or "document.pdf").name

        if not filename.lower().endswith(".pdf"):
            results.append({
                "filename": filename,
                "status": "failed",
                "message": "Only PDF files are allowed"
            })
            file.file.close()
            continue

        file_path = UPLOAD_DIR / f"{uuid4().hex}_{filename}"

        try:
            content = file.file.read(MAX_FILE_SIZE + 1)

            if len(content) > MAX_FILE_SIZE:
                raise ValueError("PDF exceeds 10 MB limit")

            if not content.startswith(b"%PDF-"):
                raise ValueError("Invalid PDF file")

            file_path.write_bytes(content)

            result = process_and_store_pdf(str(file_path))

            results.append({
                "status": "success",
                **result
            })

        except ValueError as error:
            file_path.unlink(missing_ok=True)

            results.append({
                "filename": filename,
                "status": "failed",
                "message": str(error)
            })

        except Exception:
            file_path.unlink(missing_ok=True)

            results.append({
                "filename": filename,
                "status": "failed",
                "message": "PDF processing failed"
            })

        finally:
            file.file.close()

    return {
        "total_files": len(files),
        "successful": sum(
            r["status"] == "success" for r in results
        ),
        "results": results
    }


# Get all uploaded PDF documents
@router.get("/")
def get_documents():

    documents = list(
        documents_collection.find().sort(
            [("created_at", -1), ("_id", -1)]
        )
    )

    results = []

    for doc in documents:

        results.append({
            "document_id": str(doc["_id"]),
            "filename": doc["filename"],
            "total_chunks": doc.get("total_chunks", 0),
            "total_characters": doc.get("total_characters", 0),
            "created_at": doc.get("created_at")
        })

    return {
        "total_documents": len(results),
        "documents": results
    }
