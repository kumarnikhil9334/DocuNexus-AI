
import socketio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.auth_routes import router as auth_router
from app.routes.document_routes import router as document_router
from app.routes.chat_routes import router as chat_router
from app.routes.conversation_routes import router as conversation_router
from app.realtime.socket_server import sio, ALLOWED_ORIGINS


app = FastAPI(
    title="DocuNexus AI",
    description=(
        "AI-Powered Knowledge Repository "
        "& Document Intelligence Platform"
    ),
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(auth_router)
app.include_router(document_router)
app.include_router(chat_router)
app.include_router(conversation_router)


@app.get("/")
def home():
    return {
        "project": "DocuNexus AI",
        "version": "2.0.0",
        "message": "DocuNexus AI Backend is running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


application = socketio.ASGIApp(
    socketio_server=sio,
    other_asgi_app=app,
    socketio_path="socket.io"
)
