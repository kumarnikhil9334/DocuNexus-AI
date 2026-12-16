
import logging
import os

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    Depends,
    HTTPException
)

from typing import List, Annotated
from pathlib import Path
from uuid import uuid4
from bson import ObjectId

from app.services.document_service import process_and_store_pdf

from app.database.mongodb import (
    documents_collection,
    chunks_collection
)

from app.routes.auth_routes import get_current_user


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/documents",
    tags=["Documents"]
)


UPLOAD_DIR = (
    Path(__file__).resolve().parents[2]
    / "uploads"
)

UPLOAD_DIR.mkdir(
    parents=True,
    exist_ok=True
)


# Configurable PDF upload limit

MAX_FILE_SIZE_MB = int(
    os.getenv("DOCUNEXUS_MAX_PDF_MB", "10")
)

if MAX_FILE_SIZE_MB < 1:
    raise ValueError(
        "PDF upload limit must be positive"
    )

MAX_FILE_SIZE = (
    MAX_FILE_SIZE_MB * 1024 * 1024
)

UPLOAD_CHUNK_SIZE = 1024 * 1024


# Save PDF in chunks to reduce memory usage

def save_uploaded_pdf(
    file: UploadFile,
    file_path: Path
) -> int:

    source = file.file

    source.seek(0)

    header = source.read(5)

    if header != b"%PDF-":
        raise ValueError(
            "Invalid PDF file"
        )

    source.seek(0)

    total_bytes = 0

    with file_path.open("wb") as target:

        while True:

            chunk = source.read(
                UPLOAD_CHUNK_SIZE
            )

            if not chunk:
                break

            total_bytes += len(chunk)

            if total_bytes > MAX_FILE_SIZE:

                raise ValueError(
                    f"PDF exceeds "
                    f"{MAX_FILE_SIZE_MB} MB limit"
                )

            target.write(chunk)

    if total_bytes == 0:

        raise ValueError(
            "PDF file is empty"
        )

    return total_bytes


# Format document details

def format_document(doc):

    return {
        "document_id": str(doc["_id"]),
        "filename": doc["filename"],
        "total_chunks": doc.get("total_chunks", 0),
        "total_characters": doc.get("total_characters", 0),
        "total_pages": doc.get("total_pages"),
        "file_size": doc.get("file_size", 0),
        "created_at": doc.get("created_at")
    }


# Verify document ownership

def get_owned_document(document_id, user_id):

    if not ObjectId.is_valid(document_id):

        raise HTTPException(
            status_code=400,
            detail="Invalid document ID"
        )

    document = documents_collection.find_one({
        "_id": ObjectId(document_id),
        "user_id": user_id
    })

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    return document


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
    ],
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    user_upload_dir = UPLOAD_DIR / user_id

    user_upload_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    results = []

    for file in files:

        filename = Path(
            (file.filename or "document.pdf")
            .replace("\\", "/")
        ).name

        if not filename.lower().endswith(".pdf"):

            results.append({
                "filename": filename,
                "status": "failed",
                "message": "Only PDF files are allowed"
            })

            file.file.close()

            continue

        file_path = (
            user_upload_dir
            / f"{uuid4().hex}_{filename}"
        )

        try:

            # Write PDF in 1 MB chunks

            file_size = save_uploaded_pdf(
                file=file,
                file_path=file_path
            )

            logger.info(
                "PDF saved successfully: bytes=%s",
                file_size
            )

            # Extract, embed and store document

            result = process_and_store_pdf(
                file_path=str(file_path),
                user_id=user_id
            )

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

            logger.exception(
                "PDF processing failed"
            )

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
            r["status"] == "success"
            for r in results
        ),

        "results": results
    }


# Get authenticated user's PDF documents

@router.get("/")
def get_documents(
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    documents = list(
        documents_collection.find({
            "user_id": user_id
        }).sort([
            ("created_at", -1),
            ("_id", -1)
        ])
    )

    results = [
        format_document(doc)
        for doc in documents
    ]

    return {
        "total_documents": len(results),
        "documents": results
    }


# Knowledge Repository statistics

@router.get("/stats")
def get_repository_stats(
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    documents = list(
        documents_collection.find(
            {"user_id": user_id},
            {
                "total_chunks": 1,
                "total_characters": 1,
                "file_size": 1
            }
        )
    )

    return {
        "total_documents": len(documents),

        "total_chunks": sum(
            doc.get("total_chunks", 0)
            for doc in documents
        ),

        "total_characters": sum(
            doc.get("total_characters", 0)
            for doc in documents
        ),

        "total_storage_bytes": sum(
            doc.get("file_size", 0)
            for doc in documents
        )
    }


# Get individual document details

@router.get("/{document_id}")
def get_document_details(
    document_id: str,
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    document = get_owned_document(
        document_id,
        user_id
    )

    return format_document(document)


# Get PDF chunks for Chunk Explorer

@router.get("/{document_id}/chunks")
def get_document_chunks(
    document_id: str,
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    document = get_owned_document(
        document_id,
        user_id
    )

    document_id = str(document["_id"])

    chunks = list(
        chunks_collection.find(
            {
                "document_id": document_id,
                "user_id": user_id
            },
            {
                "_id": 0,
                "chunk_id": 1,
                "text": 1,
                "character_count": 1,
                "embedding_dimensions": 1,
                "created_at": 1
            }
        ).sort("chunk_id", 1)
    )

    results = []

    for chunk in chunks:

        text = chunk.get("text", "")

        results.append({
            "chunk_id": chunk["chunk_id"],
            "text": text,

            "character_count": chunk.get(
                "character_count",
                len(text)
            ),

            "embedding_dimensions": chunk.get(
                "embedding_dimensions"
            ),

            "created_at": chunk.get(
                "created_at"
            )
        })

    return {
        "document_id": document_id,
        "filename": document["filename"],
        "total_chunks": len(results),

        "total_characters": document.get(
            "total_characters", 0
        ),

        "chunks": results
    }
