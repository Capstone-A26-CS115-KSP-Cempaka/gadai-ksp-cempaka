import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { jatuhTempo } from '../../utils/hitung.js';
import { kodeParams } from './transaksi.validation.js';
import { detailTransaksi } from './transaksi.service.js';

/**
 * Surat gadai, kuitansi bayar, dan kuitansi tebus berupa HTML siap cetak (FR-17).
 * Modul: transaksi · Penanggung jawab: Hafizh
 *
 * Angka diambil dari detailTransaksi, jadi sama dengan halaman Pembayaran.
 * Dibalas lewat sesi masuk (tanpa URL publik) dan tidak disimpan di cache.
 */

export const dokumenParams = kodeParams.keys({
  jenis: Joi.string()
    .valid('surat-gadai', 'kuitansi-bayar', 'kuitansi-tebus')
    .required()
    .messages({ '*': 'Jenis dokumen tidak dikenal.' }),
});

// Satu gadai bisa punya banyak pembayaran, jadi kuitansi bayar dipilih lewat nomornya.
export const dokumenQuery = Joi.object({
  kuitansi: Joi.string()
    .pattern(/^KW-\d{6}-\d{3,}$/)
    .messages({ '*': 'Nomor kuitansi tidak valid.' }),
});

const rupiah = (n) => `Rp ${n.toLocaleString('id-ID')}`;
const tanggal = (t) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(
    new Date(t),
  );
const tanggalJam = (t) =>
  `${tanggal(t)}, ${new Intl.DateTimeFormat('id-ID', { timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(t))} WIB`;
const metode = (m) => (m === 'tunai' ? 'Tunai' : 'Transfer');
const bulan = (p) =>
  p.bulan_dari === p.bulan_sampai ? `${p.bulan_dari}` : `${p.bulan_dari}–${p.bulan_sampai}`;

/** Deskripsi barang ditulis anggota: semua nilai diubah jadi teks biasa sebelum masuk HTML. */
const aman = (nilai) =>
  String(nilai).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const STATUS = {
  gadai_aktif: 'GADAI AKTIF',
  ditebus: 'DITEBUS',
  dilelang: 'DILELANG',
  terjual: 'TERJUAL',
};

const pemilik = (t) => `${t.anggota.nama}, ${t.anggota.kode_anggota ?? '-'}`;
const verifikasi = (t) => ['Kode verifikasi', t.kode_verifikasi ?? '-', true];

function suratGadai(t, { jumlah, satuan }) {
  const tempo = jatuhTempo(new Date(`${t.tanggal_gadai}T00:00:00Z`));
  return {
    judul: 'Surat Gadai',
    nomor: t.kode,
    cap: STATUS[t.status],
    atas: [
      ['Nomor gadai', t.kode, true],
      verifikasi(t),
      ['Tanggal gadai', tanggal(t.tanggal_gadai)],
      ['Anggota', pemilik(t)],
      ['Barang', `${t.nama_barang} (${t.jenis_barang})`],
      ['Jumlah', `${jumlah.toLocaleString('id-ID')} ${satuan}`],
      ['Keterangan', t.deskripsi],
    ],
    bawah: [
      ['Pinjaman', rupiah(t.pinjaman), true],
      [`Bunga per bulan (${t.bunga_persen.toLocaleString('id-ID')}%)`, rupiah(t.bunga_per_bulan)],
      ['Jatuh tempo pertama', tanggal(tempo)],
    ],
  };
}

function kuitansiBayar(t, nomor) {
  if (!nomor) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field: 'kuitansi', message: 'Pilih nomor kuitansi.' },
    ]);
  }
  const p = t.pembayaran.find((x) => x.kuitansi === nomor);
  if (!p) throw AppError.notFound('Kuitansi tidak ditemukan di gadai ini.');
  const batal = p.status === 'batal';
  return {
    judul: 'Kuitansi Pembayaran Bunga',
    nomor: p.kuitansi,
    cap: batal ? 'DIBATALKAN' : 'LUNAS',
    batal,
    atas: [
      ['No. kuitansi', p.kuitansi, true],
      ['Tanggal', tanggalJam(p.tanggal_bayar)],
      ['Nomor gadai', t.kode],
      verifikasi(t),
      ['Anggota', pemilik(t)],
      ['Barang', t.nama_barang],
    ],
    bawah: [
      [`Bunga bulan ${bulan(p)}`, rupiah(p.nominal)],
      ['Total dibayar', rupiah(p.nominal), true],
      ['Metode', metode(p.metode)],
      ['Petugas', p.dicatat_oleh],
      ...(batal ? [['Alasan batal', p.alasan_batal ?? '-']] : []),
    ],
  };
}

function kuitansiTebus(t) {
  if (!t.tebus) throw AppError.conflict('Gadai ini belum ditebus.');
  return {
    judul: 'Kuitansi Penebusan',
    // Nomor KW dari tabel Penebusan; tebus lama (sebelum tabel itu ada) belum punya, pakai GD.
    nomor: t.tebus.kuitansi ?? t.kode,
    cap: 'LUNAS',
    atas: [
      verifikasi(t),
      ['Tanggal', tanggalJam(t.tebus.tanggal_tebus)],
      ['Nomor gadai', t.kode],
      ['Anggota', pemilik(t)],
      ['Barang diserahkan', t.nama_barang],
    ],
    bawah: [
      ['Pokok', rupiah(t.tebus.pokok)],
      ['Bunga belum dibayar', rupiah(t.tebus.bunga)],
      ['Total dibayar', rupiah(t.tebus.biaya_tebus), true],
      ['Metode', metode(t.tebus.metode)],
    ],
  };
}

const GAYA = `
*{box-sizing:border-box}
body{margin:0;padding:24px 16px;background:#e9edeb;color:#101828;font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
article{max-width:480px;margin:0 auto;padding:24px;background:#fff;border-radius:8px}
header{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;padding-bottom:10px;border-bottom:2px solid #059638}
header b{display:block}
header span{color:#667085}
.cap{color:#059638;font-weight:700;text-align:right}
.batal{color:#dc2626}
dl{margin:12px 0 0}
dl+dl{padding-top:12px;border-top:1px solid #e4e7ec}
dl div{display:flex;gap:16px;justify-content:space-between;padding:4px 0}
dt{flex:0 0 auto;max-width:45%;color:#667085}
dd{margin:0;text-align:right;overflow-wrap:anywhere}
dd.tebal{font-weight:700}
@page{margin:16mm}
@media print{body{padding:0;background:#fff}article{max-width:none;padding:0}}
`;

const daftar = (baris) =>
  `<dl>${baris
    .map(
      ([label, nilai, tebal]) =>
        `<div><dt>${aman(label)}</dt><dd${tebal ? ' class="tebal"' : ''}>${aman(nilai)}</dd></div>`,
    )
    .join('')}</dl>`;

const halaman = ({ judul, nomor, cap, batal, atas, bawah }) => `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${aman(`${judul} ${nomor}`)}</title>
<style>${GAYA}</style>
</head>
<body>
<article>
<header><div><b>KSP CEMPAKA CHARTA SEJAHTERA</b><span>${aman(judul)}</span></div><div class="cap${batal ? ' batal' : ''}">${aman(cap)}</div></header>
${daftar(atas)}
${daftar(bawah)}
</article>
</body>
</html>`;

/**
 * Satu dokumen sebagai HTML.
 * @param {{ id: number, peran: string }} user isi token
 * @param {string} kode GD-YYMM-NNNN
 * @param {'surat-gadai'|'kuitansi-bayar'|'kuitansi-tebus'} jenis
 * @param {string} [kuitansi] nomor KW, wajib untuk kuitansi-bayar
 * @throws {AppError} 404 gadai/kuitansi tidak ada atau gadai anggota lain,
 *   400 kuitansi-bayar tanpa nomor, 409 kuitansi-tebus sebelum ditebus
 */
export async function buatDokumen(user, kode, jenis, kuitansi) {
  const g = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      jumlah: true,
      jenis_barang: { select: { satuan: true } },
      anggota: { select: { pengguna_id: true } },
    },
  });
  // Gadai anggota lain dijawab sama dengan yang tidak ada, supaya kode GD tidak bisa ditebak.
  if (!g || (user.peran === 'anggota' && g.anggota.pengguna_id !== user.id)) {
    throw AppError.notFound('Transaksi tidak ditemukan.');
  }
  const t = await detailTransaksi(kode);
  const isi = {
    'surat-gadai': () => suratGadai(t, { jumlah: Number(g.jumlah), satuan: g.jenis_barang.satuan }),
    'kuitansi-bayar': () => kuitansiBayar(t, kuitansi),
    'kuitansi-tebus': () => kuitansiTebus(t),
  }[jenis]();
  return halaman(isi);
}

/** GET /api/v1/transaksi/:kode/dokumen/:jenis (pengurus, anggota pemilik) */
export async function getDokumen(req, res, next) {
  try {
    const { kode, jenis } = req.validated.params;
    const html = await buatDokumen(req.user, kode, jenis, req.validated.query.kuitansi);
    res.set('Cache-Control', 'no-store').type('html').send(html);
  } catch (err) {
    next(err);
  }
}
