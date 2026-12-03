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

// Isi kuitansi untuk <KuitansiDokumen isi={...} /> dari satu item GET /kuitansi (tab Riwayat).
const teksBulan = (dari, sampai) => (dari === sampai ? `${dari}` : `${dari}–${sampai}`);
const teksMetode = (m) => (m === 'tunai' ? 'Tunai' : 'Transfer');
const JUDUL = {
  surat: 'Surat Gadai',
  bayar: 'Kuitansi Pembayaran Bunga',
  tebus: 'Kuitansi Penebusan',
};

export function isiKuitansi(k) {
  const batal = k.status === 'batal';
  const bawah = {
    surat: [['Pinjaman', formatRupiah(k.nominal), true]],
    bayar: [
      [`Bunga bulan ${teksBulan(k.bulan_dari, k.bulan_sampai)}`, formatRupiah(k.nominal)],
      ['Total dibayar', formatRupiah(k.nominal), true],
      ['Metode', teksMetode(k.metode)],
    ],
    tebus: [
      ['Pokok', formatRupiah(k.pokok)],
      ['Bunga', formatRupiah(k.bunga)],
      ['Total dibayar', formatRupiah(k.nominal), true],
      ['Metode', teksMetode(k.metode)],
    ],
  }[k.jenis];
  return {
    judul: JUDUL[k.jenis],
    batal,
    atas: [
      [k.jenis === 'surat' ? 'No. transaksi' : 'No. kuitansi', k.nomor ?? '-', true],
      ['Kode verifikasi', k.kode_verifikasi ?? '-'],
      ['Tanggal', formatTanggalJam(k.waktu)],
      ['Transaksi', k.transaksi],
      ['Anggota', `${k.anggota.nama} · ${k.anggota.kode ?? '-'}`],
      [k.jenis === 'tebus' ? 'Barang diserahkan' : 'Barang', k.nama_barang],
    ],
    bawah: batal ? [...bawah, ['Alasan batal', k.alasan_batal ?? '-']] : bawah,
  };
}
