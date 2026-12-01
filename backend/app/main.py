from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.document_routes import router as document_router
from app.routes.chat_routes import router as chat_router


app = FastAPI(
    title="DocuNexus AI",
    description="Multi-PDF RAG Chatbot with Semantic Caching",
    version="1.0.0"
)


# CORS configuration for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# Register document upload routes
app.include_router(document_router)


# Register AI chatbot routes
app.include_router(chat_router)


@app.get("/")
def home():
    return {
        "project": "DocuNexus AI",
        "message": "Backend is running successfully"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}