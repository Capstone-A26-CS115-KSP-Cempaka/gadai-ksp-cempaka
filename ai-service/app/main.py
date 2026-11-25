import os
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from app.chatbot import KSPAssistant, clean_text

app = FastAPI(
    title="KSP Cempaka Charta Sejahtera — AI Service API",
    description=(
        "Layanan FastAPI untuk asisten virtual hybrid (Linear SVM Intent Router + FAISS Vector DB "
        "+ Kalkulator Deterministik + Gemini RAG) KSP Cempaka Charta Sejahtera."
    ),
    version="2.4.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

assistant = KSPAssistant()
INTERNAL_API_KEY = os.getenv("AI_SERVICE_API_KEY", "").strip()


def verify_api_key(x_api_key: str | None):
    if INTERNAL_API_KEY and x_api_key != INTERNAL_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")


class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=1000,
        examples=["Halo min, kalau punya laptop taksiran 5 juta bisa dapet uang berapa ya?"],
    )
    user_id: str | None = Field(default="guest", examples=["nasabah_001"])
    transaction_context: str | None = Field(
        default=None,
        description="Opsional: ringkasan data transaksi aktif nasabah dari database backend Node.js",
        examples=[None],
    )


class IntentRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000, examples=["Cara nebus motor gimana?"])


class ChatResponse(BaseModel):
    status: str
    intent: str
    source: str
    reply: str


@app.get("/", tags=["Health Check"])
@app.get("/health", tags=["Health Check"])
def health_check():
    return {
        "status": "ok",
        "service": "KSP Cempaka AI Assistant",
        "version": "2.4.0",
        "vector_mode": assistant.embedding_mode,
        "knowledge_chunks": len(assistant.knowledge_chunks),
    }


@app.post("/api/v1/assistant/intent", tags=["Assistant"])
def classify_intent(payload: IntentRequest, x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)
    cleaned = clean_text(payload.message)
    intent = assistant.intent_model.predict([cleaned])[0]
    return {"status": "success", "intent": intent}


@app.post("/api/v1/assistant/chat", response_model=ChatResponse, tags=["Assistant"])
@app.post("/api/chat", response_model=ChatResponse, tags=["Assistant (Legacy Alias)"])
def chat_endpoint(payload: ChatRequest, x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)
    pesan = payload.message.strip()
    if not pesan:
        raise HTTPException(status_code=400, detail="Pesan tidak boleh kosong.")

    try:
        hasil = assistant.reply(
            user_message=pesan,
            user_id=payload.user_id or "guest",
            transaction_context=payload.transaction_context,
        )
        return ChatResponse(
            status="success",
            intent=hasil["intent"],
            source=hasil["source"],
            reply=hasil["reply"],
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi gangguan internal pada layanan AI: {type(e).__name__}",
        )