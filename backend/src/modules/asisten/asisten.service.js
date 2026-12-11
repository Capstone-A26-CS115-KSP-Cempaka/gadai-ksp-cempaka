import { prisma } from '../../lib/prisma.js';
import { callAiService } from '../../lib/aiClient.js';
import { AppError } from '../../utils/AppError.js';
import { samarkanNomorIdentitas } from '../../utils/samarkan.js';
import { bukaSesi, pesanAnggota, sesiAnggota } from '../eskalasi/eskalasi.service.js';
import { tandaiKedaluwarsa } from '../pengajuan/pengajuan.kedaluwarsa.js';
import { daftarGadaiSaya } from '../transaksi/transaksi.anggota.js';

/**
 * Asisten anggota: meneruskan pertanyaan ke ai-service, menyimpan percakapan, dan meneruskan
 * keluhan ke pengurus atas persetujuan anggota (FR-26, FR-27, FR-29).
 * Modul: asisten · Penanggung jawab: Hafizh (layanan AI: Danillah)
 *
 * Front-end tidak pernah memanggil ai-service langsung (NFR-14). NIK yang terketik disamarkan
 * sebelum dikirim ke ai-service maupun disimpan.
 */

/** Intent yang diterima tabel PercakapanAsisten (CHECK di basis data). */
const INTENT = [
  'ketentuan_gadai',
  'jenis_barang',
  'cara_tebus',
  'status_transaksi',
  'keluhan',
  'di_luar_konteks',
];

/** Ditambahkan ke pertanyaan yang disimpan bila anggota melampirkan foto (fotonya tidak disimpan). */
export const TANDA_FOTO = '[foto terlampir]';

export const JAWABAN_SIBUK =
  'Asisten sedang sibuk. Coba lagi sebentar, atau tanyakan langsung ke pengurus di kantor.';

const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

/** Intent dari ai-service yang di luar daftar dipetakan ke daftar resmi. */
export function intentResmi(intent) {
  if (INTENT.includes(intent)) return intent;
  return String(intent).startsWith('keluhan') ? 'keluhan' : 'di_luar_konteks';
}

/**
 * Ringkasan data milik anggota sendiri untuk pertanyaan status (FR-27). Tanpa nama, NIK, atau
 * alamat; hanya gadai aktif dan pengajuan yang masih berjalan.
 * @param {number} penggunaId
 * @param {number} anggotaId
 * @returns {Promise<string>}
 */
export async function konteksTransaksi(penggunaId, anggotaId) {
  await tandaiKedaluwarsa({ anggota_id: anggotaId });
  const [{ transaksi }, pengajuan] = await Promise.all([
    daftarGadaiSaya(penggunaId),
    prisma.pengajuanGadai.findMany({
      where: { anggota_id: anggotaId, status: { in: ['diajukan', 'diterima'] } },
      orderBy: { diajukan_pada: 'desc' },
      select: { kode: true, nama_barang_snap: true, status: true, batas_kedatangan: true },
    }),
  ]);
  const aktif = transaksi.filter((t) => t.status === 'gadai_aktif');
  const baris = [`Data per ${new Date().toISOString().slice(0, 10)}.`];
  baris.push(aktif.length ? 'Gadai aktif:' : 'Tidak ada gadai aktif.');
  for (const t of aktif) {
    baris.push(
      `- ${t.kode}: ${t.nama_barang}, pinjaman ${rupiah(t.pinjaman)}, bunga ${rupiah(t.bunga_per_bulan)}/bulan,` +
        ` jatuh tempo ${t.jatuh_tempo}, bulan belum dibayar ${t.bulan_belum_dibayar},` +
        ` tagihan bunga ${rupiah(t.tagihan_bunga)}, biaya tebus hari ini ${rupiah(t.biaya_tebus)}` +
        (t.bukti_menunggu ? ', ada bukti transfer menunggu verifikasi' : ''),
    );
  }
  baris.push(
    pengajuan.length ? 'Pengajuan berjalan:' : 'Tidak ada pengajuan yang sedang diproses.',
  );
  for (const p of pengajuan) {
    baris.push(
      `- ${p.kode}: ${p.nama_barang_snap}, status ${p.status === 'diajukan' ? 'menunggu review' : 'diterima, menunggu kedatangan'}` +
        (p.batas_kedatangan
          ? `, datang paling lambat ${p.batas_kedatangan.toISOString().slice(0, 10)}`
          : ''),
    );
  }
  return baris.join('\n');
}

/**
 * Isi multipart untuk /chat/image ai-service: foto pertama `file`, berikutnya `file_2`, dst.
 * @param {string} userId
 * @param {string} pesan
 * @param {{ buffer: Buffer, mime: string }[]} foto
 */
function formFoto(userId, pesan, foto) {
  const fd = new FormData();
  fd.append('user_id', userId);
  fd.append('message', pesan);
  foto.forEach((f, i) => {
    const ext = f.mime === 'image/png' ? 'png' : 'jpg';
    fd.append(
      i ? `file_${i + 1}` : 'file',
      new Blob([f.buffer], { type: f.mime }),
      `foto-${i + 1}.${ext}`,
    );
  });
  return fd;
}

/**
 * Satu pertanyaan anggota. Bila ai-service mati, lambat (> batas waktu), atau balasannya rusak,
 * pertanyaan tetap dicatat berstatus fallback (FR-30) lalu dibalas 503 berisi jawaban sibuk.
 * @param {number} penggunaId
 * @param {{ sesi_id: string, pesan: string }} body
 * @param {{ buffer: Buffer, mime: string }[]} [foto] lampiran (maks 2) yang sudah dicek JPG/PNG.
 *   Hanya diteruskan ke ai-service; yang disimpan cuma tanda bahwa ada foto.
 * @returns {Promise<{ percakapan_id: number, jawaban: string, intent: string,
 *   sumber: string[], fallback: false }>}
 * @throws {AppError} 503 LAYANAN_AI_GAGAL bila ai-service tidak memberi jawaban
 */
export async function tanyaAsisten(penggunaId, { sesi_id, pesan }, foto = []) {
  const anggota = await prisma.anggota.findUnique({
    where: { pengguna_id: penggunaId },
    select: { id: true },
  });
  if (!anggota) throw AppError.forbidden();

  const pertanyaan = samarkanNomorIdentitas(pesan);
  // Konteks gagal dibaca (mis. galat DB) tidak boleh menggagalkan obrolan; asisten tetap menjawab tanpa data gadai.
  const konteks = await konteksTransaksi(penggunaId, anggota.id).catch((err) => {
    console.error('Konteks transaksi asisten gagal dibaca:', err.message);
    return null;
  });
  // Riwayat di ai-service disimpan per user_id: satu sesi obrolan satu anggota, tidak pernah dibagi.
  const userId = `ag${anggota.id}-${sesi_id}`;
  const mulai = Date.now();
  const ai = foto.length
    ? await callAiService('/api/v1/assistant/chat/image', formFoto(userId, pertanyaan, foto))
    : await callAiService('/api/v1/assistant/chat', {
        message: pertanyaan,
        user_id: userId,
        transaction_context: konteks,
      });
  const latensi = Date.now() - mulai;

  const disimpan = foto.length ? `${pertanyaan}\n${TANDA_FOTO}` : pertanyaan;
  if (typeof ai?.reply !== 'string' || !ai.reply.trim()) {
    // Gagal mencatat tidak boleh menutupi 503; anggota tetap mendapat jawaban sibuk.
    try {
      await prisma.percakapanAsisten.create({
        data: {
          sesi_id,
          anggota_id: anggota.id,
          pertanyaan: disimpan,
          jawaban: JAWABAN_SIBUK,
          // shortcut: intent tidak diketahui karena ai-service tidak menjawab; kolom wajib diisi, jadi
          // di_luar_konteks. Baris ini dibedakan lewat status fallback.
          intent: 'di_luar_konteks',
          keyakinan: 0,
          sumber: '',
          status: 'fallback',
          latensi_ms: latensi,
        },
      });
    } catch (err) {
      console.error('Percakapan fallback gagal dicatat:', err.message);
    }
    throw AppError.aiGagal(JAWABAN_SIBUK);
  }

  const intent = intentResmi(ai.intent);
  const jawaban = samarkanNomorIdentitas(ai.reply.trim());
  const simpan = await prisma.percakapanAsisten.create({
    data: {
      sesi_id,
      anggota_id: anggota.id,
      pertanyaan: disimpan,
      jawaban,
      intent,
      // shortcut: ai-service belum mengirim tingkat keyakinan, jadi 0; isi bila kontraknya menambah.
      keyakinan: 0,
      sumber: String(ai.source ?? ''),
      status: 'ok',
      latensi_ms: latensi,
    },
    select: { id: true },
  });
  // `source` dari ai-service adalah nama jalur internal (mis. rag_gemini), bukan sumber untuk anggota.
  return { percakapan_id: simpan.id, jawaban, intent, sumber: [], fallback: false };
}

/** Anggota milik akun yang masuk. @throws {AppError} 403 bila akun bukan anggota */
async function anggotaSaya(penggunaId) {
  const anggota = await prisma.anggota.findUnique({
    where: { pengguna_id: penggunaId },
    select: { id: true, pengguna_id: true },
  });
  if (!anggota) throw AppError.forbidden();
  return anggota;
}

/**
 * Anggota menekan "Chat dengan Pengurus" (keputusan review #47: hanya atas persetujuan anggota).
 * Dari jawaban asisten: pertanyaannya menjadi pesan pertama. Tanpa jawaban (asisten sibuk atau tombol
 * umum): anggota menulis pesannya sendiri. Sesi yang masih terbuka mendapat pesan tambahan.
 * @param {number} penggunaId
 * @param {{ percakapan_id?: number, pesan?: string }} body
 * @throws {AppError} 404 percakapan bukan miliknya, 409 di luar jam kerja
 */
export async function teruskanKePengurus(penggunaId, { percakapan_id, pesan }) {
  const anggota = await anggotaSaya(penggunaId);
  let percakapan = null;
  if (percakapan_id) {
    percakapan = await prisma.percakapanAsisten.findFirst({
      where: { id: percakapan_id, anggota_id: anggota.id },
      select: { id: true, pertanyaan: true },
    });
    if (!percakapan) throw AppError.notFound('Percakapan tidak ditemukan.');
  }
  return bukaSesi(anggota, {
    percakapanId: percakapan?.id ?? null,
    isi: pesan ?? percakapan.pertanyaan,
  });
}

/** Sesi Pesan Anggota terakhir milik anggota (dipantau halaman asisten). */
export async function sesiPengurusSaya(penggunaId) {
  return sesiAnggota((await anggotaSaya(penggunaId)).id);
}

/** Pesan lanjutan anggota ke pengurus pada sesi terbuka. @throws {AppError} 409 sesi tertutup */
export async function kirimPesanPengurus(penggunaId, isi) {
  return pesanAnggota(await anggotaSaya(penggunaId), isi);
}
