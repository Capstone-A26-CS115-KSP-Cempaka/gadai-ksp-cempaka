import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';

/**
 * Kuitansi pembayaran bunga siap cetak di jendela baru (FR-13). Isi ditulis lewat textContent
 * supaya data dari server tidak pernah dibaca sebagai HTML.
 * @param {{ kode: string, nama_barang: string, anggota: { kode_anggota: string, nama: string } }} t
 * @param {{ kuitansi: string, tanggal_bayar: string, bulan_dari: number, bulan_sampai: number, nominal: number, metode: string, jatuh_tempo?: string }} k
 * @returns {boolean} false bila pop-up diblokir
 */
export function cetakKuitansi(t, k) {
  const w = window.open('', '_blank', 'width=480,height=640');
  if (!w) return false;
  const d = w.document;
  d.title = `Kuitansi ${k.kuitansi}`;
  const el = (tag, teks, gaya = '') => {
    const e = d.createElement(tag);
    if (teks != null) e.textContent = teks;
    if (gaya) e.style.cssText = gaya;
    return e;
  };
  const bulan =
    k.bulan_dari === k.bulan_sampai ? `${k.bulan_dari}` : `${k.bulan_dari}–${k.bulan_sampai}`;
  const baris = [
    ['No. kuitansi', k.kuitansi],
    ['Tanggal bayar', formatTanggalJam(k.tanggal_bayar)],
    ['Kode transaksi', t.kode],
    ['Anggota', `${t.anggota.nama} (${t.anggota.kode_anggota ?? '-'})`],
    ['Barang', t.nama_barang],
    ['Bunga bulan ke-', bulan],
    ['Metode', k.metode === 'tunai' ? 'Tunai' : 'Transfer'],
    ['Jumlah', formatRupiah(k.nominal)],
    ...(k.jatuh_tempo ? [['Jatuh tempo berikutnya', formatTanggal(k.jatuh_tempo)]] : []),
  ];

  d.body.style.cssText = 'font-family: system-ui, sans-serif; padding: 24px; color: #101828';
  d.body.append(
    el(
      'p',
      'DATA CONTOH',
      'font-size:11px;font-weight:700;letter-spacing:.08em;color:#b42318;margin:0',
    ),
    el('h1', 'KSP Cempaka', 'font-size:20px;margin:4px 0 0'),
    el('p', 'Kuitansi Pembayaran Bunga Gadai', 'margin:0 0 16px;color:#667085'),
  );
  const tabel = el('table', null, 'width:100%;border-collapse:collapse;font-size:14px');
  for (const [k1, v] of baris) {
    const tr = el('tr');
    tr.append(
      el('td', k1, 'padding:6px 0;color:#667085;border-bottom:1px solid #eee'),
      el('td', v, 'padding:6px 0;text-align:right;font-weight:600;border-bottom:1px solid #eee'),
    );
    tabel.append(tr);
  }
  d.body.append(
    tabel,
    el(
      'p',
      'Simpan kuitansi ini sebagai bukti pembayaran.',
      'font-size:12px;color:#667085;margin-top:16px',
    ),
  );
  w.focus();
  w.print();
  return true;
}
