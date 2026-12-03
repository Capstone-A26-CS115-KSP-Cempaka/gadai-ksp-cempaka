import base64
import binascii
import os
from typing import Literal
from fastapi import Depends, FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from app.chatbot import KSPAssistant
from app.ds_prediksi_tunggakan.api import router as prediksi_tunggakan_router

app = FastAPI(
    title="KSP Cempaka Charta Sejahtera — AI Service API",
    description=(
        "Layanan FastAPI untuk asisten virtual hybrid (Linear SVM Intent Router + FAISS Vector DB "
        "+ Kalkulator Deterministik + Gemini RAG) KSP Cempaka Charta Sejahtera."
    ),
    version="2.5.0",
)

# Layanan ini dipanggil backend Node.js (server-to-server), sehingga tidak membuka CORS wildcard (*).
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "").strip()
if allowed_origins_env:
    origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-API-Key"],
    )

assistant = KSPAssistant()
APP_ENV = os.getenv("APP_ENV", "local").strip().lower()
INTERNAL_API_KEY = os.getenv("AI_SERVICE_API_KEY", "").strip()


def verify_api_key(x_api_key: str | None):
    is_local = APP_ENV in {"local", "dev", "development"}
    if not is_local and not INTERNAL_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Server misconfiguration: AI_SERVICE_API_KEY wajib diisi di lingkungan non-lokal.",
        )
    if INTERNAL_API_KEY and x_api_key != INTERNAL_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")


class ChatImage(BaseModel):
    """Satu foto lampiran anggota, base64 tanpa awalan data:. Backend sudah memeriksa JPG/PNG maks 2 MB."""

    data_base64: str = Field(..., min_length=1, max_length=2_800_000)
    mime: Literal["image/jpeg", "image/png"]

    def isi(self) -> tuple[bytes, str]:
        """(isi, mime); ValueError bila base64 rusak."""
        try:
            return base64.b64decode(self.data_base64, validate=True), self.mime
        except binascii.Error as e:
            raise ValueError("data_base64 bukan base64 yang valid.") from e


class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=1000,
        examples=["Halo min, kalau punya laptop taksiran 5 juta bisa dapet uang berapa ya?"],
    )
    user_id: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Wajib diisi ID unik nasabah/sesi agar riwayat percakapan tidak tercampur.",
        examples=["nasabah_001"],
    )
    transaction_context: str | None = Field(
        default=None,
        description="Opsional: ringkasan data transaksi aktif nasabah dari database backend Node.js",
        examples=[None],
    )
    # Foto lampiran anggota (opsional, maks 2 per pertanyaan); hanya diteruskan ke Gemini, tidak disimpan.
    images: list[ChatImage] = Field(
        default_factory=list,
        max_length=2,
        description="Opsional: maks 2 foto JPG/PNG (masing-masing maks 2 MB) dalam base64",
        examples=[[]],
    )

    @field_validator("message", "user_id")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field tidak boleh kosong atau hanya berisi spasi.")
        return cleaned


class IntentRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000, examples=["Cara nebus motor gimana?"])

    @field_validator("message")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Pesan tidak boleh kosong.")
        return cleaned


class ChatResponse(BaseModel):
    status: str
    intent: str
    source: str
    reply: str


def cek_kunci_api(x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)


# Prediksi risiko tunggakan (tim DS, Patrich): POST /api/v1/prediction/next-action
app.include_router(prediksi_tunggakan_router, dependencies=[Depends(cek_kunci_api)])


@app.get("/", tags=["Health Check"])
@app.get("/health", tags=["Health Check"])
def health_check():
    return {
        "status": "ok",
        "service": "KSP Cempaka AI Assistant",
        "version": "2.5.0",
        "vector_mode": assistant.embedding_mode,
        "knowledge_chunks": len(assistant.knowledge_chunks),
    }


@app.post("/api/v1/assistant/intent", tags=["Assistant"])
def classify_intent(payload: IntentRequest, x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)
    intent = assistant.classify_intent(payload.message)
    return {"status": "success", "intent": intent}


@app.post("/api/v1/assistant/chat", response_model=ChatResponse, tags=["Assistant"])
@app.post("/api/chat", response_model=ChatResponse, tags=["Assistant (Legacy Alias)"])
def chat_endpoint(payload: ChatRequest, x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)

    try:
        hasil = assistant.reply(
            user_message=payload.message,
            user_id=payload.user_id,
            transaction_context=payload.transaction_context,
            images=[g.isi() for g in payload.images],
        )
        return ChatResponse(
            status="success",
            intent=hasil["intent"],
            source=hasil["source"],
            reply=hasil["reply"],
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi gangguan internal pada layanan AI: {type(e).__name__}",
        )