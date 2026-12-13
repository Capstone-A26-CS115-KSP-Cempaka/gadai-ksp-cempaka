const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/**
 * Rupiah ringkas untuk kartu & grafik Pemilik: 742500000 -> "Rp 742,5 jt".
 * @param {number} n
 * @param {boolean} [denganRp]
 */
export function rupiahRingkas(n, denganRp = true) {
  const [bagi, satuan] =
    n >= 1e9 ? [1e9, ' M'] : n >= 1e6 ? [1e6, ' jt'] : n >= 1e3 ? [1e3, ' rb'] : [1, ''];
  return `${denganRp ? 'Rp ' : ''}${angka.format(n / bagi)}${satuan}`;
}

const tanggal = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

/** "2026-12-03T00:00:00Z" -> "3 Des 2026" (WIB). */
export const tanggalSingkat = (iso) => (iso ? tanggal.format(new Date(iso)) : '—');

const namaBulan = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const bulanWib = (iso) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(iso)).slice(0, 7);

/** "2026-11" → "November 2026". */
export const labelBulan = (ym) => namaBulan.format(new Date(`${ym}-15T00:00:00Z`));

/**
 * Pilihan bulan (YYYY-MM, WIB) dari bulan ini mundur sampai `pertama` (bulan pengajuan paling
 * awal dari server), terbaru dulu; tanpa `pertama` hanya bulan ini.
 */
export function daftarBulan(pertama, kini = bulanWib(new Date().toISOString())) {
  const hasil = [];
  let [y, m] = kini.split('-').map(Number);
  const batas = pertama && pertama < kini ? pertama : kini;
  for (;;) {
    const b = `${y}-${String(m).padStart(2, '0')}`;
    hasil.push(b);
    if (b <= batas) return hasil;
    if (--m === 0) [y, m] = [y - 1, 12];
  }
}

/** Saringan daftar Pemantauan di browser (data sudah dimuat sekali), sama artinya dengan Pengurus. */
export function cocokPantau(t, { cari, risiko, jenis }) {
  const kata = cari.toLowerCase();
  return (
    (!kata ||
      [t.kode, t.nama_barang, t.anggota.nama, t.anggota.kode_anggota].some((v) =>
        v?.toLowerCase().includes(kata),
      )) &&
    (!risiko || (t.prediksi?.label_risiko ?? 'belum_ada') === risiko) &&
    (!jenis || t.jenis_barang_id === Number(jenis))
  );
}
