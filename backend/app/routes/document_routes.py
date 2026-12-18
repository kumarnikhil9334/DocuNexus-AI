
import logging
import os

from datetime import datetime, timezone
from typing import List, Annotated
from pathlib import Path
from uuid import uuid4
from bson import ObjectId

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    Depends,
    HTTPException
)

from app.celery_app import process_pdf_task

from app.services.document_service import (
    process_and_store_pdf
)

from app.database.mongodb import (
    documents_collection,
    chunks_collection
)

from app.routes.auth_routes import get_current_user


logger = logging.getLogger(__name__)

jobs_collection = documents_collection.database[
    "pdf_processing_jobs"
]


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


# CONFIGURABLE PDF UPLOAD LIMIT

MAX_FILE_SIZE_MB = int(
    os.getenv("DOCUNEXUS_MAX_PDF_MB", "10")
)

if MAX_FILE_SIZE_MB < 1:
    raise ValueError(
        "PDF upload limit must be positive"
    )

MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024

UPLOAD_CHUNK_SIZE = 1024 * 1024


# SAVE PDF IN CHUNKS

def save_uploaded_pdf(
    file: UploadFile,
    file_path: Path
) -> int:

    source = file.file

    source.seek(0)

    header = source.read(5)

    if header != b"%PDF-":
        raise ValueError("Invalid PDF file")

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
        raise ValueError("PDF file is empty")

    return total_bytes


# CLEAN UP PARTIAL FILES

def remove_partial_file(file_path: Path):

    try:
        file_path.unlink(missing_ok=True)

    except OSError:
        logger.exception(
            "Unable to remove partial PDF"
        )


# FORMAT DOCUMENT DETAILS

def format_document(doc):

    return {
        "document_id": str(doc["_id"]),
        "filename": doc["filename"],
        "total_chunks": doc.get("total_chunks", 0),
        "total_characters": doc.get(
            "total_characters", 0
        ),
        "total_pages": doc.get("total_pages"),
        "file_size": doc.get("file_size", 0),
        "created_at": doc.get("created_at")
    }


# VERIFY DOCUMENT OWNERSHIP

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


# EXISTING SYNCHRONOUS PDF UPLOAD API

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

        file_path = (
            user_upload_dir
            / f"{uuid4().hex}_{filename}"
        )

        try:

            if not filename.lower().endswith(".pdf"):
                raise ValueError(
                    "Only PDF files are allowed"
                )

            file_size = save_uploaded_pdf(
                file=file,
                file_path=file_path
            )

            logger.info(
                "PDF saved successfully: bytes=%s",
                file_size
            )

            result = process_and_store_pdf(
                file_path=str(file_path),
                user_id=user_id
            )

            results.append({
                "status": "success",
                **result
            })

        except ValueError as error:

            remove_partial_file(file_path)

            results.append({
                "filename": filename,
                "status": "failed",
                "message": str(error)
            })

        except Exception:

            logger.exception(
                "PDF processing failed"
            )

            remove_partial_file(file_path)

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


# NEW BACKGROUND PDF UPLOAD API
# REDIS + CELERY

@router.post("/upload/queued", status_code=202)
def queue_pdf_upload(
    files: Annotated[
        List[UploadFile],
        File(
            description="Queue multiple PDF files",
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

        job_id = uuid4().hex

        file_path = (
            user_upload_dir
            / f"{job_id}_{filename}"
        )

        try:

            if not filename.lower().endswith(".pdf"):

                raise ValueError(
                    "Only PDF files are allowed"
                )

            file_size = save_uploaded_pdf(
                file=file,
                file_path=file_path
            )

            logger.info(
                "PDF saved: job=%s bytes=%s",
                job_id,
                file_size
            )

        except ValueError as error:

            remove_partial_file(file_path)

            results.append({
                "filename": filename,
                "status": "failed",
                "message": str(error)
            })

        except Exception:

            logger.exception("PDF upload failed")

            remove_partial_file(file_path)

            results.append({
                "filename": filename,
                "status": "failed",
                "message": "PDF upload failed"
            })

        else:

            try:

                # Store processing job in MongoDB

                jobs_collection.insert_one({
                    "_id": job_id,
                    "user_id": user_id,
                    "filename": filename,
                    "file_path": str(file_path),
                    "file_size": file_size,
                    "status": "queued",
                    "created_at": datetime.now(
                        timezone.utc
                    )
                })

                # Send job to Redis and Celery

                process_pdf_task.apply_async(
                    args=[job_id],
                    task_id=job_id,
                    retry=False
                )

                results.append({
                    "job_id": job_id,
                    "filename": filename,
                    "status": "queued"
                })

                logger.info(
                    "PDF job queued: %s",
                    job_id
                )

            except Exception:

                logger.exception(
                    "PDF queue submission failed"
                )

                status = "unknown"
                message = (
                    "Check job status before retrying"
                )

                try:

                    updated = jobs_collection.update_one(
                        {
                            "_id": job_id,
                            "status": "queued"
                        },
                        {
                            "$set": {
                                "status": "failed",
                                "message":
                                    "Queue submission failed",
                                "finished_at": datetime.now(
                                    timezone.utc
                                )
                            }
                        }
                    )

                    if updated.matched_count:
                        status = "failed"
                        message = "Queue submission failed"

                    else:
                        job = jobs_collection.find_one({
                            "_id": job_id
                        })

                        if job:
                            status = job["status"]
                        else:
                            status = "failed"
                            message = "Job creation failed"

                except Exception:

                    logger.exception(
                        "Job status update failed"
                    )

                results.append({
                    "job_id": job_id,
                    "filename": filename,
                    "status": status,
                    "message": message
                })

        finally:

            file.file.close()

    return {
        "total_files": len(files),
        "queued": sum(
            r["status"] == "queued"
            for r in results
        ),
        "results": results
    }


# GET PDF PROCESSING JOB STATUS

@router.get("/jobs/{job_id}")
def get_pdf_job_status(
    job_id: str,
    user=Depends(get_current_user)
):

    user_id = str(user["_id"])

    job = jobs_collection.find_one({
        "_id": job_id,
        "user_id": user_id
    })

    if not job:

        raise HTTPException(
            status_code=404,
            detail="Job not found"
        )

    return {
        "job_id": job_id,
        "filename": job["filename"],
        "status": job["status"],
        "file_size": job.get("file_size", 0),
        "created_at": job.get("created_at"),
        "started_at": job.get("started_at"),
        "finished_at": job.get("finished_at"),
        "result": job.get("result"),
        "message": job.get("message")
    }


# GET AUTHENTICATED USER'S PDF DOCUMENTS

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


# KNOWLEDGE REPOSITORY STATISTICS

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


# GET INDIVIDUAL DOCUMENT DETAILS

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


# GET PDF CHUNKS FOR CHUNK EXPLORER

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
