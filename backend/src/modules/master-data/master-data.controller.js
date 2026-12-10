import * as svc from './master-data.service.js';

/** Controller Master Data. Modul: master-data · Penanggung jawab: Daniel */
const jalankan =
  (fn, status = 200) =>
  async (req, res, next) => {
    try {
      res.status(status).json({ data: await fn(req) });
    } catch (err) {
      next(err);
    }
  };

const p = (req) => req.validated.params;

export const getRiwayat = jalankan((req) => svc.riwayat(req.validated.query));
// Pemilik hanya baca: sumber harga tidak ikut dikirim, termasuk di baris tahun model.
const tanpaSumber = ({ sumber_harga: _abaikan, ...b }) =>
  Array.isArray(b.nilai_acuan) ? { ...b, nilai_acuan: b.nilai_acuan.map(tanpaSumber) } : b;
export const getDaftar = jalankan(async (req) => {
  const baris = await svc.daftar(p(req).entitas, req.validated.query);
  return req.user.peran === 'pemilik' ? baris.map(tanpaSumber) : baris;
});
export const postBuat = jalankan((req) => svc.buat(p(req).entitas, req.body), 201);
export const putUbah = jalankan((req) =>
  svc.ubah(p(req).entitas, p(req).id, req.body, req.user.id),
);
export const deleteHapus = jalankan((req) => svc.hapus(p(req).entitas, p(req).id));
