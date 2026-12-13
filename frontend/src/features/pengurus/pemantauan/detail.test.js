// Tes garis waktu pop up "Lihat detail" di Pemantauan. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hariSejak,
  langkahProses,
  ringkasLangkah,
  tambahBulan,
  tanggalPanjang,
  teksLamaHari,
} from './detail.js';

const bayar = (id, dari, sampai, tanggal, status = 'valid') => ({
  id,
  kuitansi: `KW-${id}`,
  tanggal_bayar: `${tanggal}T10:00:00+07:00`,
  bulan_dari: dari,
  bulan_sampai: sampai,
  nominal: 75000 * (sampai - dari + 1),
  metode: 'tunai',
  status,
  alasan_batal: status === 'batal' ? 'salah nominal' : null,
  dicatat_oleh: 'pengurus1',
});

const gadai = (lain = {}) => ({
  kode: 'GD-2026-00001',
  status: 'gadai_aktif',
  kode_pengajuan: 'PG-2026-00001',
  dibuat_oleh: 'pengurus1',
  pinjaman: 1500000,
  bunga_per_bulan: 75000,
  tanggal_gadai: '2026-07-10',
  jatuh_tempo: '2026-10-10',
  tebus: null,
  lelang: null,
  bukti_menunggu: null,
  ringkasan: { bulan_terbayar: 2, bulan_tertunggak: 2 },
  pembayaran: [bayar(2, 2, 2, '2026-09-09'), bayar(1, 1, 1, '2026-08-09')],
  ...lain,
});

test('tanggalPanjang dan tambahBulan', () => {
  assert.equal(tanggalPanjang('2026-12-03T10:00:00+07:00'), '3 Des 2026');
  assert.equal(tanggalPanjang(null), '-');
  assert.equal(tambahBulan('2026-01-31', 1), '2026-02-28');
  assert.equal(tambahBulan('2026-07-10', 6), '2027-01-10');
});

test('urut dari gadai dibuat, pembayaran lama dulu, lalu kondisi sekarang dan berikutnya', () => {
  const l = langkahProses(gadai(), { batas: 4, sisa: -64 });
  assert.deepEqual(
    l.map((x) => x.kunci),
    ['dibuat', 'bayar-1', 'bayar-2', 'sekarang', 'nanti'],
  );
  assert.equal(l[0].rinci, 'Dari pengajuan PG-2026-00001, dicatat pengurus1');
  assert.equal(l[1].judul, 'Bayar bunga bulan 1');
  assert.equal(l[3].judul, 'Sekarang: telat 2 bulan bunga');
  assert.equal(l[3].rinci, 'Belum dibayar sejak jatuh tempo 10 Okt 2026, terlambat 64 hari');
  // terbayar 2 + batas 4 → jatuh tempo bulan ke-6 dari 10 Jul.
  assert.equal(l[4].judul, 'Melewati batas lelang pada 10 Jan 2027');
  assert.equal(l[4].rinci, 'Kalau 2 jatuh tempo berikutnya juga tidak dibayar');
});

test('pembayaran batal tetap tampil (dicoret), bukti menunggu ikut tercatat', () => {
  const l = langkahProses(
    gadai({
      pembayaran: [bayar(1, 1, 2, '2026-08-09', 'batal')],
      bukti_menunggu: {
        bulan_dari: 1,
        bulan_sampai: 1,
        nominal_transfer: 75000,
        nama_pengirim: 'Siti',
        diunggah_pada: '2026-10-12T08:00:00+07:00',
      },
    }),
  );
  const b = l.find((x) => x.kunci === 'bayar-1');
  assert.equal(b.batal, true);
  assert.equal(b.judul, 'Bayar bunga bulan 1–2');
  assert.equal(b.rinci, 'Dibatalkan: salah nominal');
  assert.equal(l.find((x) => x.kunci === 'bukti').rinci, 'Bunga bulan 1, dari Siti');
});

test('lancar: langkah terakhir = bunga bulan berikutnya; siap lelang tanpa langkah "nanti"', () => {
  const lancar = langkahProses(gadai({ ringkasan: { bulan_terbayar: 2, bulan_tertunggak: 0 } }), {
    sisa: 5,
  });
  const akhir = lancar.at(-1);
  assert.equal(akhir.judul, 'Berikutnya: bunga bulan 3');
  assert.equal(akhir.rinci, 'Jatuh tempo 10 Okt 2026, 5 hari lagi');
  assert.equal(akhir.nominal, 75000);

  const lelang = langkahProses(gadai({ ringkasan: { bulan_terbayar: 0, bulan_tertunggak: 4 } }));
  assert.equal(lelang.at(-1).judul, 'Sekarang: melewati batas lelang, telat 4 bulan bunga');
  assert.equal(
    lelang.some((x) => x.kunci === 'nanti'),
    false,
  );
});

test('ringkasLangkah menyembunyikan pembayaran lama, 3 terakhir tetap tampil', () => {
  const banyak = gadai({
    pembayaran: [1, 2, 3, 4, 5].map((i) => bayar(i, i, i, `2026-0${i + 1}-09`)),
    ringkasan: { bulan_terbayar: 5, bulan_tertunggak: 0 },
  });
  const l = langkahProses(banyak);
  const r = ringkasLangkah(l);
  assert.equal(r.tersembunyi, 2);
  assert.deepEqual(
    r.tampil.map((x) => x.kunci),
    ['dibuat', 'bayar-3', 'bayar-4', 'bayar-5', 'sekarang'],
  );
  assert.equal(ringkasLangkah(l, true).tersembunyi, 0);
  assert.equal(ringkasLangkah(l, true).tampil.length, l.length);
});

test('hariSejak dan teksLamaHari', () => {
  assert.equal(hariSejak('2026-12-10', '2026-12-13'), 3);
  assert.equal(hariSejak('2026-12-13T10:00:00+07:00', '2026-12-13'), 0);
  assert.equal(hariSejak('2026-12-20', '2026-12-13'), 0); // tidak negatif
  assert.equal(hariSejak(null, '2026-12-13'), 0);
  assert.deepEqual([0, 1, 5].map(teksLamaHari), ['hari ini', 'kemarin', '5 hari lalu']);
});

test('dilelang: masuk lelang lalu menunggu terjual + patokan harga hari ini, tanpa langkah berikutnya', () => {
  const l = langkahProses(
    gadai({
      status: 'dilelang',
      tanggal_masuk_lelang: '2026-12-11T10:00:00+07:00',
      lelang: { bulan_tertunggak: 5, kewajiban: 1875000, hasil_lelang: null },
    }),
  );
  assert.deepEqual(
    l.slice(-2).map((x) => [x.judul, x.nominal, x.nada]),
    [
      ['Masuk lelang', null, 'netral'],
      ['Sekarang: menunggu terjual', 1875000, 'peringatan'],
    ],
  );
  assert.match(l.at(-1).rinci, /pinjaman \+ 5 bulan bunga/);
});

test('terjual: masuk lelang lalu barang terjual + hasil; data historis tanpa tanggal masuk', () => {
  const lelang = { tanggal_lelang: '2026-12-20T00:00:00+07:00', hasil_lelang: 2000000 };
  const baru = langkahProses(
    gadai({ status: 'terjual', tanggal_masuk_lelang: '2026-12-11T10:00:00+07:00', lelang }),
  );
  assert.deepEqual(
    baru.slice(-2).map((x) => [x.judul, x.tanggal, x.nominal]),
    [
      ['Masuk lelang', '2026-12-11T10:00:00+07:00', null],
      ['Barang terjual', '2026-12-20T00:00:00+07:00', 2000000],
    ],
  );
  const lama = langkahProses(gadai({ status: 'terjual', tanggal_masuk_lelang: null, lelang }));
  assert.equal(lama.at(-1).judul, 'Barang terjual');
  assert.ok(!lama.some((x) => x.kunci === 'masuk_lelang'));
});
