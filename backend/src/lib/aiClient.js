import { env } from '../config/env.js';

// Pemanggil layanan AI/DS (folder ai-service/, FastAPI).
// Hanya back-end yang boleh memanggilnya; kunci API dikirim lewat header X-API-Key.
// Batas waktu 8 detik (NFR-09). Bila gagal, kembalikan null agar fitur memakai fallback.
// Alasan gagal dicatat di log (tanpa isi permintaan dan tanpa kunci), mis. 401 = AI_SERVICE_API_KEY
// backend dan ai-service tidak sama.
// body FormData (unggah foto) dikirim apa adanya; fetch sendiri yang mengisi Content-Type multipart.
export async function callAiService(path, body) {
  if (!env.aiService.url) return null;
  const multipart = body instanceof FormData;
  try {
    const res = await fetch(`${env.aiService.url}${path}`, {
      method: 'POST',
      headers: {
        ...(!multipart && { 'Content-Type': 'application/json' }),
        'X-API-Key': env.aiService.apiKey,
      },
      body: multipart ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(env.aiService.timeoutMs),
    });
    if (!res.ok) {
      catatGagal(path, `menjawab ${res.status}${PETUNJUK[res.status] ?? ''}: ${await detail(res)}`);
      return null;
    }
    return await res.json();
  } catch (err) {
    const sebab =
      err.name === 'TimeoutError'
        ? `tidak menjawab dalam ${env.aiService.timeoutMs} ms`
        : `tidak bisa dihubungi di ${env.aiService.url} (${err.cause?.code ?? err.name})`;
    catatGagal(path, sebab);
    return null;
  }
}

const PETUNJUK = {
  401: ' (AI_SERVICE_API_KEY backend dan ai-service tidak sama)',
  404: ' (alamat endpoint salah atau versi ai-service lama)',
  422: ' (data yang dikirim ditolak)',
  503: ' (model ai-service tidak bisa dimuat)',
};

/** Pesan galat dari ai-service (FastAPI: { detail }), dipotong agar log tetap ringkas. */
async function detail(res) {
  const teks = await res.text().catch(() => '');
  try {
    const d = JSON.parse(teks).detail;
    return (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 300);
  } catch {
    return teks.slice(0, 300);
  }
}

// Pesan yang sama paling banyak sekali per menit (jadwal harian memanggil ratusan kali).
const JEDA_LOG_MS = 60_000;
const terakhirDicatat = new Map();
function catatGagal(path, sebab) {
  const pesan = `ai-service ${path} ${sebab}`;
  const kini = Date.now();
  if (kini - (terakhirDicatat.get(pesan) ?? 0) < JEDA_LOG_MS) return;
  terakhirDicatat.set(pesan, kini);
  console.error(pesan);
}
