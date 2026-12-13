import { namaBulan, rentangBulan } from './format.js';

/**
 * Logika pilihan periode halaman Analitik (tanpa React, diuji dengan node --test).
 * Dua mode, urutan prioritas di alamat: dari dan sampai, tahun, bulan, lalu rentang.
 * - rentang: beberapa bulan, paling banyak 12. Pintasan 3/6/12 bln terakhir sampai saat ini
 *   (bawaan 6) ditulis ?rentang=3, rentang pilihan sendiri ?dari=YYYY-MM&sampai=YYYY-MM.
 * - bulan  : satu bulan saja, ?bulan=YYYY-MM.
 * ?tahun=YYYY dari alamat lama dibaca sebagai Jan–Des tahun itu.
 * ?tab=segmen untuk tab kedua. Isi alamat yang tidak sah diabaikan diam-diam (→ rentang 6).
 * Modul: pemilik/analitik · Penanggung jawab: Patrich
 */

export const PILIHAN_RENTANG = [3, 6, 12];
export const MAKS_BULAN = 12;
const RENTANG_BAWAAN = 6;
const POLA_BULAN = /^20\d{2}-(0[1-9]|1[0-2])$/;
const POLA_TAHUN = /^20\d{2}$/;

/** 'YYYY-MM' bulan berjalan menurut WIB (UTC+7). */
export const bulanBerjalanWib = (sekarang = new Date()) =>
  new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 7);

/** 'YYYY-MM-DD' hari ini menurut WIB (UTC+7). */
export const hariIniWib = (sekarang = new Date()) =>
  new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/** Banyak bulan dari `dari` sampai `sampai`, keduanya ikut dihitung (Mei–Okt = 6). */
export function jumlahBulan(dari, sampai) {
  const [t1, b1] = dari.split('-').map(Number);
  const [t2, b2] = sampai.split('-').map(Number);
  return (t2 - t1) * 12 + (b2 - b1) + 1;
}

/** 'YYYY-MM' awal rentang n bulan yang berakhir di `kunci` (termasuk `kunci`). */
function awalRentang(kunci, n) {
  const [th, bl] = kunci.split('-').map(Number);
  return new Date(Date.UTC(th, bl - n, 1)).toISOString().slice(0, 7);
}

/**
 * @param {URLSearchParams} params
 * @param {{ bulanBerjalan: string, bulanPertama?: string|null }} info
 *   bulanPertama kosong = batas bawah tidak diperiksa.
 */
export function bacaPeriode(params, { bulanBerjalan, bulanPertama }) {
  const tab = params.get('tab') === 'segmen' ? 'segmen' : 'ringkasan';
  const sah = (k) =>
    POLA_BULAN.test(k) && k <= bulanBerjalan && (!bulanPertama || k >= bulanPertama);
  const pilihan = (dari, sampai) => ({
    tab,
    mode: dari === sampai ? 'bulan' : 'rentang',
    dari,
    bulan: sampai,
    rentang: null,
    langsung: sampai === bulanBerjalan,
  });

  const dari = params.get('dari') ?? '';
  const sampai = params.get('sampai') ?? '';
  if (sah(dari) && sah(sampai) && dari <= sampai && jumlahBulan(dari, sampai) <= MAKS_BULAN)
    return pilihan(dari, sampai);

  const t = params.get('tahun') ?? '';
  const tahunPertama = bulanPertama ? bulanPertama.slice(0, 4) : '';
  if (POLA_TAHUN.test(t) && t < bulanBerjalan.slice(0, 4) && t >= tahunPertama) {
    const awal = bulanPertama && bulanPertama > `${t}-01` ? bulanPertama : `${t}-01`;
    return pilihan(awal, `${t}-12`);
  }

  const bulan = params.get('bulan') ?? '';
  if (sah(bulan)) return pilihan(bulan, bulan);

  const r = Number(params.get('rentang'));
  const rentang = PILIHAN_RENTANG.includes(r) ? r : RENTANG_BAWAAN;
  return {
    tab,
    mode: 'rentang',
    dari: awalRentang(bulanBerjalan, rentang),
    bulan: bulanBerjalan,
    rentang,
    langsung: true,
  };
}

/**
 * Parameter API: berperiode (tunggakan, harian, lelang, pendapatan, barang masuk) dan snapshot.
 * jumlah_bulan dipotong agar tidak mundur melewati bulanPertama (mis. 12 bln dengan data baru
 * 4 bulan → 4), supaya bulan tanpa data tidak dihitung 0 di rata-rata dan terendah.
 */
export function paramsApi({ dari, bulan }, bulanPertama) {
  let jumlah = jumlahBulan(dari, bulan);
  if (bulanPertama && bulanPertama <= bulan)
    jumlah = Math.min(jumlah, jumlahBulan(bulanPertama, bulan));
  return {
    berperiode: { bulan_akhir: bulan, jumlah_bulan: jumlah },
    snapshot: { bulan_akhir: bulan },
  };
}

/**
 * Parameter API tab Segmen & wilayah: selalu profil per hari ini (bulan berjalan), tidak
 * dipengaruhi pilihan periode di tab Ringkasan.
 */
export const paramsSegmen = (bulanBerjalan) => ({ bulan_akhir: bulanBerjalan });

/** Pembaruan 60 detik aktif bila data memuat saat ini: tab Segmen, atau periode langsung. */
export const perluSegarkan = ({ tab, langsung }) => tab === 'segmen' || langsung;

/**
 * Keterangan saat kursor di atas tombol periode tab Ringkasan (mengikuti mode).
 * Tab Segmen & wilayah tanpa keterangan (null): cakupannya sudah tertulis di tiap kartu.
 * @param {ReturnType<typeof bacaPeriode>} periode
 * @returns {string|null}
 */
export function keteranganPeriode({ tab, mode, dari, bulan, rentang }) {
  if (tab === 'segmen') return null;
  if (mode === 'bulan') return `Hanya ${namaBulan(bulan)}`;
  if (rentang) return `${rentang} bln terakhir: ${rentangBulan(dari, bulan)}, sampai saat ini`;
  return `${rentangBulan(dari, bulan)}, ${jumlahBulan(dari, bulan)} bulan`;
}

/** Tulisan di tombol periode, mis. "Mei – Okt 2026" atau "Nov 2025 – Apr 2026". */
export const labelPeriode = ({ dari, bulan }) => rentangBulan(dari, bulan).replace('–', ' – ');

/** Tahun yang punya data, dari yang terlama sampai tahun berjalan. */
export function daftarTahun({ bulanBerjalan, bulanPertama }) {
  const akhir = Number(bulanBerjalan.slice(0, 4));
  const awal = bulanPertama ? Math.min(Number(bulanPertama.slice(0, 4)), akhir) : akhir;
  return Array.from({ length: akhir - awal + 1 }, (_, i) => awal + i);
}

/**
 * Alasan sebuah bulan tidak bisa dipilih, atau null bila bisa.
 * `awal` terisi berarti pengguna sedang memilih bulan kedua, jadi rentang dibatasi 12 bulan.
 */
export function bulanTerkunci(kunci, { bulanBerjalan, bulanPertama, awal }) {
  if (kunci > bulanBerjalan) return 'Belum ada data';
  if (bulanPertama ? kunci < bulanPertama : kunci !== bulanBerjalan) return 'Belum ada data';
  if (awal) {
    const [a, b] = kunci < awal ? [kunci, awal] : [awal, kunci];
    if (jumlahBulan(a, b) > MAKS_BULAN) return `Maks. ${MAKS_BULAN} bulan`;
  }
  return null;
}

/**
 * Pilihan sementara di kotak periode setelah satu bulan diklik.
 * Klik pertama = bulan awal; klik kedua = bulan lainnya, urutannya dirapikan otomatis.
 * @param {{ awal: string|null, akhir: string|null }} pilihan
 */
export function klikBulan({ awal, akhir }, kunci) {
  if (!awal || akhir) return { awal: kunci, akhir: null };
  return kunci < awal ? { awal: kunci, akhir: awal } : { awal, akhir: kunci };
}

/**
 * Ubah sebagian isi alamat. dari dan sampai menghapus pilihan periode lain: satu bulan ditulis
 * ?bulan=, dan 3/6/12 bulan yang berakhir di bulan berjalan ditulis sebagai pintasannya.
 * rentang menghapus pilihan lain. Nilai bawaan (rentang 6, tab ringkasan) dihapus agar alamat
 * tetap pendek. params masukan tidak diubah.
 * @param {URLSearchParams} params
 * @param {{ dari?: string, sampai?: string, rentang?: number, tab?: string }} perubahan
 * @param {string} bulanBerjalan
 */
export function ubahParams(params, perubahan, bulanBerjalan) {
  const baru = new URLSearchParams(params);
  const atur = (k, v, bawaan) =>
    v == null || v === bawaan ? baru.delete(k) : baru.set(k, String(v));
  const kosongkanPeriode = () =>
    ['dari', 'sampai', 'bulan', 'tahun', 'rentang'].forEach((k) => baru.delete(k));

  let { rentang } = perubahan;
  const { dari, sampai } = perubahan;
  if (dari && sampai) {
    const n = jumlahBulan(dari, sampai);
    if (sampai === bulanBerjalan && PILIHAN_RENTANG.includes(n)) rentang = n;
    else {
      kosongkanPeriode();
      if (n === 1) baru.set('bulan', dari);
      else {
        baru.set('dari', dari);
        baru.set('sampai', sampai);
      }
    }
  }
  if (rentang != null) {
    kosongkanPeriode();
    atur('rentang', rentang, RENTANG_BAWAAN);
  }
  if (perubahan.tab != null) atur('tab', perubahan.tab, 'ringkasan');
  return baru;
}
