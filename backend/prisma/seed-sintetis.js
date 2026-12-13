/**
 * Mengisi kekosongan data dari akhir data historis (31 Oktober 2026) sampai 10 Desember 2026 dengan
 * data SINTETIS, supaya aplikasi tidak terlihat beku: semua gadai menunggak, grafik bulan baru kosong.
 * Simulasi: prisma/sintetis/simulasi.js. Penanggung jawab: tim Data Science.
 *
 * Hasilnya 100% sama kapan pun dijalankan: tanggal acuan (TANGGAL_ACUAN) dan benih tetap, bukan
 * tanggal menjalankan. Tampilan tetap wajar sampai sekitar 25 Desember 2026; sesudah itu gadai
 * makin banyak terlihat menunggak karena tidak ada data baru.
 *
 * Jalankan dari folder backend SETELAH `npm run db:seed` dan `npm run db:seed:data-science`:
 *   npm run db:seed:sintetis                 isi sampai 10 Des 2026, tahan wajar 14 hari
 *   npm run db:seed:sintetis -- --uji        hanya simulasi + peta hasil, tanpa menulis
 *   npm run db:seed:sintetis -- --ulang      hapus data sintetis lama, lalu isi lagi
 *   pilihan lain: --hari=14 (lama tahan), --benih=20261211, --peta=berkas.json (simpan peta hasil);
 *   --hari dan --benih selain bawaan membuat hasil berbeda dari anggota tim lain.
 * Saat NODE_ENV=production, tambahkan --ya setelah memeriksa basis data tujuan.
 * Sesudahnya jalankan `npm run prediksi:harian` agar label risiko dihitung ulang.
 *
 * Label data sintetis (bisa dihitung dan dihapus kapan saja, lihat dashboard/data/kamus_data.md):
 * - pengajuan & gadai baru: sumber_data = 'sintetis', dibuat/ditinjau oleh akun data_sintetis;
 * - bayar bunga: dicatat_oleh = akun data_sintetis (akun ini tidak bisa dipakai masuk);
 * - tebus & lelang gadai historis: jejak audit oleh akun data_sintetis.
 * Tidak ada tanggal masa depan. Notebook dan model hanya membaca CSV di dashboard/data, jadi data
 * ini tidak ikut melatih model.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma.js';
import { awalanKode, kodeBerikutnya } from '../src/utils/kodeDokumen.js';
import { bungaBulanan, jatuhTempo } from '../src/utils/hitung.js';
import { infoDatabase, literal, sqlInsert } from './seed-data-science.js';
import {
  HARI,
  akhirHariWib,
  jt,
  kegiatanBulanan,
  polaHari,
  potret,
  rentangNormal,
  simulasikan,
  tanggalWib,
  terbayar,
  tglGadai,
} from './sintetis/simulasi.js';

export const AKUN_SINTETIS = 'data_sintetis';
const BARIS_PER_QUERY = 500;
const COBA_BENIH = 5;

/** Batas pemeriksaan hasil: gadai bermasalah (%) hari ini dan di akhir masa tahan. */
export const BATAS = { bermasalahAwal: [8, 18], bermasalahAkhir: 20, aktifMinimal: 0.9 };

const iso = (d) => d.toISOString().slice(0, 10);
const juta = (n) => (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 });

/** Pilihan baris perintah. @throws {Error} pilihan tidak dikenal atau salah */
export function bacaPilihan(argv) {
  const opsi = { uji: false, ulang: false, ya: false, hari: 14, benih: null, peta: null };
  for (const a of argv) {
    if (a === '--uji') opsi.uji = true;
    else if (a === '--ulang') opsi.ulang = true;
    else if (a === '--ya') opsi.ya = true;
    else if (a.startsWith('--hari=')) opsi.hari = Number(a.slice(7));
    else if (a.startsWith('--benih=')) opsi.benih = Number(a.slice(8));
    else if (a.startsWith('--peta=')) opsi.peta = a.slice(7);
    else throw new Error(`Pilihan tidak dikenal: ${a}`);
  }
  if (!Number.isInteger(opsi.hari) || opsi.hari < 0 || opsi.hari > 31)
    throw new Error('--hari harus bilangan bulat 0–31.');
  if (opsi.benih != null && !Number.isInteger(opsi.benih))
    throw new Error('--benih harus bilangan bulat.');
  return opsi;
}

/**
 * Tanggal acuan "hari ini" simulasi (WIB): data diisi sampai sehari sebelumnya. Sengaja tetap
 * supaya seluruh tim mendapat isi yang sama persis, kapan pun seeder dijalankan.
 */
export const TANGGAL_ACUAN = '2026-12-11';

/** Benih dari tanggal (YYYYMMDD); bawaan memakai TANGGAL_ACUAN. */
export const benihTanggal = (hariIni) => Number(iso(hariIni).replaceAll('-', ''));

/**
 * Hari acuan simulasi (tengah malam UTC). Menolak bila tanggal acuan belum tiba, karena isinya
 * akan bertanggal masa depan.
 * @param {Date} [sekarang]
 */
export function hariAcuan(sekarang = new Date()) {
  const acuan = new Date(`${TANGGAL_ACUAN}T00:00:00Z`);
  if (tanggalWib(sekarang) < acuan)
    throw new Error(
      `Tanggal acuan ${TANGGAL_ACUAN} belum tiba: data sampai sehari sebelumnya akan bertanggal masa depan.`,
    );
  return acuan;
}

/**
 * Memeriksa hasil simulasi terhadap batas wajar.
 * @returns {string[]} alasan gagal (kosong = lolos)
 */
export function periksaHasil(titik, normal) {
  const alasan = [];
  const awal = titik[0].hasil;
  const akhir = titik.at(-1).hasil;
  const [bawah, atas] = BATAS.bermasalahAwal;
  if (awal.persen_bermasalah < bawah || awal.persen_bermasalah > atas)
    alasan.push(`gadai bermasalah hari ini ${awal.persen_bermasalah}% (batas ${bawah}–${atas}%)`);
  if (akhir.persen_bermasalah > BATAS.bermasalahAkhir)
    alasan.push(
      `gadai bermasalah hari ke-${titik.at(-1).hari} ${akhir.persen_bermasalah}% (batas ${BATAS.bermasalahAkhir}%)`,
    );
  if (awal.aktif < BATAS.aktifMinimal * normal.aktif[0])
    alasan.push(
      `gadai aktif ${awal.aktif} (minimal ${Math.round(BATAS.aktifMinimal * normal.aktif[0])})`,
    );
  return alasan;
}

/**
 * Pemeriksaan isi sebelum menulis: setiap aturan basis data dan aplikasi dipenuhi.
 * @throws {Error} bila ada yang dilanggar (kesalahan simulasi, bukan data)
 */
export function periksaKejadian(kejadian, { potong, G, batasLelang }) {
  const salah = [];
  const urutan = new Map();
  for (const e of kejadian) {
    if (!(e.waktu > potong && e.waktu <= G))
      salah.push(`${e.jenis} di luar rentang: ${e.waktu.toISOString()}`);
    if (tanggalWib(e.waktu).getUTCDay() === 0)
      salah.push(`${e.jenis} hari Minggu: ${e.waktu.toISOString()}`);
    if (e.jenis === 'bayar') {
      const sebelum =
        urutan.get(e.t) ?? terbayar({ bayar: e.t.bayar.filter((b) => !b.sintetis) }, e.waktu);
      if (e.dari !== sebelum + 1 || e.sampai < e.dari)
        salah.push(`bulan bayar tidak berurutan (${e.t.kode ?? e.t.kunci})`);
      if (e.waktu < e.t.tanggal_gadai) salah.push(`bayar sebelum gadai (${e.t.kode ?? e.t.kunci})`);
      urutan.set(e.t, e.sampai);
    }
    if (e.jenis === 'tebus' && (e.waktu < e.t.tanggal_gadai || e.bunga < 0))
      salah.push(`tebus tidak sah (${e.t.kode ?? e.t.kunci})`);
    if (e.jenis === 'lelang') {
      const tempo = jt(e.t, terbayar(e.t, e.waktu) + 1);
      if (e.bulan_tertunggak < batasLelang || tanggalWib(e.waktu) <= tempo || !(e.hasil > 0))
        salah.push(`lelang tidak sah (${e.t.kode ?? e.t.kunci})`);
    }
  }
  if (salah.length)
    throw new Error(`Simulasi menghasilkan data tidak sah:\n  ${salah.slice(0, 10).join('\n  ')}`);
}

// ---------------------------------------------------------------------------
// Basis data
// ---------------------------------------------------------------------------
async function sisipkan(tx, tabel, data) {
  for (let i = 0; i < data.length; i += BARIS_PER_QUERY)
    await tx.$executeRawUnsafe(sqlInsert(tabel, data.slice(i, i + BARIS_PER_QUERY)));
  return data.length;
}

/** UPDATE banyak baris sekaligus: kolom dari VALUES (id pertama). */
async function perbaruiBanyak(tx, tabel, baris) {
  if (!baris.length) return 0;
  const kolom = Object.keys(baris[0]).filter((k) => k !== 'id');
  for (let i = 0; i < baris.length; i += BARIS_PER_QUERY) {
    const potong = baris.slice(i, i + BARIS_PER_QUERY);
    const nilai = potong.map(
      (b) => `(${[b.id, ...kolom.map((k) => b[k])].map(literal).join(', ')})`,
    );
    await tx.$executeRawUnsafe(
      `UPDATE t SET ${kolom.map((k) => `t.[${k}] = v.[${k}]`).join(', ')} FROM [dbo].[${tabel}] t ` +
        `JOIN (VALUES ${nilai.join(', ')}) v([id], ${kolom.map((k) => `[${k}]`).join(', ')}) ON t.[id] = v.[id];`,
    );
  }
  return baris.length;
}

async function bacaParameter() {
  const baris = await prisma.parameterGadai.findMany({ select: { kunci: true, nilai: true } });
  const p = Object.fromEntries(baris.map((r) => [r.kunci, Number(r.nilai)]));
  for (const k of ['bunga_persen', 'ambang_jatuh_tempo_hari', 'batas_lelang_bulan'])
    if (!Number.isFinite(p[k]))
      throw new Error(`Parameter ${k} belum ada. Jalankan dulu: npm run db:seed`);
  return {
    bunga_persen: p.bunga_persen,
    ambang: p.ambang_jatuh_tempo_hari,
    batasLelang: p.batas_lelang_bulan,
  };
}

/** Akun pencatat data sintetis; kata sandinya acak dan langsung dibuang, jadi tidak bisa dipakai masuk. */
async function akunSintetis(buat) {
  const ada = await prisma.pengguna.findUnique({ where: { username: AKUN_SINTETIS } });
  if (ada || !buat) return ada;
  const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  return prisma.pengguna.create({
    data: { username: AKUN_SINTETIS, password_hash: hash, peran: 'pengurus' },
  });
}

/** Semua gadai + pembayaran valid + pengajuan (pembayaran diambil terpisah: batas 2.100 parameter). */
async function muatData(idSintetis) {
  const [transaksi, bayar, pengajuan, anggota] = await Promise.all([
    prisma.transaksiGadai.findMany({ orderBy: { id: 'asc' } }),
    // Urutan tetap: pola keterlambatan dipilih menurut urutan daftar, jadi tanpa orderBy hasil
    // simulasi bisa berbeda antar komputer.
    prisma.pembayaranBunga.findMany({
      where: { status: 'valid' },
      orderBy: { id: 'asc' },
      select: {
        transaksi_id: true,
        tanggal_bayar: true,
        bulan_dari: true,
        bulan_sampai: true,
        metode: true,
        dicatat_oleh: true,
      },
    }),
    prisma.pengajuanGadai.findMany({ orderBy: { id: 'asc' } }),
    prisma.anggota.findMany({ where: { status_akun: 'aktif' }, select: { id: true } }),
  ]);
  const perId = new Map(
    transaksi.map((t) => [
      t.id,
      {
        id: t.id,
        kode: t.kode,
        anggota_id: t.anggota_id,
        pengajuan_id: t.pengajuan_id,
        tanggal_gadai: t.tanggal_gadai,
        pinjaman: Number(t.pinjaman_disetujui),
        bunga_persen: Number(t.bunga_persen),
        tebus: t.tanggal_tebus,
        lelang: t.tanggal_lelang,
        metode_tebus: t.metode_tebus,
        hasil_lelang: t.hasil_lelang == null ? null : Number(t.hasil_lelang),
        sumber_data: t.sumber_data,
        baris: t,
        bayar: [],
      },
    ]),
  );
  for (const b of bayar) {
    if (idSintetis != null && b.dicatat_oleh === idSintetis) continue;
    perId.get(b.transaksi_id)?.bayar.push(b);
  }
  return {
    transaksi: [...perId.values()].filter((t) => t.sumber_data !== 'sintetis'),
    pengajuan: pengajuan.filter((p) => p.sumber_data !== 'sintetis'),
    anggotaAktif: new Set(anggota.map((a) => a.id)),
  };
}

/** Akhir hari terakhir data historis (tanggal pengajuan historis terakhir, WIB). */
async function akhirHistoris() {
  const { _max } = await prisma.pengajuanGadai.aggregate({
    where: { sumber_data: 'historis' },
    _max: { diajukan_pada: true },
  });
  if (!_max.diajukan_pada)
    throw new Error('Data historis belum ada. Jalankan dulu: npm run db:seed:data-science');
  return akhirHariWib(tanggalWib(_max.diajukan_pada));
}

/** Data sintetis yang sudah ada. */
async function hitungSintetis(idSintetis) {
  if (idSintetis == null) return { pengajuan: 0, transaksi: 0, pembayaran: 0, audit: 0 };
  const [pengajuan, transaksi, pembayaran, audit] = await Promise.all([
    prisma.pengajuanGadai.count({ where: { sumber_data: 'sintetis' } }),
    prisma.transaksiGadai.count({ where: { sumber_data: 'sintetis' } }),
    prisma.pembayaranBunga.count({ where: { dicatat_oleh: idSintetis } }),
    prisma.jejakAudit.count({ where: { pelaku_id: idSintetis } }),
  ]);
  return { pengajuan, transaksi, pembayaran, audit };
}

/**
 * Data lain setelah akhir data historis yang BUKAN dari seeder ini (mis. sisa simulasi lama atau
 * catatan lewat aplikasi). Seeder tidak menimpa data seperti ini.
 */
async function dataLainSetelah(potong, idSintetis) {
  const bukanSintetis = idSintetis == null ? {} : { NOT: { dicatat_oleh: idSintetis } };
  const disentuh =
    idSintetis == null
      ? []
      : (
          await prisma.jejakAudit.findMany({
            where: { pelaku_id: idSintetis, entitas: 'TransaksiGadai' },
            select: { entitas_id: true },
          })
        ).map((a) => a.entitas_id);
  const [bayar, selesai, gadai, tebus, bukti, pengajuan] = await Promise.all([
    prisma.pembayaranBunga.count({ where: { tanggal_bayar: { gt: potong }, ...bukanSintetis } }),
    prisma.transaksiGadai.count({
      where: {
        sumber_data: { not: 'sintetis' },
        id: { notIn: disentuh },
        OR: [{ tanggal_tebus: { gt: potong } }, { tanggal_lelang: { gt: potong } }],
      },
    }),
    prisma.transaksiGadai.count({
      where: { sumber_data: { not: 'sintetis' }, tanggal_gadai: { gt: potong } },
    }),
    prisma.penebusan.count(),
    prisma.buktiPembayaran.count(),
    prisma.pengajuanGadai.count({ where: { sumber_data: 'asli' } }),
  ]);
  return Object.entries({
    'pembayaran bunga': bayar,
    'tebus/lelang': selesai,
    'gadai baru': gadai,
    'penebusan lewat aplikasi': tebus,
    'bukti transfer': bukti,
    'pengajuan lewat aplikasi': pengajuan,
  }).filter(([, n]) => n > 0);
}

/** Menghapus semua data sintetis dan mengembalikan gadai historis ke keadaan sebelumnya. */
async function hapusSintetis(tx, idSintetis) {
  const idBaru = (
    await tx.transaksiGadai.findMany({ where: { sumber_data: 'sintetis' }, select: { id: true } })
  ).map((t) => t.id);
  const audit = await tx.jejakAudit.findMany({
    where: { pelaku_id: idSintetis, entitas: 'TransaksiGadai' },
    select: { entitas_id: true },
  });
  const dibayar = await tx.pembayaranBunga.findMany({
    where: { dicatat_oleh: idSintetis },
    distinct: ['transaksi_id'],
    select: { transaksi_id: true },
  });
  const baru = new Set(idBaru);
  const disentuh = [
    ...new Set([...audit.map((a) => a.entitas_id), ...dibayar.map((b) => b.transaksi_id)]),
  ].filter((id) => !baru.has(id));
  // Semua prediksi dihitung dari keadaan yang memuat data sintetis lama, jadi dihapus semua
  // (dibuat ulang oleh npm run prediksi:harian). Bila hanya sebagian, prediksi lama bisa tetap
  // tampil di Pemantauan karena periodenya lebih baru dari prediksi berikutnya.
  await tx.$executeRawUnsafe('DELETE FROM [dbo].[PrediksiTunggakan];');
  for (let i = 0; i < idBaru.length; i += 1000) {
    const ids = idBaru.slice(i, i + 1000).join(',');
    for (const tabel of ['BuktiPembayaran', 'Penebusan'])
      await tx.$executeRawUnsafe(`DELETE FROM [dbo].[${tabel}] WHERE [transaksi_id] IN (${ids});`);
  }
  await tx.$executeRawUnsafe(
    `DELETE FROM [dbo].[PembayaranBunga] WHERE [dicatat_oleh] = ${idSintetis};`,
  );
  if (audit.length)
    await tx.$executeRawUnsafe(
      `UPDATE [dbo].[TransaksiGadai] SET [status] = 'gadai_aktif', [tanggal_tebus] = NULL, [metode_tebus] = NULL, [pokok_tebus] = NULL, [bunga_tebus] = NULL, [tanggal_masuk_lelang] = NULL, [tanggal_lelang] = NULL, [hasil_lelang] = NULL WHERE [id] IN (${[...new Set(audit.map((a) => a.entitas_id))].join(',')});`,
    );
  // Jatuh tempo gadai historis yang pernah dibayar sintetis dihitung ulang dari pembayaran tersisa.
  for (let i = 0; i < disentuh.length; i += 1000) {
    const ids = disentuh.slice(i, i + 1000);
    const [baris, maks] = await Promise.all([
      tx.transaksiGadai.findMany({
        where: { id: { in: ids } },
        select: { id: true, tanggal_gadai: true },
      }),
      tx.pembayaranBunga.groupBy({
        by: ['transaksi_id'],
        where: { transaksi_id: { in: ids }, status: 'valid' },
        _max: { bulan_sampai: true },
      }),
    ]);
    const paid = new Map(maks.map((m) => [m.transaksi_id, m._max.bulan_sampai ?? 0]));
    await perbaruiBanyak(
      tx,
      'TransaksiGadai',
      baris.map((t) => ({
        id: t.id,
        jatuh_tempo: jatuhTempo(tanggalWib(t.tanggal_gadai), paid.get(t.id) ?? 0),
      })),
    );
  }
  await tx.$executeRawUnsafe(
    `DELETE FROM [dbo].[TransaksiGadai] WHERE [sumber_data] = 'sintetis';`,
  );
  await tx.$executeRawUnsafe(
    `DELETE FROM [dbo].[PengajuanGadai] WHERE [sumber_data] = 'sintetis';`,
  );
  await tx.$executeRawUnsafe(`DELETE FROM [dbo].[JejakAudit] WHERE [pelaku_id] = ${idSintetis};`);
}

/** Kode berurutan per awalan, melanjutkan kode terbesar yang sudah ada. */
async function pembuatKode(tx, tabel, kolom) {
  const terakhir = new Map();
  return async (awalan) => {
    if (!terakhir.has(awalan)) {
      const r = await tx.$queryRawUnsafe(
        `SELECT MAX([${kolom}]) AS k FROM (${tabel.map((t) => `SELECT [${kolom}] FROM [dbo].[${t}] WHERE [${kolom}] LIKE '${awalan}%'`).join(' UNION ALL ')}) x`,
      );
      terakhir.set(awalan, r[0]?.k ?? null);
    }
    const kode = awalan.startsWith('KW-')
      ? `${awalan}${String(terakhir.get(awalan) ? Number(terakhir.get(awalan).slice(awalan.length)) + 1 : 1).padStart(3, '0')}`
      : kodeBerikutnya(awalan, terakhir.get(awalan));
    terakhir.set(awalan, kode);
    return kode;
  };
}
const awalanKuitansi = (w) => `KW-${iso(tanggalWib(w)).slice(2).replaceAll('-', '')}-`;

/** Menulis hasil simulasi dalam satu transaksi basis data. */
async function tulis(tx, hasil, { idSintetis, pengajuanPerId, parameter }) {
  const { kejadian } = hasil;
  const kodePg = await pembuatKode(tx, ['PengajuanGadai'], 'kode');
  const kodeGd = await pembuatKode(tx, ['TransaksiGadai'], 'kode');
  const kodeKw = await pembuatKode(tx, ['PembayaranBunga', 'Penebusan'], 'kode_kuitansi');
  const salinPengajuan = (p, isi) => ({
    kode: isi.kode,
    anggota_id: isi.anggota_id,
    jenis_barang_id: p.jenis_barang_id,
    merek_id: p.merek_id,
    nilai_acuan_model_id: p.nilai_acuan_model_id,
    tahun_barang: p.tahun_barang,
    jumlah: p.jumlah.toString(),
    deskripsi: p.deskripsi,
    nama_barang_snap: p.nama_barang_snap,
    nilai_acuan_snap: p.nilai_acuan_snap,
    persen_snap: p.persen_snap.toString(),
    sumber_acuan: p.sumber_acuan,
    estimasi_taksiran: p.estimasi_taksiran,
    pinjaman_maks: p.pinjaman_maks,
    pinjaman_min: p.pinjaman_min,
    pinjaman_diminta: p.pinjaman_diminta,
    estimasi_bunga: p.estimasi_bunga,
    setuju_ketentuan: true,
    status: isi.status,
    diajukan_pada: isi.diajukan_pada,
    ditinjau_oleh: idSintetis,
    ditinjau_pada: isi.ditinjau_pada,
    sumber_data: 'sintetis',
  });

  // 1. pengajuan (gadai baru = selesai; lainnya ditolak/dibatalkan), urut waktu diajukan
  const pengajuanBaru = [];
  const urutPengajuan = kejadian
    .filter((e) => ['gadai', 'ditolak', 'dibatalkan'].includes(e.jenis))
    .map((e) => ({ e, diajukan: e.jenis === 'gadai' ? e.t.diajukan_pada : e.diajukan_pada }))
    .sort((a, b) => a.diajukan - b.diajukan);
  for (const { e, diajukan } of urutPengajuan) {
    const kode = await kodePg(awalanKode('PG', diajukan));
    if (e.jenis === 'gadai') {
      e.t.kode_pengajuan = kode;
      pengajuanBaru.push(
        salinPengajuan(pengajuanPerId.get(e.t.contoh.pengajuan_id), {
          kode,
          anggota_id: e.t.anggota_id,
          status: 'selesai',
          diajukan_pada: e.t.diajukan_pada,
          ditinjau_pada: e.t.ditinjau_pada,
        }),
      );
    } else {
      pengajuanBaru.push(
        salinPengajuan(e.contoh, {
          kode,
          anggota_id: e.anggota_id,
          status: e.jenis,
          diajukan_pada: e.diajukan_pada,
          ditinjau_pada: e.ditinjau_pada,
        }),
      );
    }
  }
  await sisipkan(tx, 'PengajuanGadai', pengajuanBaru);
  const idPengajuan = new Map(
    (
      await tx.pengajuanGadai.findMany({
        where: { sumber_data: 'sintetis' },
        select: { id: true, kode: true },
      })
    ).map((p) => [p.kode, p.id]),
  );

  // 2. gadai baru dengan keadaan akhirnya
  const gadaiBaru = kejadian.filter((e) => e.jenis === 'gadai').map((e) => e.t);
  const tebusPer = new Map(kejadian.filter((e) => e.jenis === 'tebus').map((e) => [e.t, e]));
  const lelangPer = new Map(kejadian.filter((e) => e.jenis === 'lelang').map((e) => [e.t, e]));
  const barisGadai = [];
  for (const t of gadaiBaru) {
    t.kode = await kodeGd(awalanKode('GD', t.tanggal_gadai));
    const c = t.contoh.baris;
    const tebus = tebusPer.get(t);
    const lelang = lelangPer.get(t);
    barisGadai.push({
      kode: t.kode,
      pengajuan_id: idPengajuan.get(t.kode_pengajuan),
      anggota_id: t.anggota_id,
      jenis_barang_id: c.jenis_barang_id,
      merek_id: c.merek_id,
      jumlah: c.jumlah.toString(),
      deskripsi: c.deskripsi,
      nama_barang_snap: c.nama_barang_snap,
      nilai_acuan_snap: c.nilai_acuan_snap,
      persen_snap: c.persen_snap.toString(),
      sumber_acuan: c.sumber_acuan,
      estimasi_taksiran: c.estimasi_taksiran,
      pinjaman_maks_acuan: c.pinjaman_maks_acuan,
      pinjaman_diminta: c.pinjaman_diminta,
      pinjaman_disetujui: c.pinjaman_disetujui,
      bunga_persen: String(parameter.bunga_persen),
      bunga_per_bulan: bungaBulanan(t.pinjaman, parameter.bunga_persen),
      tanggal_gadai: t.tanggal_gadai,
      jatuh_tempo: jatuhTempo(tglGadai(t), terbayar(t, hasil.G)),
      lokasi_barang: c.lokasi_barang,
      status: tebus ? 'ditebus' : lelang ? 'terjual' : 'gadai_aktif',
      tanggal_tebus: tebus?.waktu ?? null,
      metode_tebus: tebus?.metode ?? null,
      pokok_tebus: tebus ? tebus.pokok : null,
      bunga_tebus: tebus ? tebus.bunga : null,
      tanggal_lelang: lelang?.waktu ?? null,
      hasil_lelang: lelang ? lelang.hasil : null,
      dibuat_oleh: idSintetis,
      sumber_data: 'sintetis',
    });
  }
  await sisipkan(tx, 'TransaksiGadai', barisGadai);
  const idGadai = new Map(
    (
      await tx.transaksiGadai.findMany({
        where: { sumber_data: 'sintetis' },
        select: { id: true, kode: true },
      })
    ).map((t) => [t.kode, t.id]),
  );
  for (const t of gadaiBaru) t.id = idGadai.get(t.kode);

  // 3. pembayaran bunga (gadai historis & baru)
  const barisBayar = [];
  for (const e of kejadian.filter((x) => x.jenis === 'bayar')) {
    barisBayar.push({
      transaksi_id: e.t.id,
      kode_kuitansi: await kodeKw(awalanKuitansi(e.waktu)),
      tanggal_bayar: e.waktu,
      bulan_dari: e.dari,
      bulan_sampai: e.sampai,
      nominal: e.nominal,
      metode: e.metode,
      status: 'valid',
      dicatat_oleh: idSintetis,
      dicatat_pada: e.waktu,
    });
  }
  await sisipkan(tx, 'PembayaranBunga', barisBayar);

  // 4. gadai historis: jatuh tempo baru, tebus, lelang (+ jejak audit sebagai label)
  const historis = new Set(kejadian.filter((e) => e.t && !e.t.baru).map((e) => e.t));
  const ubah = [];
  const audit = [];
  for (const t of historis) {
    const tebus = tebusPer.get(t);
    const lelang = lelangPer.get(t);
    ubah.push({
      id: t.id,
      jatuh_tempo: jatuhTempo(tglGadai(t), terbayar(t, hasil.G)),
      status: tebus ? 'ditebus' : lelang ? 'terjual' : 'gadai_aktif',
      tanggal_tebus: tebus?.waktu ?? null,
      metode_tebus: tebus?.metode ?? null,
      pokok_tebus: tebus ? tebus.pokok : null,
      bunga_tebus: tebus ? tebus.bunga : null,
      tanggal_lelang: lelang?.waktu ?? null,
      hasil_lelang: lelang ? lelang.hasil : null,
    });
    for (const [aksi, e] of [
      ['tebus', tebus],
      ['lelang', lelang],
    ]) {
      if (!e) continue;
      const nilai =
        aksi === 'tebus'
          ? {
              status: 'ditebus',
              tanggal_tebus: e.waktu.toISOString(),
              pokok: e.pokok,
              bunga: e.bunga,
              metode: e.metode,
            }
          : {
              status: 'terjual',
              tanggal_lelang: e.waktu.toISOString(),
              hasil_lelang: e.hasil,
              bulan_tertunggak: e.bulan_tertunggak,
            };
      audit.push({
        entitas: 'TransaksiGadai',
        entitas_id: t.id,
        aksi,
        nilai_lama: JSON.stringify({ status: 'gadai_aktif' }),
        nilai_baru: JSON.stringify({ ...nilai, sumber_data: 'sintetis' }),
        pelaku_id: idSintetis,
        ip: '',
        waktu: e.waktu,
      });
    }
  }
  await perbaruiBanyak(tx, 'TransaksiGadai', ubah);
  await sisipkan(tx, 'JejakAudit', audit);
  return {
    pengajuan: pengajuanBaru.length,
    gadai_baru: barisGadai.length,
    pembayaran: barisBayar.length,
    gadai_historis_diubah: ubah.length,
    jejak_audit: audit.length,
  };
}

// ---------------------------------------------------------------------------
// Peta hasil
// ---------------------------------------------------------------------------
const TITIK_HARI = [0, 3, 7, 10, 14];

/** Peta hasil: kegiatan per bulan dan sebaran penanda per hari, dibanding rentang normal. */
export function susunPeta(
  hasil,
  { normal, normalBulanan, parameter, hariIni, horizon, benih, potong },
) {
  const titik = [...new Set([...TITIK_HARI.filter((h) => h <= horizon), horizon])].map((h) => ({
    hari: h,
    tanggal: iso(new Date(hariIni.getTime() + h * HARI)),
    hasil: potret(
      hasil.transaksi,
      new Date(hariIni.getTime() - 7 * 3_600_000 + h * HARI + 1000),
      parameter,
    ),
  }));
  const jumlah = hasil.kejadian.reduce((m, e) => ((m[e.jenis] = (m[e.jenis] ?? 0) + 1), m), {});
  const bayar = hasil.kejadian.filter((e) => e.jenis === 'bayar');
  return {
    benih,
    data_historis_sampai: iso(tanggalWib(potong)),
    diisi_sampai: iso(tanggalWib(hasil.G)),
    tahan_hari: horizon,
    jumlah_kejadian: jumlah,
    bayar_di_muka: bayar.filter((e) => e.di_muka).length,
    anggota_gadai_baru: new Set(
      hasil.kejadian.filter((e) => e.jenis === 'gadai').map((e) => e.t.anggota_id),
    ).size,
    kegiatan_bulanan: kegiatanBulanan(hasil.transaksi, new Date(potong.getTime() - 92 * HARI)),
    normal_bulanan: normalBulanan,
    // Rata-rata transaksi per hari buka (Minggu..Sabtu): 6 bulan historis vs masa sintetis.
    pola_hari: {
      historis: polaHari(hasil.transaksi, new Date(potong.getTime() - 182 * HARI), potong),
      sintetis: polaHari(hasil.transaksi, potong, hasil.G),
    },
    titik,
    normal,
  };
}

function cetakPeta(peta) {
  const n = peta.normal;
  const r = (k) => `${n[k][0]}–${n[k][1]}`;
  console.log(
    `\nPeta hasil (data historis sampai ${peta.data_historis_sampai}, diisi sampai ${peta.diisi_sampai}, benih ${peta.benih})`,
  );
  console.log('\n  Kegiatan per bulan            gadai   bayar  bunga (jt)  tebus  lelang');
  const nb = peta.normal_bulanan;
  console.log(
    `    normal Jan–Okt (min–maks) ${`${nb.gadai[0]}–${nb.gadai[1]}`.padStart(7)} ${`${nb.bayar[0]}–${nb.bayar[1]}`.padStart(7)} ${`${juta(nb.bunga[0])}–${juta(nb.bunga[1])}`.padStart(11)} ${`${nb.tebus[0]}–${nb.tebus[1]}`.padStart(6)} ${`${nb.lelang[0]}–${nb.lelang[1]}`.padStart(7)}`,
  );
  for (const [bulan, v] of Object.entries(peta.kegiatan_bulanan))
    console.log(
      `    ${bulan}${bulan > peta.data_historis_sampai.slice(0, 7) ? ' (sintetis)' : '           '}             ${String(v.gadai).padStart(7)} ${String(v.bayar).padStart(7)} ${juta(v.bunga).padStart(11)} ${String(v.tebus).padStart(6)} ${String(v.lelang).padStart(7)}`,
    );
  const urutHari = [1, 2, 3, 4, 5, 6];
  console.log('\n  Transaksi per hari buka       Sen    Sel    Rab    Kam    Jum    Sab');
  for (const [label, nilai] of [
    ['historis 6 bulan', peta.pola_hari.historis],
    ['sintetis        ', peta.pola_hari.sintetis],
  ])
    console.log(
      `    ${label}        ${urutHari.map((h) => String(nilai[h]).padStart(6)).join(' ')}`,
    );
  console.log(
    '\n  Tab Pemantauan         aktif  jatuh tempo  menunggak  batas lelang  siap lelang  bermasalah',
  );
  console.log(
    `    normal (min–maks) ${r('aktif').padStart(9)} ${r('jatuh_tempo').padStart(12)} ${r('menunggak').padStart(10)} ${r('batas_lelang').padStart(13)} ${r('siap_lelang').padStart(12)} ${`${n.persen_bermasalah[0]}–${n.persen_bermasalah[1]}%`.padStart(11)}`,
  );
  for (const { hari, tanggal, hasil: h } of peta.titik)
    console.log(
      `    hari ke-${String(hari).padEnd(2)} ${tanggal} ${String(h.aktif).padStart(5)} ${String(h.jatuh_tempo).padStart(12)} ${String(h.menunggak).padStart(10)} ${String(h.batas_lelang).padStart(13)} ${String(h.siap_lelang).padStart(12)} ${`${h.persen_bermasalah}%`.padStart(11)}`,
    );
  const j = peta.jumlah_kejadian;
  console.log(
    `\n  Dibuat: ${j.gadai ?? 0} gadai baru (${peta.anggota_gadai_baru} anggota), ${(j.ditolak ?? 0) + (j.dibatalkan ?? 0)} pengajuan ditolak/dibatalkan, ${j.bayar ?? 0} bayar bunga (${peta.bayar_di_muka} bayar di muka), ${j.tebus ?? 0} tebus, ${j.lelang ?? 0} lelang.`,
  );
}

// ---------------------------------------------------------------------------
export async function main(argv = []) {
  const opsi = bacaPilihan(argv);
  console.log(`Tujuan : ${infoDatabase(process.env.DATABASE_URL)}`);
  if (process.env.NODE_ENV === 'production' && !opsi.uji && !opsi.ya)
    throw new Error(
      'NODE_ENV=production: periksa tujuan di atas, lalu jalankan ulang dengan --ya.',
    );

  const parameter = await bacaParameter();
  const potong = await akhirHistoris();
  const hariIni = hariAcuan();
  const akun = await akunSintetis(false);
  const idSintetis = akun?.id ?? null;

  const ada = await hitungSintetis(idSintetis);
  const adaSintetis = Object.values(ada).some((n) => n > 0);
  if (adaSintetis && !opsi.ulang && !opsi.uji)
    throw new Error(
      `Data sintetis sudah ada (${Object.entries(ada)
        .map(([k, n]) => `${n} ${k}`)
        .join(', ')}).\n` + 'Jalankan dengan --ulang untuk menghapusnya lalu mengisi lagi.',
    );
  const lain = await dataLainSetelah(potong, idSintetis);
  if (lain.length) {
    const daftar = lain.map(([k, n]) => `${n} ${k}`).join(', ');
    if (!opsi.uji)
      throw new Error(
        `Ada data lain setelah ${iso(tanggalWib(potong))} yang bukan dari seeder ini: ${daftar}.\n` +
          'Seeder tidak menimpanya. Mulai dari basis data bersih: npx prisma migrate reset, ' +
          'npm run db:seed, npm run db:seed:data-science, lalu seeder ini.',
      );
    console.log(
      `Catatan: ada data lain setelah ${iso(tanggalWib(potong))} (${daftar}); simulasi mengabaikannya.`,
    );
  }

  console.log(
    `Data historis sampai ${iso(tanggalWib(potong))}; diisi sampai ${iso(new Date(hariIni.getTime() - HARI))}, tahan wajar ${opsi.hari} hari.`,
  );
  const data = await muatData(idSintetis);
  const normal = rentangNormal(data.transaksi, potong, parameter);
  const bulanan = Object.entries(
    kegiatanBulanan(data.transaksi, new Date(potong.getTime() - 300 * HARI)),
  ).filter(([k]) => k <= iso(tanggalWib(potong)).slice(0, 7));
  const normalBulanan = Object.fromEntries(
    ['gadai', 'bayar', 'bunga', 'tebus', 'lelang'].map((k) => [
      k,
      [Math.min(...bulanan.map(([, v]) => v[k])), Math.max(...bulanan.map(([, v]) => v[k]))],
    ]),
  );

  const benihAwal = opsi.benih ?? benihTanggal(hariIni);
  let hasil;
  let peta;
  for (let i = 0; i < COBA_BENIH; i++) {
    const benih = benihAwal + i;
    hasil = simulasikan({ ...data, potong, hariIni, horizonHari: opsi.hari, benih, parameter });
    peta = susunPeta(hasil, {
      normal,
      normalBulanan,
      parameter,
      hariIni,
      horizon: opsi.hari,
      benih,
      potong,
    });
    const alasan = periksaHasil(peta.titik, normal);
    if (!alasan.length) break;
    console.log(`  benih ${benih} ditolak: ${alasan.join('; ')}`);
    if (i === COBA_BENIH - 1)
      throw new Error('Tidak ada hasil simulasi yang lolos pemeriksaan. Periksa data historis.');
    // salinan kerja dibuat ulang tiap simulasi, jadi data masukan tidak berubah
  }
  periksaKejadian(hasil.kejadian, { potong, G: hasil.G, batasLelang: parameter.batasLelang });
  cetakPeta(peta);
  if (opsi.peta) fs.writeFileSync(opsi.peta, JSON.stringify(peta, null, 1));
  if (opsi.uji) {
    console.log('\nMode uji: tidak ada yang ditulis ke basis data.');
    return peta;
  }

  const pencatat = await akunSintetis(true);
  const pengajuanPerId = new Map(data.pengajuan.map((p) => [p.id, p]));
  const mulai = Date.now();
  const tertulis = await prisma.$transaction(
    async (tx) => {
      if (adaSintetis) await hapusSintetis(tx, pencatat.id);
      return tulis(tx, hasil, { idSintetis: pencatat.id, pengajuanPerId, parameter });
    },
    { timeout: 300_000, maxWait: 20_000 },
  );
  console.log(
    `\nTersimpan dalam ${((Date.now() - mulai) / 1000).toFixed(1)} dtk: ${tertulis.pengajuan} pengajuan, ${tertulis.gadai_baru} gadai baru, ` +
      `${tertulis.pembayaran} pembayaran, ${tertulis.gadai_historis_diubah} gadai historis diperbarui, ${tertulis.jejak_audit} jejak audit.`,
  );
  console.log('Lanjutkan dengan: npm run prediksi:harian');
  return peta;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (err) {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
