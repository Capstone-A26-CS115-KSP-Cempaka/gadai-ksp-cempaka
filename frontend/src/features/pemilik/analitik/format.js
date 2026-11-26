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

export const juta = (nilai, desimal = 2) =>
  nilai == null ? '-' : `Rp${angka(nilai / 1e6, desimal)} jt`;

export const miliar = (nilai, desimal = 2) =>
  nilai == null ? '-' : `Rp${angka(nilai / 1e9, desimal)} miliar`;

/** '2026-07' -> "Jul" */
export const bulanPendek = (kunci) => BULAN[Number(kunci.slice(5, 7)) - 1];

/** '2026-10-31T23:59:59+07:00' -> "31 Okt 2026" */
export function tanggalPendek(iso) {
  const [th, bl, tg] = iso.slice(0, 10).split('-');
  return `${Number(tg)} ${BULAN[Number(bl) - 1]} ${th}`;
}
