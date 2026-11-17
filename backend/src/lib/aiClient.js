import { env } from '../config/env.js';

// Pemanggil layanan AI/DS (folder ai-service/, FastAPI).
// Hanya back-end yang boleh memanggilnya; kunci API dikirim lewat header X-API-Key.
// Batas waktu 8 detik (NFR-09). Bila gagal, kembalikan null agar fitur memakai fallback.
export async function callAiService(path, body) {
  if (!env.aiService.url) return null;
  try {
    const res = await fetch(`${env.aiService.url}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': env.aiService.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.aiService.timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
