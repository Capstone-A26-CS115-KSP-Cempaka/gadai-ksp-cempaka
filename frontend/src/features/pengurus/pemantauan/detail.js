// Pop up "Lihat detail" di Pemantauan: susunan garis waktu proses satu gadai.
// Modul murni (tanpa React / alias @) agar bisa dites dengan `npm test`.
// Data dari GET /transaksi/:kode (detail + riwayat pembayaran) dan baris GET /pemantauan.

import { tanggalPendek } from './prediksi.js';
import { sisaHari } from './kontak.js';

const METODE = { tunai: 'Tunai', transfer: 'Transfer' };

/** 'YYYY-MM-DD…' → "29 Nov 2026" (tanggal saja, tanpa zona waktu). */
export function tanggalPanjang(iso) {
  const pendek = tanggalPendek(String(iso ?? '').slice(0, 10));
  return pendek === '-' ? '-' : `${pendek} ${String(iso).slice(0, 4)}`;
}

/** 'YYYY-MM-DD' + n bulan; tanggal yang tidak ada di bulan tujuan jadi akhir bulan. */
export function tambahBulan(iso, n) {
  const [t, b, h] = iso.slice(0, 10).split('-').map(Number);
  const akhir = new Date(Date.UTC(t, b - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t, b - 1 + n, Math.min(h, akhir))).toISOString().slice(0, 10);
}

const teksBulan = (dari, sampai) => (sampai > dari ? `${dari}–${sampai}` : `${dari}`);

/** Jumlah hari dari tanggal `iso` sampai `hariIni` (keduanya 'YYYY-MM-DD…'); tidak pernah negatif. */
export function hariSejak(iso, hariIni) {
  const hari = (t) => Date.parse(`${String(t).slice(0, 10)}T00:00:00Z`);
  const n = Math.round((hari(hariIni) - hari(iso)) / 86_400_000);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/** "hari ini" / "kemarin" / "5 hari lalu". */
export const teksLamaHari = (n) => (n === 0 ? 'hari ini' : n === 1 ? 'kemarin' : `${n} hari lalu`);

/**
 * Langkah proses gadai, urut dari awal sampai yang akan datang.
 * nada: 'netral' | 'baik' | 'peringatan' | 'bahaya' | 'nanti' (warna titik di garis waktu).
 * @param {object} d data GET /transaksi/:kode
 * @param {{ batas?: number, sisa?: number }} [opsi] batas = batas_lelang_bulan,
 *   sisa = sisa hari ke jatuh tempo (dari baris Pemantauan; negatif = terlambat)
 * @returns {{ kunci: string, jenis: string, judul: string, tanggal: string|null,
 *   rinci: string, nominal: number|null, nada: string, batal?: boolean }[]}
 */
export function langkahProses(d, { batas = 4, sisa } = {}) {
  const langkah = [
    {
      kunci: 'dibuat',
      jenis: 'dibuat',
      judul: 'Gadai dibuat',
      tanggal: d.tanggal_gadai,
      rinci: [
        d.kode_pengajuan && `Dari pengajuan ${d.kode_pengajuan}`,
        d.dibuat_oleh && `dicatat ${d.dibuat_oleh}`,
      ]
        .filter(Boolean)
        .join(', '),
      nominal: d.pinjaman,
      nada: 'netral',
    },
  ];

  const bayar = [...(d.pembayaran ?? [])].sort((a, b) =>
    a.tanggal_bayar.localeCompare(b.tanggal_bayar),
  );
  for (const p of bayar) {
    const batal = p.status === 'batal';
    langkah.push({
      kunci: `bayar-${p.id}`,
      jenis: 'bayar',
      judul: `Bayar bunga bulan ${teksBulan(p.bulan_dari, p.bulan_sampai)}`,
      tanggal: p.tanggal_bayar,
      rinci: batal
        ? `Dibatalkan: ${p.alasan_batal ?? '-'}`
        : [METODE[p.metode] ?? p.metode, p.dicatat_oleh && `dicatat ${p.dicatat_oleh}`]
            .filter(Boolean)
            .join(', '),
      nominal: p.nominal,
      nada: batal ? 'netral' : 'baik',
      batal,
    });
  }

  const b = d.bukti_menunggu;
  if (b) {
    langkah.push({
      kunci: 'bukti',
      jenis: 'bukti',
      judul: 'Bukti transfer menunggu diperiksa',
      tanggal: b.diunggah_pada,
      rinci: `Bunga bulan ${teksBulan(b.bulan_dari, b.bulan_sampai)}${
        b.nama_pengirim ? `, dari ${b.nama_pengirim}` : ''
      }`,
      nominal: b.nominal_transfer,
      nada: 'peringatan',
    });
  }

  if (d.tebus) {
    langkah.push({
      kunci: 'tebus',
      jenis: 'selesai',
      judul: 'Barang ditebus',
      tanggal: d.tebus.tanggal_tebus,
      rinci: METODE[d.tebus.metode] ?? d.tebus.metode ?? '',
      nominal: d.tebus.biaya_tebus,
      nada: 'baik',
    });
  }
  // Lelang dua langkah: masuk lelang (status dilelang), lalu terjual. Data historis yang terjual
  // tidak punya tanggal masuk lelang.
  if (d.tanggal_masuk_lelang) {
    langkah.push({
      kunci: 'masuk_lelang',
      jenis: 'lelang',
      judul: 'Masuk lelang',
      tanggal: d.tanggal_masuk_lelang,
      rinci: 'Sejak ini tidak bisa dibayar atau ditebus',
      nominal: null,
      nada: 'netral',
    });
  }
  if (d.status === 'dilelang') {
    const tertunggak = d.lelang?.bulan_tertunggak ?? d.ringkasan?.bulan_tertunggak ?? 0;
    langkah.push({
      kunci: 'sekarang',
      jenis: 'sekarang',
      judul: 'Sekarang: menunggu terjual',
      tanggal: null,
      rinci: `Patokan harga hari ini, pinjaman + ${tertunggak} bulan bunga`,
      nominal: d.lelang?.kewajiban ?? null,
      nada: 'peringatan',
    });
  }
  if (d.status === 'terjual' && d.lelang) {
    langkah.push({
      kunci: 'terjual',
      jenis: 'selesai',
      judul: 'Barang terjual',
      tanggal: d.lelang.tanggal_lelang,
      rinci: 'Hasil penjualan',
      nominal: d.lelang.hasil_lelang ?? null,
      nada: 'netral',
    });
  }
  if (d.status !== 'gadai_aktif') return langkah;

  // Kondisi hari ini dan langkah berikutnya.
  const terbayar = d.ringkasan?.bulan_terbayar ?? 0;
  const tertunggak = d.ringkasan?.bulan_tertunggak ?? 0;
  const tempo = tanggalPanjang(d.jatuh_tempo);
  const hari = typeof sisa === 'number' ? `, ${sisaHari(sisa)}` : '';
  if (tertunggak >= batas) {
    langkah.push({
      kunci: 'sekarang',
      jenis: 'sekarang',
      judul: `Sekarang: melewati batas lelang, telat ${tertunggak} bulan bunga`,
      tanggal: null,
      rinci: `Belum dibayar sejak jatuh tempo ${tempo}${hari}`,
      nominal: null,
      nada: 'bahaya',
    });
  } else if (tertunggak > 0) {
    langkah.push(
      {
        kunci: 'sekarang',
        jenis: 'sekarang',
        judul: `Sekarang: telat ${tertunggak} bulan bunga`,
        tanggal: null,
        rinci: `Belum dibayar sejak jatuh tempo ${tempo}${hari}`,
        nominal: null,
        nada: 'bahaya',
      },
      {
        kunci: 'nanti',
        jenis: 'nanti',
        judul: `Melewati batas lelang pada ${tanggalPanjang(tambahBulan(d.tanggal_gadai, terbayar + batas))}`,
        tanggal: null,
        rinci: `Kalau ${batas - tertunggak} jatuh tempo berikutnya juga tidak dibayar`,
        nominal: null,
        nada: 'nanti',
      },
    );
  } else {
    langkah.push({
      kunci: 'sekarang',
      jenis: 'sekarang',
      judul: `Berikutnya: bunga bulan ${terbayar + 1}`,
      tanggal: null,
      rinci: `Jatuh tempo ${tempo}${hari}`,
      nominal: d.bunga_per_bulan ?? null,
      nada: 'nanti',
    });
  }
  return langkah;
}

/**
 * Pembayaran lama disembunyikan: hanya `maks` pembayaran terakhir yang tampil sampai dibuka.
 * @returns {{ tampil: object[], tersembunyi: number }} tersembunyi = jumlah pembayaran yang
 *   disembunyikan (tombol "Tampilkan semua" disisipkan setelah langkah pertama).
 */
export function ringkasLangkah(langkah, terbuka = false, maks = 3) {
  const bayar = langkah.filter((l) => l.jenis === 'bayar');
  const sembunyi = terbuka ? 0 : Math.max(0, bayar.length - maks);
  const lama = new Set(bayar.slice(0, sembunyi).map((l) => l.kunci));
  return { tampil: langkah.filter((l) => !lama.has(l.kunci)), tersembunyi: sembunyi };
}
