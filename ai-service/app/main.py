import os
from collections import Counter
from fastapi import Depends, FastAPI, HTTPException, Header, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ValidationError, field_validator
from app.chatbot import KSPAssistant
from app.ds_prediksi_tunggakan.api import router as prediksi_tunggakan_router

app = FastAPI(
    title="KSP Cempaka Charta Sejahtera — AI Service API",
    description=(
        "Layanan FastAPI untuk asisten virtual hybrid (Linear SVM Intent Router + FAISS Vector DB "
        "+ Kalkulator Deterministik + Gemini Multimodal RAG) dan prediksi risiko tunggakan KSP Cempaka Charta Sejahtera."
    ),
    version="2.11.0",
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

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_IMAGE_FIELD_NAMES = {"file", "file_2", "file_3", "file_4"}
ALLOWED_RATE_CATEGORIES = {
    "emas",
    "elektronik_gadget",
    "kendaraan_motor",
    "sepeda",
    "elektronik_rumah_tangga",
    "umum",
}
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


def detect_real_image_mime(data: bytes) -> str | None:
    """Memverifikasi format file gambar berdasarkan magic bytes biner asli, bukan hanya header klien."""
    if len(data) >= 3 and data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


class RatesOverride(BaseModel):
    monthly_interest_rate: float | None = Field(
        default=None,
        ge=0.001,
        le=0.20,
        description="Opsional: suku bunga bulanan dari Parameter Gadai backend (misal 0.02 untuk 2%).",
    )
    category_percentages: dict[str, float] | None = Field(
        default=None,
        description="Opsional: persentase plafon kategori dari Parameter Gadai backend (rentang 0.10 - 1.00).",
    )

    @field_validator("category_percentages")
    @classmethod
    def validate_category_percentages(cls, value: dict[str, float] | None) -> dict[str, float] | None:
        if value is None:
            return None
        for cat_key, pct in value.items():
            if cat_key not in ALLOWED_RATE_CATEGORIES:
                raise ValueError(
                    f"Kategori '{cat_key}' tidak dikenal. Pilih dari: {', '.join(sorted(ALLOWED_RATE_CATEGORIES))}."
                )
            if not (0.10 <= float(pct) <= 1.00):
                raise ValueError(
                    f"Persentase plafon untuk '{cat_key}' harus berada di antara 0.10 (10%) dan 1.00 (100%)."
                )
        return value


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
    rates_override: RatesOverride | None = Field(
        default=None,
        description="Opsional: override tarif bunga/kategori dari Parameter Gadai database backend.",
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
    chart_data: dict | None = None


class ImageAnalysisResponse(BaseModel):
    status: str
    intent: str
    source: str
    items: list[dict] = []
    followup_template: str = ""
    reply: str
    chart_data: dict | None = None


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
        "version": "2.11.0",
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
        rates_dict = payload.rates_override.model_dump(exclude_none=True) if payload.rates_override else None
        hasil = assistant.reply(
            user_message=payload.message,
            user_id=payload.user_id,
            transaction_context=payload.transaction_context,
            rates_override=rates_dict,
        )
        return ChatResponse(
            status="success",
            intent=hasil["intent"],
            source=hasil["source"],
            reply=hasil["reply"],
            chart_data=hasil.get("chart_data"),
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi gangguan internal pada layanan AI: {type(e).__name__}",
        )


@app.post("/api/v1/assistant/chat/image", response_model=ImageAnalysisResponse, tags=["Assistant"])
async def chat_image_endpoint(
    request: Request,
    user_id: str = Form(..., min_length=1, max_length=100),
    message: str = Form(default="", max_length=500),
    rates_override: str | None = Form(
        default=None,
        description="Opsional: JSON string override tarif dari Parameter Gadai backend.",
    ),
    file: UploadFile = File(..., description="Foto barang utama (wajib — JPG, PNG, WEBP, maks 5 MB)."),
    file_2: UploadFile | None = File(default=None, description="Foto barang ke-2 (opsional)."),
    file_3: UploadFile | None = File(default=None, description="Foto barang ke-3 (opsional)."),
    file_4: UploadFile | None = File(default=None, description="Foto barang ke-4 (opsional)."),
    x_api_key: str | None = Header(default=None),
):
    verify_api_key(x_api_key)

    cleaned_user_id = user_id.strip()
    if not cleaned_user_id:
        raise HTTPException(status_code=400, detail="user_id tidak boleh kosong.")

    # Parse & validasi rates_override jika dikirim via form-data
    rates_dict: dict | None = None
    if rates_override and rates_override.strip():
        try:
            parsed_rates = RatesOverride.model_validate_json(rates_override)
            rates_dict = parsed_rates.model_dump(exclude_none=True)
        except ValidationError as ve:
            raise HTTPException(status_code=422, detail=ve.errors())

    # Tolak field tidak dikenal maupun field duplikat (misal field 'file' dikirim 2x)
    form_data = await request.form()
    allowed_form_fields = {"user_id", "message", "rates_override"} | ALLOWED_IMAGE_FIELD_NAMES
    field_counts = Counter(field_name for field_name, _ in form_data.multi_items())

    for field_name, count in field_counts.items():
        if field_name not in allowed_form_fields:
            raise HTTPException(
                status_code=400,
                detail=f"Field '{field_name}' tidak didukung. Maksimal unggah 4 foto (file, file_2, file_3, file_4).",
            )
        if count > 1:
            raise HTTPException(
                status_code=400,
                detail=f"Field '{field_name}' dikirim lebih dari satu kali ({count}x). Gunakan file, file_2, file_3, dan file_4 secara terpisah.",
            )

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
        real_mime = detect_real_image_mime(img_bytes)
        if real_mime is None or real_mime not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Isi file '{f.filename}' bukan gambar JPG, PNG, atau WEBP yang valid.",
            )
        processed_images.append((img_bytes, real_mime))

    try:
        hasil = assistant.analyze_collateral_images(
            images=processed_images,
            user_id=cleaned_user_id,
            user_message=message,
            rates_override=rates_dict,
        )
        return ImageAnalysisResponse(
            status="success",
            intent=hasil["intent"],
            source=hasil["source"],
            items=hasil.get("items", []),
            followup_template=hasil.get("followup_template", ""),
            reply=hasil["reply"],
            chart_data=hasil.get("chart_data"),
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi gangguan internal saat menganalisis gambar: {type(e).__name__}",
        )