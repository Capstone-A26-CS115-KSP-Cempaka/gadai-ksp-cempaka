/** Tes pemanggil ai-service: null bila gagal, alasan gagal tercatat di log tanpa kunci API. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { env } = await import('../src/config/env.js');
const { callAiService } = await import('../src/lib/aiClient.js');

let asli;
let log;
beforeEach(() => {
  asli = { ...env.aiService };
  Object.assign(env.aiService, {
    url: 'http://ai.test',
    apiKey: 'rahasia-jangan-dicatat',
    timeoutMs: 50,
  });
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(env.aiService, asli);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const jawab = (status, isi) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(isi), { status })),
  );

describe('callAiService', () => {
  it('sukses → isi JSON; kunci dikirim lewat X-API-Key', async () => {
    jawab(200, { ok: 1 });
    expect(await callAiService('/a', { x: 1 })).toEqual({ ok: 1 });
    const [url, opsi] = fetch.mock.calls[0];
    expect(url).toBe('http://ai.test/a');
    expect(opsi.headers['X-API-Key']).toBe('rahasia-jangan-dicatat');
    expect(log).not.toHaveBeenCalled();
  });

  it('401 → null + log dengan petunjuk kunci, tanpa membocorkan kunci', async () => {
    jawab(401, { detail: 'Invalid or missing X-API-Key header.' });
    expect(await callAiService('/b-401', {})).toBeNull();
    const pesan = log.mock.calls[0][0];
    expect(pesan).toContain('ai-service /b-401 menjawab 401');
    expect(pesan).toContain('AI_SERVICE_API_KEY backend dan ai-service tidak sama');
    expect(pesan).toContain('Invalid or missing X-API-Key header.');
    expect(pesan).not.toContain('rahasia-jangan-dicatat');
  });

  it('422 dengan detail daftar → ringkas di log', async () => {
    jawab(422, { detail: [{ loc: ['body', 'gadai'], msg: 'Field required' }] });
    expect(await callAiService('/c-422', {})).toBeNull();
    expect(log.mock.calls[0][0]).toMatch(
      /menjawab 422 \(data yang dikirim ditolak\): .*Field required/,
    );
  });

  it('tidak bisa dihubungi / lambat → null + sebabnya', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Promise.reject(
          Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }),
        ),
      ),
    );
    expect(await callAiService('/d-mati', {})).toBeNull();
    expect(log.mock.calls[0][0]).toBe(
      'ai-service /d-mati tidak bisa dihubungi di http://ai.test (ECONNREFUSED)',
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new DOMException('t', 'TimeoutError'))),
    );
    expect(await callAiService('/e-lambat', {})).toBeNull();
    expect(log.mock.calls[1][0]).toBe('ai-service /e-lambat tidak menjawab dalam 50 ms');
  });

  it('pesan yang sama tidak diulang dalam semenit (jadwal harian memanggil ratusan kali)', async () => {
    jawab(401, { detail: 'x' });
    for (let i = 0; i < 5; i++) await callAiService('/f-ulang', {});
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('tanpa AI_SERVICE_URL → null tanpa memanggil apa pun', async () => {
    env.aiService.url = '';
    vi.stubGlobal('fetch', vi.fn());
    expect(await callAiService('/g', {})).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
