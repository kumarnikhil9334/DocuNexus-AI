import os
import ssl
from pathlib import Path

from celery import Celery
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

REDIS_URL = os.environ["REDIS_URL"]

celery_app = Celery(
    "docunexus",
    broker=REDIS_URL
)

celery_app.conf.update(
    broker_use_ssl={
        "ssl_cert_reqs": ssl.CERT_REQUIRED
    },
    broker_connection_retry_on_startup=True,
    task_default_queue="docunexus_pdf",
    task_serializer="json",
    accept_content=["json"],
    task_ignore_result=True,
    worker_prefetch_multiplier=1
)


@celery_app.task
def test_worker():
    return "DocuNexus Worker Connected Successfully"

@celery_app.task(name="docunexus.process_pdf")
def process_pdf_task(job_id: str):

    from datetime import datetime, timezone
    from app.database.mongodb import documents_collection
    from app.services.document_service import process_and_store_pdf

    jobs = documents_collection.database["pdf_processing_jobs"]

    job = jobs.find_one_and_update(
        {"_id": job_id, "status": "queued"},
        {
            "$set": {
                "status": "processing",
                "started_at": datetime.now(timezone.utc)
            }
        }
    )

    if not job:
        return {"status": "skipped"}

    try:
        result = process_and_store_pdf(
            file_path=job["file_path"],
            user_id=job["user_id"]
        )

    except Exception:
        jobs.update_one(
            {"_id": job_id},
            {
                "$set": {
                    "status": "failed",
                    "message": "PDF processing failed",
                    "finished_at": datetime.now(timezone.utc)
                }
            }
        )
        raise

    jobs.update_one(
        {"_id": job_id},
        {
            "$set": {
                "status": "completed",
                "result": result,
                "finished_at": datetime.now(timezone.utc)
            }
        }
    )

    return {"status": "completed", "job_id": job_id}