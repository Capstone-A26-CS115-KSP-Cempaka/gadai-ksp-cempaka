import os
from fastapi import FastAPI, HTTPException, Header, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from app.chatbot import KSPAssistant

app = FastAPI(
    title="KSP Cempaka Charta Sejahtera — AI Service API",
    description=(
        "Layanan FastAPI untuk asisten virtual hybrid (Linear SVM Intent Router + FAISS Vector DB "
        "+ Kalkulator Deterministik + Gemini Multimodal Multi-Item RAG + Dynamic Rates Config) KSP Cempaka Charta Sejahtera."
    ),
    version="2.9.0",
)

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

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB per file


def verify_api_key(x_api_key: str | None):
    is_local = APP_ENV in {"local", "dev", "development"}
    if not is_local and not INTERNAL_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Server misconfiguration: AI_SERVICE_API_KEY wajib diisi di lingkungan non-lokal.",
        )
    if INTERNAL_API_KEY and x_api_key != INTERNAL_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")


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


class RatesUpdateRequest(BaseModel):
    monthly_interest_rate: float | None = Field(
        default=None,
        gt=0,
        le=0.20,
        description="Suku bunga per bulan dalam desimal (contoh: 0.02 untuk 2%).",
        examples=[0.02],
    )
    category_percentages: dict[str, float] | None = Field(
        default=None,
        description="Mapping kategori ke persentase plafon desimal (contoh: {'emas': 0.85, 'elektronik_gadget': 0.80}).",
        examples=[{"emas": 0.85, "elektronik_gadget": 0.80}],
    )


class ChatResponse(BaseModel):
    status: str
    intent: str
    source: str
    reply: str


class ImageAppraisalResponse(BaseModel):
    status: str
    intent: str
    source: str
    appraisals: list[dict] = []
    followup_template: str = ""
    reply: str


@app.get("/", tags=["Health Check"])
@app.get("/health", tags=["Health Check"])
def health_check():
    return {
        "status": "ok",
        "service": "KSP Cempaka AI Assistant",
        "version": "2.9.0",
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


@app.post("/api/v1/assistant/chat/image", response_model=ImageAppraisalResponse, tags=["Assistant"])
async def chat_image_endpoint(
    user_id: str = Form(..., min_length=1, max_length=100),
    message: str = Form(default="", max_length=500),
    file: UploadFile = File(..., description="Foto barang utama (wajib — JPG, PNG, WEBP)."),
    file_2: UploadFile | None = File(default=None, description="Foto barang ke-2 (opsional)."),
    file_3: UploadFile | None = File(default=None, description="Foto barang ke-3 (opsional)."),
    file_4: UploadFile | None = File(default=None, description="Foto barang ke-4 (opsional)."),
    x_api_key: str | None = Header(default=None),
):
    verify_api_key(x_api_key)

    cleaned_user_id = user_id.strip()
    if not cleaned_user_id:
        raise HTTPException(status_code=400, detail="user_id tidak boleh kosong.")

    uploaded_files = [f for f in (file, file_2, file_3, file_4) if f is not None and f.filename]
    if not uploaded_files:
        raise HTTPException(status_code=400, detail="Minimal unggah 1 file gambar.")

    processed_images: list[tuple[bytes, str]] = []
    for f in uploaded_files:
        if f.content_type not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Format file '{f.filename}' tidak didukung. Gunakan JPG, PNG, atau WEBP.",
            )
        img_bytes = await f.read()
        if not img_bytes:
            raise HTTPException(status_code=400, detail=f"File '{f.filename}' kosong.")
        if len(img_bytes) > MAX_IMAGE_SIZE_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"Ukuran file '{f.filename}' melebihi batas maksimal 5 MB.",
            )
        processed_images.append((img_bytes, f.content_type))

    try:
        hasil = assistant.estimate_from_images(
            images=processed_images,
            user_id=cleaned_user_id,
            user_message=message,
        )
        return ImageAppraisalResponse(
            status="success",
            intent=hasil["intent"],
            source=hasil["source"],
            appraisals=hasil.get("appraisals", []),
            followup_template=hasil.get("followup_template", ""),
            reply=hasil["reply"],
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi gangguan internal saat menganalisis gambar: {type(e).__name__}",
        )


@app.get("/api/v1/assistant/config/rates", tags=["Configuration"])
def get_rates_config(x_api_key: str | None = Header(default=None)):
    verify_api_key(x_api_key)
    return {
        "status": "success",
        "rates": assistant.get_rates(),
    }


@app.post("/api/v1/assistant/config/rates", tags=["Configuration"])
def update_rates_config(
    payload: RatesUpdateRequest,
    x_api_key: str | None = Header(default=None),
):
    verify_api_key(x_api_key)
    try:
        updated = assistant.update_rates(
            monthly_interest_rate=payload.monthly_interest_rate,
            category_percentages=payload.category_percentages,
        )
        return {
            "status": "success",
            "message": "Konfigurasi tarif gadai berhasil diperbarui secara real-time.",
            "rates": updated,
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))