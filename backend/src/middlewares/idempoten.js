import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';

/**
 * Header `Idempotency-Key` untuk aksi simpan uang (bayar, tebus, verifikasi, batal).
 * Klik ganda / retry jaringan dengan kunci yang sama mendapat respons pertama tanpa mencatat ulang.
 * Kunci dipesan dulu (PK), jadi dua permintaan bersamaan → yang kedua 409 "sedang diproses".
 * Respons gagal (4xx/5xx) tidak disimpan: kuncinya dilepas supaya bisa dicoba lagi.
 * Tanpa header → diproses biasa (klien lama / tes).
 */
export function idempoten(req, res, next) {
  const kunci = req.get('Idempotency-Key');
  if (!kunci) return next();
  if (!/^[\w-]{8,64}$/.test(kunci)) {
    return next(
      AppError.badRequest('Data yang dikirim belum sesuai.', [
        {
          field: 'Idempotency-Key',
          message: 'Idempotency-Key 8–64 karakter huruf, angka, - atau _.',
        },
      ]),
    );
  }
  const rute = `${req.method} ${req.baseUrl}${req.path}`.slice(0, 120);

  const lanjut = () => {
    const kirim = res.json.bind(res);
    res.json = (body) => {
      const simpan =
        res.statusCode < 300
          ? prisma.kunciIdempoten.update({
              where: { kunci },
              data: { status_http: res.statusCode, respons: JSON.stringify(body) },
            })
          : prisma.kunciIdempoten.delete({ where: { kunci } });
      // Respons tetap dikirim walau penyimpanan kunci gagal; paling buruk retry diproses ulang
      // dan ditolak aturan bisnis (409 data berubah).
      simpan.catch(() => {});
      return kirim(body);
    };
    next();
  };

  prisma.kunciIdempoten
    .create({ data: { kunci, pengguna_id: req.user.id, rute } })
    .then(lanjut, async (err) => {
      if (err.code !== 'P2002') return next(err);
      const ada = await prisma.kunciIdempoten.findUnique({ where: { kunci } });
      if (!ada || ada.pengguna_id !== req.user.id || ada.rute !== rute) {
        return next(AppError.conflict('Idempotency-Key sudah dipakai untuk permintaan lain.'));
      }
      if (ada.status_http == null) {
        return next(AppError.conflict('Permintaan yang sama sedang diproses. Tunggu sebentar.'));
      }
      res.set('Idempotent-Replay', 'true');
      return res.status(ada.status_http).json(JSON.parse(ada.respons));
    })
    .catch(next);
}
