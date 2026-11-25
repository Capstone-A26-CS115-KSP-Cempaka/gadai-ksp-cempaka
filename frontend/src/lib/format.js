// Format lokal Indonesia (NFR-10). Semua tampilan uang dan tanggal wajib lewat sini.

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatRupiah(nilai) {
  return rupiah.format(Number(nilai) || 0); // 3500000 -> "Rp 3.500.000"
}

const desimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

/** Angka biasa, koma Indonesia, maksimal 2 desimal: 82.5 -> "82,5" */
export function formatAngka(nilai) {
  return desimal.format(Number(nilai) || 0);
}

/** 2.5 -> "2,5%" */
export function formatPersen(nilai) {
  return `${formatAngka(nilai)}%`;
}

export function formatTanggal(tanggal) {
  if (!tanggal) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(tanggal)); // "10 Desember 2026"
}

export function formatTanggalJam(tanggal) {
  if (!tanggal) return '-';
  const teks = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(tanggal));
  return `${teks} WIB`;
}

/** Tanggal hari ini menurut WIB, mis. "2026-12-09" (untuk <input type="date">). */
export function hariIniWib() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}
