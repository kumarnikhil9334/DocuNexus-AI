from pymongo import MongoClient
from app.config import MONGODB_URI, MONGODB_DATABASE

client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=10000
)

db = client[MONGODB_DATABASE]

documents_collection = db["documents"]
chunks_collection = db["document_chunks"]
cache_collection = db["semantic_cache"]


def test_connection():
    client.admin.command("ping")
    return "MongoDB connected successfully"