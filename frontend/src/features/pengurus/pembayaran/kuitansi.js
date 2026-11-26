import { formatRupiah, formatTanggalJam } from '@/lib/format';

/**
 * Cetak satu elemen (dokumen kuitansi) di jendela baru supaya sidebar & tombol tidak ikut tercetak.
 * Gaya halaman disalin dari <head>; isi disalin dari DOM yang sudah dirender React (sudah aman).
 * @param {HTMLElement} el
 * @param {string} judul
 * @returns {boolean} false bila pop-up diblokir
 */
export function cetakElemen(el, judul) {
  const w = window.open('', '_blank', 'width=520,height=720');
  if (!w) return false;
  const d = w.document;
  d.title = judul;
  for (const gaya of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    d.head.append(gaya.cloneNode(true));
  }
  d.body.style.cssText =
    'margin:0;padding:24px;display:flex;justify-content:center;background:#fff';
  d.body.append(d.importNode(el, true));
  // shortcut: jeda tetap agar stylesheet & logo termuat; ganti dengan menunggu event load bila hasil cetak masih polos.
  setTimeout(() => {
    w.focus();
    w.print();
  }, 500);
  return true;
}

// Isi kuitansi untuk <KuitansiDokumen isi={...} />.
const teksBulan = (dari, sampai) => (dari === sampai ? `${dari}` : `${dari}–${sampai}`);
const teksMetode = (m) => (m === 'tunai' ? 'Tunai' : 'Transfer');

/** Baris kuitansi bayar bunga dari satu item riwayat pembayaran. */
export const barisBayar = (t, p) => ({
  judul: 'Kuitansi Pembayaran Bunga',
  batal: p.status === 'batal',
  atas: [
    ['No. kuitansi', p.kuitansi, true],
    ['Tanggal', formatTanggalJam(p.tanggal_bayar)],
    ['Transaksi', t.kode],
    ['Anggota', `${t.anggota.nama} · ${t.anggota.kode_anggota ?? '-'}`],
    ['Barang', t.nama_barang],
  ],
  bawah: [
    [`Bunga bulan ${teksBulan(p.bulan_dari, p.bulan_sampai)}`, formatRupiah(p.nominal)],
    ['Total dibayar', formatRupiah(p.nominal), true],
    ['Metode', teksMetode(p.metode)],
    ['Petugas', p.dicatat_oleh],
    ...(p.status === 'batal' ? [['Alasan batal', p.alasan_batal ?? '-']] : []),
  ],
});

/**
 * Baris kuitansi penebusan (FR-15).
 * @param {{ tanggal_tebus: string, metode: string, pokok: number, bunga: number, biaya_tebus: number,
 *   bulan_terbayar?: number, bulan_belum_dibayar?: number }} r rincian dari detail.tebus atau respons tebus
 */
export const barisTebus = (t, r) => {
  const n = r.bulan_belum_dibayar;
  const labelBunga =
    n == null
      ? 'Bunga belum dibayar'
      : n === 0
        ? 'Bunga (sudah lunas)'
        : `Bunga bulan ${teksBulan(r.bulan_terbayar + 1, r.bulan_terbayar + n)}`;
  return {
    judul: 'Kuitansi Penebusan',
    batal: false,
    atas: [
      ['Kode verifikasi', t.kode_verifikasi ?? '-', true],
      ['Tanggal', formatTanggalJam(r.tanggal_tebus)],
      ['Transaksi', t.kode],
      ['Anggota', `${t.anggota.nama} · ${t.anggota.kode_anggota ?? '-'}`],
      ['Barang diserahkan', t.nama_barang],
    ],
    bawah: [
      ['Pokok', formatRupiah(r.pokok)],
      [labelBunga, formatRupiah(r.bunga)],
      ['Total dibayar', formatRupiah(r.biaya_tebus), true],
      ['Metode', teksMetode(r.metode)],
    ],
  };
};
