import { namaBulan, rentangBulan } from './format.js';

/**
 * Logika pilihan periode halaman Analitik (tanpa React, diuji dengan node --test).
 * Tiga mode, hanya satu aktif (urutan prioritas di alamat: tahun > bulan > rentang):
 * - rentang: 3/6/12 bulan terakhir sampai saat ini (bawaan 6) — ?rentang=3
 * - bulan  : hanya satu bulan tahun berjalan (Jan s.d. bulan berjalan) — ?bulan=YYYY-MM
 * - tahun  : satu tahun penuh sebelum tahun berjalan (Jan–Des) — ?tahun=YYYY
 * ?tab=segmen untuk tab kedua. Isi alamat yang tidak sah diabaikan diam-diam (→ rentang 6).
 * Modul: pemilik/analitik · Penanggung jawab: Patrich
 */

export const PILIHAN_RENTANG = [3, 6, 12];
const RENTANG_BAWAAN = 6;
const POLA_BULAN = /^20\d{2}-(0[1-9]|1[0-2])$/;
const POLA_TAHUN = /^20\d{2}$/;

/** 'YYYY-MM' bulan berjalan menurut WIB (UTC+7). */
export const bulanBerjalanWib = (sekarang = new Date()) =>
  new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 7);

/** 'YYYY-MM-DD' hari ini menurut WIB (UTC+7). */
export const hariIniWib = (sekarang = new Date()) =>
  new Date(sekarang.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * @param {URLSearchParams} params
 * @param {{ bulanBerjalan: string, bulanPertama?: string|null }} info
 *   bulanPertama kosong = batas bawah tidak diperiksa.
 */
export function bacaPeriode(params, { bulanBerjalan, bulanPertama }) {
  const tab = params.get('tab') === 'segmen' ? 'segmen' : 'ringkasan';
  const tahunIni = Number(bulanBerjalan.slice(0, 4));
  const tahunPertama = bulanPertama ? Number(bulanPertama.slice(0, 4)) : -Infinity;

  const t = params.get('tahun') ?? '';
  const tahun = Number(t);
  if (POLA_TAHUN.test(t) && tahun < tahunIni && tahun >= tahunPertama) {
    return { tab, mode: 'tahun', bulan: `${t}-12`, tahun, rentang: null, langsung: false };
  }

  const bulan = params.get('bulan') ?? '';
  const sah =
    POLA_BULAN.test(bulan) &&
    bulan.slice(0, 4) === bulanBerjalan.slice(0, 4) &&
    bulan <= bulanBerjalan &&
    (!bulanPertama || bulan >= bulanPertama);
  if (sah) {
    const langsung = bulan === bulanBerjalan;
    return { tab, mode: 'bulan', bulan, tahun: null, rentang: null, langsung };
  }

  const r = Number(params.get('rentang'));
  const rentang = PILIHAN_RENTANG.includes(r) ? r : RENTANG_BAWAAN;
  return { tab, mode: 'rentang', bulan: bulanBerjalan, tahun: null, rentang, langsung: true };
}

/**
 * Parameter API: berperiode (tunggakan, harian, lelang, pendapatan, barang masuk) dan snapshot.
 * jumlah_bulan: rentang → 3/6/12, bulan → 1, tahun → 12, dipotong agar tidak mundur melewati
 * bulanPertama (mis. Tahun 2021 dengan data mulai Nov → 2 bulan), supaya bulan tanpa data tidak
 * dihitung 0 di rata-rata dan terendah.
 */
export function paramsApi({ mode, bulan, rentang }, bulanPertama) {
  let jumlah = mode === 'rentang' ? rentang : mode === 'bulan' ? 1 : 12;
  if (bulanPertama && bulanPertama <= bulan)
    jumlah = Math.min(jumlah, selisihBulan(bulanPertama, bulan) + 1);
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

/** Jumlah bulan dari `dari` ke `sampai` ('YYYY-MM'), mis. 2021-11 → 2021-12 = 1. */
function selisihBulan(dari, sampai) {
  const [t1, b1] = dari.split('-').map(Number);
  const [t2, b2] = sampai.split('-').map(Number);
  return (t2 - t1) * 12 + (b2 - b1);
}

/** 'YYYY-MM' awal rentang n bulan yang berakhir di `kunci` (termasuk `kunci`). */
function awalRentang(kunci, n) {
  const [th, bl] = kunci.split('-').map(Number);
  return new Date(Date.UTC(th, bl - n, 1)).toISOString().slice(0, 7);
}

/**
 * Keterangan di bawah pilihan periode tab Ringkasan (mengikuti mode).
 * Tab Segmen & wilayah tanpa keterangan (null): cakupannya sudah tertulis di tiap kartu.
 * @param {ReturnType<typeof bacaPeriode>} periode
 * @returns {string|null}
 */
export function keteranganPeriode({ tab, mode, bulan, tahun, rentang }, bulanPertama) {
  if (tab === 'segmen') return null;
  if (mode === 'tahun' && bulanPertama?.startsWith(`${tahun}-`) && bulanPertama !== `${tahun}-01`)
    return `${rentangBulan(bulanPertama, bulan)} (data mulai ${namaBulan(bulanPertama)})`;
  if (mode === 'rentang')
    return `${rentang} bln terakhir: ${rentangBulan(awalRentang(bulan, rentang), bulan)}, sampai saat ini`;
  if (mode === 'bulan') return `Hanya ${namaBulan(bulan)}`;
  return `Jan–Des ${tahun} (setahun penuh)`;
}

/** Nama rentang yang sedang dipakai untuk pilihan periode, mis. "Jun – Nov 2026". */
export function namaRentang({ mode, bulan, rentang }) {
  if (mode !== 'rentang') return null;
  return rentangBulan(awalRentang(bulan, rentang), bulan).replace('–', ' – ');
}

/**
 * Isi pilihan periode: bulan tahun berjalan (menurun), lalu tahun-tahun sebelumnya.
 * @returns {Array<{ nilai: string, label: string }>}
 */
export function opsiPeriode({ bulanBerjalan, bulanPertama }) {
  if (!bulanPertama)
    return [{ nilai: bulanBerjalan, label: `${namaBulan(bulanBerjalan)} (berjalan)` }];
  const tahunIni = Number(bulanBerjalan.slice(0, 4));
  const opsi = [];
  for (let bl = Number(bulanBerjalan.slice(5, 7)); bl >= 1; bl -= 1) {
    const kunci = `${tahunIni}-${String(bl).padStart(2, '0')}`;
    if (kunci < bulanPertama) break;
    const label = namaBulan(kunci) + (kunci === bulanBerjalan ? ' (berjalan)' : '');
    opsi.push({ nilai: kunci, label });
  }
  for (let th = tahunIni - 1; th >= Number(bulanPertama.slice(0, 4)); th -= 1)
    opsi.push({ nilai: String(th), label: `Tahun ${th}` });
  return opsi;
}

/**
 * Ubah sebagian isi alamat. periode 'YYYY' = tahun, 'YYYY-MM' = bulan (keduanya menghapus rentang);
 * rentang menghapus bulan & tahun. Nilai bawaan (rentang 6, tab ringkasan) dihapus agar alamat
 * tetap pendek. params masukan tidak diubah.
 * @param {URLSearchParams} params
 * @param {{ periode?: string, rentang?: number, tab?: string }} perubahan
 */
export function ubahParams(params, perubahan) {
  const baru = new URLSearchParams(params);
  const atur = (k, v, bawaan) =>
    v == null || v === bawaan ? baru.delete(k) : baru.set(k, String(v));
  if (perubahan.periode) {
    const tahun = perubahan.periode.length === 4;
    baru.delete(tahun ? 'bulan' : 'tahun');
    baru.delete('rentang');
    baru.set(tahun ? 'tahun' : 'bulan', perubahan.periode);
  }
  if (perubahan.rentang != null) {
    baru.delete('bulan');
    baru.delete('tahun');
    atur('rentang', perubahan.rentang, RENTANG_BAWAAN);
  }
  if (perubahan.tab != null) atur('tab', perubahan.tab, 'ringkasan');
  return baru;
}
