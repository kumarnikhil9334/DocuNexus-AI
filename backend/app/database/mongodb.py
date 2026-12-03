from pymongo import MongoClient
from app.config import MONGODB_URI, MONGODB_DATABASE

client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=10000
)

db = client[MONGODB_DATABASE]


# Existing collections
documents_collection = db["documents"]
chunks_collection = db["document_chunks"]
cache_collection = db["semantic_cache"]


# New collections for DocuNexus AI 2.0
users_collection = db["users"]
conversations_collection = db["conversations"]
messages_collection = db["messages"]
search_history_collection = db["search_history"]


def test_connection():
    client.admin.command("ping")
    return "MongoDB connected successfully"