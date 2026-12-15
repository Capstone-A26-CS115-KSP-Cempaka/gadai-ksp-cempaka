# Image ai-service untuk deploy (Railway). Dibangun dari folder ai-service/ sebagai root.
# Python disamakan dengan versi saat model dilatih agar berkas .joblib bisa dimuat.
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8000

# LightGBM di Linux butuh libgomp (OpenMP).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

# Hanya yang dibutuhkan saat berjalan; .env, venv, notebook, laporan, dan tes tidak ikut.
COPY app ./app
COPY models ./models
COPY data/asisten ./data/asisten

RUN useradd --uid 10001 --no-create-home ai
USER ai

EXPOSE 8000
# 0.0.0.0 (IPv4): "--host ::" di uvicorn hanya menerima IPv6 sehingga health check gagal.
# Satu worker: riwayat obrolan disimpan di memori proses.
CMD ["sh", "-c", "exec uvicorn app.main:app --host ${HOST:-0.0.0.0} --port ${PORT} --workers 1"]
