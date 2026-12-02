// Format angka, persen, rupiah, dan nama bulan dalam bahasa Indonesia (NFR-10).

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function angka(nilai, desimal = 0) {
  if (nilai == null) return '-';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  }).format(nilai); // 1234567.8 -> "1.234.567,8"
}

export const persen = (nilai, desimal = 1) => (nilai == null ? '-' : `${angka(nilai, desimal)}%`);

/** 45870000 -> "Rp45.870.000" (angka persis untuk tooltip) */
export const rupiah = (nilai) => (nilai == null ? '-' : `Rp${angka(nilai)}`);

export const juta = (nilai, desimal = 2) =>
  nilai == null ? '-' : `Rp${angka(nilai / 1e6, desimal)} jt`;

export const miliar = (nilai, desimal = 2) =>
  nilai == null ? '-' : `Rp${angka(nilai / 1e9, desimal)} miliar`;

/** Rupiah dalam juta, atau miliar bila ≥ Rp1 miliar (mis. "Rp945,65 jt", "Rp1,13 miliar"). */
export const nominal = (nilai, desimal = 2) =>
  nilai >= 1e9 ? miliar(nilai) : juta(nilai, desimal);

/** '2026-07' -> "Jul" */
export const bulanPendek = (kunci) => BULAN[Number(kunci.slice(5, 7)) - 1];

/** '2026-07' -> "Jul 2026" */
export const namaBulan = (kunci) => `${bulanPendek(kunci)} ${kunci.slice(0, 4)}`;

/** ('2026-05', '2026-10') -> "Mei–Okt 2026"; beda tahun -> "Nov 2025–Okt 2026"; sama -> "Okt 2026" */
export function rentangBulan(dari, sampai) {
  if (dari === sampai) return namaBulan(sampai);
  if (dari.slice(0, 4) === sampai.slice(0, 4))
    return `${bulanPendek(dari)}–${bulanPendek(sampai)} ${sampai.slice(0, 4)}`;
  return `${namaBulan(dari)}–${namaBulan(sampai)}`;
}

/** '2026-10-31T23:59:59+07:00' atau '2026-10-31' -> "31 Okt 2026" */
export function tanggalPendek(iso) {
  const [th, bl, tg] = iso.slice(0, 10).split('-');
  return `${Number(tg)} ${BULAN[Number(bl) - 1]} ${th}`;
}

/**
 * Waktu batas data sebuah periode: bulan berjalan memakai jam ("27 Nov 2026, 10.42"),
 * bulan lengkap cukup tanggal ("31 Okt 2026").
 * @param {{ batas: string, sementara: boolean }} periode
 */
export const waktuBatas = ({ batas, sementara }) =>
  sementara
    ? `${tanggalPendek(batas)}, ${batas.slice(11, 13)}.${batas.slice(14, 16)}`
    : tanggalPendek(batas);

/** '2026-10-31T23:59:59+07:00' -> "31 Okt" */
export const tanggalTanpaTahun = (iso) => tanggalPendek(iso).slice(0, -5);

/**
 * Skala sumbu dengan langkah 1, 2, 5 × 10ⁿ (sekitar 4 langkah), tidak pernah di bawah 0.
 * @returns {{ bawah: number, atas: number, ticks: number[] }}
 */
export function skalaSumbu(min, maks, langkah = 4) {
  const rentang = maks - min || Math.abs(maks) || 1;
  const kasar = rentang / langkah;
  const pangkat = 10 ** Math.floor(Math.log10(kasar));
  const n = kasar / pangkat;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pangkat;
  const bawah = Math.max(0, Math.floor(min / step) * step);
  let atas = Math.ceil(maks / step) * step;
  if (atas <= maks) atas += step; // sisakan ruang untuk label titik tertinggi
  const ticks = [];
  for (let v = bawah; v <= atas + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return { bawah, atas, ticks };
}
