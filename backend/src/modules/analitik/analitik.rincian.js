import { jatuhTempo, tambahBulan } from '../../utils/hitung.js';
import {
  HARI,
  MINIMAL_ANGGOTA_WILAYAH,
  TANPA_KECAMATAN,
  aktivitas,
  awalHari,
  bulat2,
  gadaiAktifPada,
  infoPeriode,
  jumlah,
  kecamatan,
  kelompokPinjaman,
  kelompokTelat,
  kunciHari,
  pendapatanBunga,
  persen,
  rfmPerAnggota,
  selesai,
  transaksiHarian,
} from './analitik.hitung.js';

/**
 * Rincian (drill-down) tiap grafik dasbor Pemilik: baris di balik grafik, tersaring oleh batang
 * yang diklik, beserta ringkasan untuk tiga kotak di pop-up. Rumus murni tanpa basis data;
 * pemotongan halaman dan data pribadi (nama, telepon, nama barang) ditambahkan di service.
 * Modul: analitik · Penanggung jawab: Dennis
 */

const HARI_MS = 24 * 60 * 60 * 1000;
const URUT_HARI = [1, 2, 3, 4, 5, 6, 0];

/** Baris gadai aktif: hari telat dan sisa hari sebelum boleh dilelang (batas_lelang_bulan). */
function barisGadai(t, akhir, batasLelang) {
  const batas = tambahBulan(new Date(awalHari(t.gadai)), t.bulanTerbayar + batasLelang);
  return {
    kode: t.kode,
    anggota: t.anggota,
    jenis: t.jenis,
    pinjaman: t.pinjaman,
    kelompok: kelompokPinjaman(t.pinjaman),
    tanggal_gadai: kunciHari(t.gadai),
    hari_telat: t.hariTelat,
    hari_ke_lelang: Math.max(0, Math.round((batas - akhir) / HARI_MS)),
    status: t.menunggak ? 'menunggak' : 'lancar',
  };
}

const ringkasMenunggak = (baris, aktif) => ({
  gadai_aktif: aktif,
  menunggak: baris.length,
  pokok: jumlah(baris, (b) => b.pinjaman),
  telat_30: baris.filter((b) => b.hari_telat > 30).length,
  telat_60: baris.filter((b) => b.hari_telat > 60).length,
});

const ringkasAktif = (baris, semua) => ({
  gadai_aktif: baris.length,
  pinjaman: jumlah(baris, (b) => b.pinjaman),
  pinjaman_semua: jumlah(semua, (b) => b.pinjaman),
  menunggak: baris.filter((b) => b.status === 'menunggak').length,
});

const RINCIAN = {
  /** Gadai menunggak per akhir periode (atau akhir bulan yang diklik), paling lama telat dulu. */
  tunggakan({ transaksi, pembayaran }, p, { tampilan, filter, batasLelang }) {
    const b = (tampilan === 'bulan' && p.bulan.find((x) => x.bulan === filter)) || p.bulan.at(-1);
    const aktif = gadaiAktifPada(transaksi, pembayaran, b)
      .filter((t) => tampilan === 'bulan' || !filter || t.jenis === filter)
      .map((t) => barisGadai(t, b.akhir, batasLelang));
    const baris = aktif.filter((t) => t.status === 'menunggak');
    baris.sort((x, y) => y.hari_telat - x.hari_telat);
    return { baris, ringkas: { ...ringkasMenunggak(baris, aktif.length), per: b.bulan } };
  },

  'lama-tunggakan'({ transaksi, pembayaran }, p, { filter, batasLelang }) {
    const aktif = gadaiAktifPada(transaksi, pembayaran, p).map((t) =>
      barisGadai(t, p.akhir, batasLelang),
    );
    const menunggak = aktif.filter((t) => t.status === 'menunggak');
    const baris = menunggak.filter((t) => !filter || kelompokTelat(t.hari_telat) === filter);
    baris.sort((x, y) => y.hari_telat - x.hari_telat);
    return {
      baris,
      ringkas: { ...ringkasMenunggak(baris, aktif.length), menunggak_semua: menunggak.length },
    };
  },

  /** Isi gudang: urut jenis terbanyak, lalu pokok terbesar. */
  'jenis-barang'({ transaksi, pembayaran }, p, { filter, batasLelang }) {
    const semua = gadaiAktifPada(transaksi, pembayaran, p).map((t) =>
      barisGadai(t, p.akhir, batasLelang),
    );
    const per = new Map();
    for (const t of semua) per.set(t.jenis, (per.get(t.jenis) ?? 0) + 1);
    const baris = semua.filter((t) => !filter || t.jenis === filter);
    baris.sort((x, y) => per.get(y.jenis) - per.get(x.jenis) || y.pinjaman - x.pinjaman);
    return { baris, ringkas: ringkasAktif(baris, semua) };
  },

  binning({ transaksi, pembayaran }, p, { filter, batasLelang }) {
    const semua = gadaiAktifPada(transaksi, pembayaran, p).map((t) =>
      barisGadai(t, p.akhir, batasLelang),
    );
    const baris = semua.filter((t) => !filter || t.kelompok === filter);
    baris.sort((x, y) => y.pinjaman - x.pinjaman);
    const uang = new Map();
    for (const t of semua) uang.set(t.kelompok, (uang.get(t.kelompok) ?? 0) + t.pinjaman);
    const [kelompok, nilai] = [...uang].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    const total = jumlah(semua, (t) => t.pinjaman);
    return {
      baris,
      ringkas: {
        ...ringkasAktif(baris, semua),
        terbesar: kelompok && { kelompok, persen: persen(nilai, total) },
      },
    };
  },

  /** Gadai selesai yang berakhir lelang dalam periode, tanggal lelang terbaru dulu. */
  penyelesaian({ transaksi }, p, { tampilan, filter }) {
    const dari = p.bulan[0].awal;
    const semua = transaksi.filter((t) => {
      const s = selesai(t);
      return s && s >= dari && s < p.sebelum;
    });
    const cocok = (t) =>
      !filter || (tampilan === 'pinjaman' ? kelompokPinjaman(t.pinjaman) : t.jenis) === filter;
    const tersaring = semua.filter(cocok);
    const baris = tersaring
      .filter((t) => !t.tebus)
      .sort((x, y) => y.lelang - x.lelang)
      .map((t) => ({
        kode: t.kode,
        anggota: t.anggota,
        jenis: t.jenis,
        pinjaman: t.pinjaman,
        kelompok: kelompokPinjaman(t.pinjaman),
        tanggal_lelang: kunciHari(t.lelang),
      }));
    return {
      baris,
      ringkas: {
        selesai: tersaring.length,
        ditebus: tersaring.length - baris.length,
        dilelang: baris.length,
      },
    };
  },

  /** Kecamatan yang tampil di grafik: gadai menunggak (paling lama telat) lalu yang dilelang. */
  wilayah({ transaksi, pembayaran, anggota }, p, { filter, batasLelang }) {
    const kec = new Map(anggota.map((a) => [a.anggota, kecamatan(a.alamat)]));
    const namaKec = (t) => kec.get(t.anggota) ?? TANPA_KECAMATAN;
    const semua = transaksi.filter((t) => t.gadai < p.sebelum);
    const anggotaPer = new Map();
    for (const t of semua) {
      if (!anggotaPer.has(namaKec(t))) anggotaPer.set(namaKec(t), new Set());
      anggotaPer.get(namaKec(t)).add(t.anggota);
    }
    const tampil = (t) =>
      anggotaPer.get(namaKec(t)).size >= MINIMAL_ANGGOTA_WILAYAH &&
      (!filter || namaKec(t) === filter);
    const dipilih = semua.filter(tampil);
    const aktif = gadaiAktifPada(dipilih, pembayaran, p).map((t) =>
      barisGadai(t, p.akhir, batasLelang),
    );
    const sudah = dipilih.filter((t) => selesai(t) && selesai(t) < p.sebelum);
    const dilelang = sudah
      .filter((t) => !t.tebus)
      .sort((x, y) => y.lelang - x.lelang)
      .map((t) => ({
        kode: t.kode,
        anggota: t.anggota,
        jenis: t.jenis,
        pinjaman: t.pinjaman,
        tanggal_lelang: kunciHari(t.lelang),
        status: 'dilelang',
      }));
    const menunggak = aktif.filter((t) => t.status === 'menunggak');
    menunggak.sort((x, y) => y.hari_telat - x.hari_telat);
    return {
      baris: [...menunggak, ...dilelang],
      ringkas: {
        gadai_aktif: aktif.length,
        menunggak: menunggak.length,
        selesai: sudah.length,
        dilelang: dilelang.length,
      },
    };
  },

  /** Anggota per segmen, urut total pinjaman terbesar. */
  rfm({ transaksi }, p, { filter }) {
    const { perAnggota } = rfmPerAnggota(transaksi, p);
    const baris = perAnggota
      .filter((a) => !filter || a.segmen === filter)
      .sort((x, y) => y.monetary - x.monetary)
      .map((a) => ({
        anggota: a.anggota,
        segmen: a.segmen,
        jumlah_gadai: a.frequency,
        total_pinjaman: a.monetary,
        gadai_aktif: a.aktif,
        gadai_terakhir: kunciHari(a.terakhir),
      }));
    const total = jumlah(perAnggota, (a) => a.monetary);
    const segmen = (nama) => {
      const s = perAnggota.filter((a) => a.segmen === nama);
      return {
        anggota: s.length,
        persen_pinjaman: persen(
          jumlah(s, (a) => a.monetary),
          total,
        ),
      };
    };
    return {
      baris,
      ringkas: {
        anggota: baris.length,
        anggota_semua: perAnggota.length,
        pinjaman: jumlah(baris, (a) => a.total_pinjaman),
        persen_pinjaman: persen(
          jumlah(baris, (a) => a.total_pinjaman),
          total,
        ),
        gadai_aktif: jumlah(baris, (a) => a.gadai_aktif),
        aktif_tinggi: segmen('Aktif Bernilai Tinggi'),
        pasif_tinggi: segmen('Pasif Bernilai Tinggi'),
      },
    };
  },

  /** Rata-rata transaksi per sesi dua jam tiap hari loket buka; beban = rasio ke rata-rata sesi. */
  'transaksi-harian'(data, p, { filter }) {
    const hari = transaksiHarian(data, p);
    const buka = new Map(hari.per_hari.map((h) => [h.hari, h.hari_buka]));
    const sesi = new Map();
    for (const a of aktivitas(data, p.bulan[0].awal, p.sebelum)) {
      const h = a.waktu.getUTCDay();
      const jam = Math.floor(a.waktu.getUTCHours() / 2) * 2;
      const k = `${URUT_HARI.indexOf(h)}|${String(jam).padStart(2, '0')}`;
      if (!sesi.has(k))
        sesi.set(k, { hari: HARI[h], jam, bayar_bunga: 0, gadai_baru: 0, tebus: 0, total: 0 });
      const s = sesi.get(k);
      s[a.jenis] += 1;
      s.total += 1;
    }
    const semua = [...sesi]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, s]) => {
        const n = buka.get(s.hari) || 1;
        const pad = (j) => `${String(j).padStart(2, '0')}.00`;
        return {
          hari: s.hari,
          sesi: `${pad(s.jam)}–${pad(s.jam + 2)}`,
          rata: bulat2(s.total / n),
          bayar_bunga: bulat2(s.bayar_bunga / n),
          gadai_baru: bulat2(s.gadai_baru / n),
          tebus: bulat2(s.tebus / n),
        };
      });
    const rataSesi = semua.length ? bulat2(jumlah(semua, (s) => s.rata) / semua.length) : null;
    const baris = semua
      .filter((s) => !filter || s.hari === filter)
      .map((s) => ({ ...s, beban: bulat2(s.rata / rataSesi) }));
    const urut = [...baris].sort((a, b) => b.rata - a.rata);
    const h = filter && hari.per_hari.find((x) => x.hari === filter);
    const nilaiHari = (nama) => hari.per_hari.find((x) => x.hari === nama)?.total ?? null;
    return {
      baris,
      ringkas: {
        rata_hari: h ? h.total : bulat2(hari.total_transaksi / (hari.hari_buka || 1)),
        hari_buka: h ? h.hari_buka : hari.hari_buka,
        rata_sesi: rataSesi,
        tersibuk: filter
          ? urut[0] && { nama: urut[0].sesi, rata: urut[0].rata }
          : hari.tersibuk && { nama: hari.tersibuk, rata: nilaiHari(hari.tersibuk) },
        tersepi: filter
          ? urut.at(-1) && { nama: urut.at(-1).sesi, rata: urut.at(-1).rata }
          : hari.tersepi && { nama: hari.tersepi, rata: nilaiHari(hari.tersepi) },
      },
    };
  },

  /** Pendapatan bunga per minggu (1–7, 8–14, 15–21, 22–akhir bulan), minggu terbaru dulu. */
  'pendapatan-bunga'(data, p, { filter }) {
    const minggu = new Map();
    for (const a of aktivitas(data, p.bulan[0].awal, p.sebelum)) {
      if (a.jenis === 'gadai_baru') continue;
      const bulan = kunciHari(a.waktu).slice(0, 7);
      const m = Math.min(4, Math.ceil(a.waktu.getUTCDate() / 7));
      const k = `${bulan}|${m}`;
      if (!minggu.has(k)) {
        const akhirBulan = new Date(
          Date.UTC(a.waktu.getUTCFullYear(), a.waktu.getUTCMonth() + 1, 0),
        ).getUTCDate();
        minggu.set(k, {
          bulan,
          minggu: m,
          dari: (m - 1) * 7 + 1,
          sampai: m === 4 ? akhirBulan : m * 7,
          bayar_bunga: 0,
          bunga_tebus: 0,
          total: 0,
          transaksi: 0,
        });
      }
      const w = minggu.get(k);
      w[a.jenis === 'tebus' ? 'bunga_tebus' : 'bayar_bunga'] += a.bunga;
      w.total += a.bunga;
      w.transaksi += 1;
    }
    const baris = [...minggu]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([, w]) => w)
      .filter((w) => !filter || w.bulan === filter);
    const bulanan = pendapatanBunga(data, p);
    return {
      baris,
      ringkas: {
        total: jumlah(baris, (w) => w.total),
        bayar_bunga: jumlah(baris, (w) => w.bayar_bunga),
        bunga_tebus: jumlah(baris, (w) => w.bunga_tebus),
        rata_rata: bulanan.rata_rata,
        bulan_lengkap: bulanan.per_bulan.length - (p.sementara ? 1 : 0),
        tertinggi: bulanan.tertinggi,
      },
    };
  },
};

/** Bagian yang punya rincian; snapshot = dihitung per akhir bulan_akhir saja. */
export const BAGIAN_RINCIAN = {
  tunggakan: { bulan: 6 },
  'transaksi-harian': { bulan: 6 },
  'pendapatan-bunga': { bulan: 12 },
  'jenis-barang': { bulan: 1, snapshot: true },
  penyelesaian: { bulan: 6 },
  binning: { bulan: 1, snapshot: true },
  'lama-tunggakan': { bulan: 1, snapshot: true },
  rfm: { bulan: 1, snapshot: true },
  wilayah: { bulan: 1, snapshot: true, anggota: true },
};

/**
 * Semua baris rincian satu grafik (sudah tersaring dan terurut) dan ringkasannya.
 * @param {keyof BAGIAN_RINCIAN} bagian
 * @param {{ tampilan?: string, filter?: string, batasLelang: number }} pilihan
 */
export function rincian(bagian, data, p, pilihan) {
  return { periode: infoPeriode(p), ...RINCIAN[bagian](data, p, pilihan) };
}

/**
 * Anggota yang pernah telat > 30 hari di gadai lain (selain `kode`) sebelum batas periode:
 * gadai yang dilelang, ditebus setelah telat > 30 hari, atau masih aktif dan telat > 30 hari.
 * @param {Array<{ kode, anggota }>} baris baris satu halaman
 * @returns {Set<string>} kode gadai yang anggotanya pernah telat
 */
export function pernahTelat({ transaksi, pembayaran }, p, baris) {
  const perKode = new Map();
  for (const b of pembayaran) {
    if (!perKode.has(b.kode)) perKode.set(b.kode, []);
    perKode.get(b.kode).push(b);
  }
  const telatLama = (t) => {
    const s = selesai(t);
    if (s && s < p.sebelum && !t.tebus) return true;
    const saat = s && s < p.sebelum ? s : p.akhir;
    const terbayar = Math.max(
      0,
      ...(perKode.get(t.kode) ?? []).filter((b) => b.bayar < saat).map((b) => b.bulanSampai),
    );
    return saat - jatuhTempo(new Date(awalHari(t.gadai)), terbayar) > 30 * HARI_MS;
  };
  const hasil = new Set();
  for (const r of baris) {
    if (
      transaksi.some(
        (t) => t.anggota === r.anggota && t.kode !== r.kode && t.gadai < p.sebelum && telatLama(t),
      )
    )
      hasil.add(r.kode);
  }
  return hasil;
}
