from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.auth_routes import router as auth_router
from app.routes.document_routes import router as document_router
from app.routes.chat_routes import router as chat_router
from app.routes.conversation_routes import router as conversation_router


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="DocuNexus AI",
    description=(
        "AI-Powered Knowledge Repository "
        "& Document Intelligence Platform"
    ),
    version="2.0.0"
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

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


# ==========================================
# REGISTER API ROUTERS
# ==========================================

app.include_router(auth_router)

app.include_router(document_router)

app.include_router(chat_router)

app.include_router(conversation_router)


# ==========================================
# HOME ENDPOINT
# ==========================================

@app.get("/")
def home():

    return {
        "project": "DocuNexus AI",
        "version": "2.0.0",
        "message": "DocuNexus AI Backend is running"
    }


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/health")
def health():

    return {
        "status": "healthy"
    }