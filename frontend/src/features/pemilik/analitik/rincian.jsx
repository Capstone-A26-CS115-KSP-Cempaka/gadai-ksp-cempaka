import { cn } from '@/lib/utils';
import {
  angka,
  bulanPendek,
  juta,
  namaBulan,
  nominal,
  persen,
  rentangBulan,
  rupiah,
  tanggalPendek,
} from './format';
import { Dua, Lencana, Telepon } from './SelRincian';

/**
 * Isi panel kanan pop-up drill-down per grafik (Figma 727:1519 & 733:1478): judul grafik kiri,
 * nama filter, tiga kotak ringkas, satu kalimat keterangan, dan kolom tabel. Data dari
 * GET /analitik/rincian/:bagian (lihat backend analitik.rincian.js).
 * `kotak(r, { d, filter })` → [{ label, nilai, sub, nada? }]; nada = 'baik' | 'jelek' | 'waspada'.
 * Modul: pemilik/analitik · Penanggung jawab: Dennis
 */

const pct = (a, b) => (b ? persen((a / b) * 100) : '-');
const periodeTeks = (d) => rentangBulan(d.periode.dari, d.periode.sampai);
const perTanggal = (d) => `per ${tanggalPendek(d.periode.batas)}`;

// ---------- kolom bersama ----------

const kolAnggota = {
  judul: 'Anggota & Wilayah',
  isi: (b) => (
    <div>
      <p className="font-semibold text-[#101828]">
        {b.nama ?? '-'}
        {b.pernah_telat && <Lencana>Pernah telat</Lencana>}
      </p>
      <p className="text-xs text-muted-foreground">{b.kecamatan ?? '-'}</p>
    </div>
  ),
};
const kolBarang = (bawah) => ({
  judul: 'Barang Jaminan',
  isi: (b) => <Dua atas={b.nama_barang ?? '-'} bawah={bawah(b)} />,
});
const kolPokok = (bawah) => ({
  judul: 'Pokok',
  kanan: true,
  isi: (b) => (
    <Dua atas={rupiah(b.pinjaman)} bawah={bawah?.(b)} tebal className="whitespace-nowrap" />
  ),
});
const kolTelepon = { judul: 'Telepon', isi: (b) => <Telepon nomor={b.nomor_telepon} /> };
const kolTelat = {
  judul: 'Keterlambatan',
  isi: (b) => (
    <div className="whitespace-nowrap">
      <p className={cn('font-semibold', b.hari_telat > 30 ? 'text-[#B42318]' : 'text-[#B54708]')}>
        Telat {angka(b.hari_telat)} hari
      </p>
      <p className="text-xs text-muted-foreground">
        {b.hari_ke_lelang ? `${angka(b.hari_ke_lelang)} hari ke lelang` : 'Sudah bisa dilelang'}
      </p>
    </div>
  ),
};
const kolStatus = {
  judul: 'Status',
  isi: (b) => (
    <div className="whitespace-nowrap">
      <p
        className={cn(
          'font-semibold',
          b.status === 'menunggak' ? 'text-[#B42318]' : 'text-[#067647]',
        )}
      >
        {b.status === 'menunggak' ? 'Menunggak' : 'Lancar'}
      </p>
      <p className="text-xs text-muted-foreground">gadai {tanggalPendek(b.tanggal_gadai)}</p>
    </div>
  ),
};

const jenisKode = (b) => `${b.jenis} · ${b.kode}`;
const KET_TELAT =
  'Urut paling lama telat. "Pernah telat" = punya riwayat telat > 30 hari sebelumnya.';
const KOLOM_TELAT = [kolAnggota, kolBarang(jenisKode), kolPokok(), kolTelat, kolTelepon];

const BEBAN = [
  [1.5, 'Sangat padat', 'text-[#B42318]'],
  [1.15, 'Padat', 'text-[#B54708]'],
  [0.6, 'Normal', 'text-[#101828]'],
  [0, 'Sepi', 'text-muted-foreground'],
];

// ---------- per grafik ----------

export const RINCIAN = {
  tunggakan: {
    judulGrafik: (t) =>
      t === 'bulan' ? 'Persen menunggak per akhir bulan' : 'Persen menunggak per jenis',
    namaFilter: (f, t) => (t === 'bulan' ? namaBulan(f) : f),
    satuan: 'gadai',
    keterangan: () => KET_TELAT,
    kotak: (r, { filter }) => [
      {
        label: 'Gadai menunggak',
        nilai: `${angka(r.menunggak)} dari ${angka(r.gadai_aktif)}`,
        sub: `${pct(r.menunggak, r.gadai_aktif)} dari gadai aktif per akhir ${namaBulan(r.per)}`,
        nada: filter ? 'jelek' : undefined,
      },
      {
        label: 'Total pokok',
        nilai: juta(r.pokok, 1),
        sub: `dari ${angka(r.menunggak)} gadai yang menunggak`,
      },
      {
        label: 'Telat > 30 hari',
        nilai: `${angka(r.telat_30)} gadai`,
        sub: `${angka(r.telat_60)} di antaranya > 60 hari`,
      },
    ],
    kolom: KOLOM_TELAT,
  },

  'lama-tunggakan': {
    judulGrafik: () => 'Jumlah gadai menurut lama telat',
    satuan: 'gadai',
    keterangan: () => KET_TELAT,
    kotak: (r) => [
      {
        label: 'Gadai menunggak',
        nilai: angka(r.menunggak),
        sub: `${pct(r.menunggak, r.gadai_aktif)} dari ${angka(r.gadai_aktif)} gadai aktif`,
      },
      {
        label: 'Telat > 30 hari',
        nilai: angka(r.telat_30),
        sub: `${pct(r.telat_30, r.menunggak)} dari gadai menunggak`,
        nada: 'jelek',
      },
      {
        label: 'Telat > 60 hari',
        nilai: angka(r.telat_60),
        sub: 'mendekati batas lelang',
        nada: 'jelek',
      },
    ],
    kolom: KOLOM_TELAT,
  },

  'jenis-barang': {
    judulGrafik: () => 'Jumlah barang per jenis',
    satuan: 'gadai',
    keterangan: () => 'Urut jenis terbanyak, lalu pokok terbesar.',
    kotak: (r, { d }) => [
      { label: 'Gadai aktif', nilai: `${angka(r.gadai_aktif)} unit`, sub: perTanggal(d) },
      {
        label: 'Pinjaman beredar',
        nilai: nominal(r.pinjaman),
        sub: `dari ${angka(r.gadai_aktif)} gadai aktif`,
      },
      {
        label: 'Menunggak',
        nilai: `${angka(r.menunggak)} unit`,
        sub: `${pct(r.menunggak, r.gadai_aktif)} dari gadai aktif`,
        nada: 'waspada',
      },
    ],
    kolom: [kolBarang(jenisKode), kolAnggota, kolPokok(), kolStatus, kolTelepon],
  },

  binning: {
    judulGrafik: () => 'Porsi transaksi vs porsi pinjaman',
    namaFilter: (f) => `Pinjaman ${f}`,
    satuan: 'gadai',
    keterangan: () => 'Gadai aktif, urut pokok terbesar.',
    kotak: (r, { d, filter }) => [
      { label: 'Gadai aktif', nilai: angka(r.gadai_aktif), sub: perTanggal(d) },
      {
        label: 'Pinjaman beredar',
        nilai: nominal(r.pinjaman),
        sub: filter ? `${pct(r.pinjaman, r.pinjaman_semua)} dari semua kelompok` : 'semua kelompok',
      },
      filter
        ? {
            label: 'Menunggak',
            nilai: angka(r.menunggak),
            sub: `${pct(r.menunggak, r.gadai_aktif)} dari gadai aktif`,
            nada: 'waspada',
          }
        : {
            label: 'Porsi uang terbesar',
            nilai: r.terbesar?.kelompok ?? '-',
            sub: `${persen(r.terbesar?.persen)} dari pinjaman beredar`,
          },
    ],
    kolom: [
      kolAnggota,
      kolBarang((b) => b.jenis),
      kolPokok((b) => b.kelompok),
      kolStatus,
      kolTelepon,
    ],
  },

  penyelesaian: {
    judulGrafik: () => 'Persen dilelang',
    namaFilter: (f, t) => (t === 'pinjaman' ? `Pinjaman ${f}` : f),
    satuan: 'gadai',
    keterangan: () => 'Gadai yang berakhir lelang, urut tanggal lelang terbaru.',
    kotak: (r, { d }) => [
      { label: 'Gadai selesai', nilai: angka(r.selesai), sub: periodeTeks(d) },
      {
        label: 'Ditebus',
        nilai: angka(r.ditebus),
        sub: `${pct(r.ditebus, r.selesai)} dari gadai selesai`,
        nada: 'baik',
      },
      {
        label: 'Dilelang',
        nilai: angka(r.dilelang),
        sub: `${pct(r.dilelang, r.selesai)} dari gadai selesai`,
        nada: 'jelek',
      },
    ],
    kolom: [
      kolAnggota,
      kolBarang((b) => `${b.jenis} · ${b.kelompok}`),
      kolPokok((b) => b.taksiran != null && `taksiran ${juta(b.taksiran, 1)}`),
      {
        judul: 'Tanggal lelang',
        isi: (b) => <span className="whitespace-nowrap">{tanggalPendek(b.tanggal_lelang)}</span>,
      },
      kolTelepon,
    ],
  },

  wilayah: {
    judulGrafik: () => 'Persen menunggak dan dilelang',
    namaFilter: (f) => `Kec. ${f}`,
    satuan: 'gadai',
    keterangan: () =>
      'Urut paling lama telat. "Pernah telat" = punya riwayat telat > 30 hari sebelumnya.',
    kotak: (r, { d, filter }) => {
      const k = d.kecamatan.find((x) => x.kecamatan === filter);
      const atas = k ?? [...d.kecamatan].sort((x, y) => y.persen_menunggak - x.persen_menunggak)[0];
      return [
        k
          ? {
              label: 'Menunggak',
              nilai: persen(k.persen_menunggak),
              sub: `${angka(k.menunggak)} dari ${angka(k.gadai_aktif)} gadai aktif`,
              nada: 'waspada',
            }
          : {
              label: 'Rata-rata menunggak',
              nilai: persen(d.rata_menunggak_persen),
              sub: 'dari semua kecamatan',
            },
        k
          ? {
              label: 'Dilelang',
              nilai: persen(k.persen_dilelang),
              sub: `${angka(k.dilelang)} dari ${angka(k.selesai)} gadai selesai`,
              nada: 'jelek',
            }
          : {
              label: 'Rata-rata dilelang',
              nilai: persen(d.rata_dilelang_persen),
              sub: 'dari gadai selesai',
            },
        {
          label: k ? 'Dibanding rata-rata' : 'Paling tinggi',
          nilai: k
            ? `${angka(Math.round((k.persen_menunggak / (d.rata_menunggak_persen || 1)) * 2) / 2, 1)}×`
            : (atas?.kecamatan ?? '-'),
          sub: atas
            ? `menunggak ${persen(atas.persen_menunggak)}, dilelang ${persen(atas.persen_dilelang)}`
            : '',
          nada: 'jelek',
        },
      ];
    },
    kolom: [kolAnggota, kolBarang(jenisKode), kolPokok(), kolTelat, kolTelepon],
  },

  rfm: {
    judulGrafik: () => 'Porsi anggota vs porsi pinjaman',
    satuan: 'anggota',
    keterangan: () => 'Urut total pinjaman terbesar.',
    kotak: (r, { d, filter }) =>
      filter
        ? [
            {
              label: 'Anggota',
              nilai: angka(r.anggota),
              sub: `${pct(r.anggota, r.anggota_semua)} dari semua anggota`,
            },
            {
              label: 'Total pinjaman',
              nilai: nominal(r.pinjaman),
              sub: `${persen(r.persen_pinjaman)} dari total pinjaman`,
            },
            { label: 'Gadai aktif', nilai: angka(r.gadai_aktif), sub: 'masih berjalan' },
          ]
        : [
            {
              label: 'Anggota',
              nilai: angka(r.anggota),
              sub: `punya gadai s.d. ${tanggalPendek(d.periode.batas)}`,
            },
            {
              label: 'Aktif Bernilai Tinggi',
              nilai: angka(r.aktif_tinggi.anggota),
              sub: `memegang ${persen(r.aktif_tinggi.persen_pinjaman)} total pinjaman`,
              nada: 'baik',
            },
            {
              label: 'Pasif Bernilai Tinggi',
              nilai: angka(r.pasif_tinggi.anggota),
              sub: `${persen(r.pasif_tinggi.persen_pinjaman)} dari total pinjaman`,
              nada: 'waspada',
            },
          ],
    kolom: [
      {
        judul: 'Anggota',
        isi: (b) => <Dua atas={b.nama ?? '-'} bawah={`${angka(b.jumlah_gadai)} gadai`} tebal />,
      },
      {
        judul: 'Segmen & Wilayah',
        isi: (b) => (
          <div>
            <p
              className={cn(
                'font-semibold whitespace-nowrap',
                b.segmen.startsWith('Aktif') ? 'text-[#067647]' : 'text-[#B54708]',
              )}
            >
              {b.segmen}
            </p>
            <p className="text-xs text-muted-foreground">{b.kecamatan ?? '-'}</p>
          </div>
        ),
      },
      {
        judul: 'Total pinjaman',
        kanan: true,
        isi: (b) => (
          <span className="font-semibold whitespace-nowrap">{rupiah(b.total_pinjaman)}</span>
        ),
      },
      {
        judul: 'Gadai terakhir',
        isi: (b) => <span className="whitespace-nowrap">{tanggalPendek(b.gadai_terakhir)}</span>,
      },
      kolTelepon,
    ],
  },

  'transaksi-harian': {
    judulGrafik: () => 'Rata-rata transaksi per hari',
    satuan: 'sesi',
    keterangan: (r) =>
      `Rata-rata transaksi per sesi dua jam. Beban dibanding rata-rata semua sesi (${angka(r.rata_sesi, 1)} transaksi).`,
    kotak: (r, { d, filter }) => [
      {
        label: filter ? `Rata-rata hari ${filter}` : 'Rata-rata per hari buka',
        nilai: angka(r.rata_hari, 1),
        sub: `transaksi, ${angka(r.hari_buka)} hari buka ${periodeTeks(d)}`,
      },
      {
        label: filter ? 'Sesi tersibuk' : 'Hari tersibuk',
        nilai: r.tersibuk?.nama ?? '-',
        sub: `${angka(r.tersibuk?.rata, 1)} transaksi per ${filter ? 'sesi' : 'hari'}`,
      },
      {
        label: filter ? 'Sesi tersepi' : 'Hari tersepi',
        nilai: r.tersepi?.nama ?? '-',
        sub: `${angka(r.tersepi?.rata, 1)} transaksi per ${filter ? 'sesi' : 'hari'}`,
      },
    ],
    kolom: [
      { judul: 'Hari & Jam', isi: (b) => <Dua atas={b.hari} bawah={b.sesi} tebal /> },
      { judul: 'Rata-rata', kanan: true, isi: (b) => <b>{angka(b.rata, 1)}</b> },
      { judul: 'Bayar bunga', kanan: true, isi: (b) => angka(b.bayar_bunga, 1) },
      { judul: 'Gadai baru', kanan: true, isi: (b) => angka(b.gadai_baru, 1) },
      { judul: 'Tebus', kanan: true, isi: (b) => angka(b.tebus, 1) },
      {
        judul: 'Beban',
        isi: (b) => {
          const [, teks, warna] = BEBAN.find(([batas]) => b.beban >= batas) ?? BEBAN.at(-1);
          return <span className={cn('font-semibold whitespace-nowrap', warna)}>{teks}</span>;
        },
      },
    ],
  },

  'pendapatan-bunga': {
    judulGrafik: () => 'Pendapatan bunga per bulan',
    namaFilter: (f) => namaBulan(f),
    satuan: 'minggu',
    keterangan: () => 'Urut minggu terbaru. Bunga tebus = bunga yang dibayar saat barang ditebus.',
    kotak: (r, { d, filter }) =>
      filter
        ? [
            { label: 'Total bunga', nilai: juta(r.total, 1), sub: namaBulan(filter) },
            {
              label: 'Bayar bunga',
              nilai: juta(r.bayar_bunga, 1),
              sub: `${pct(r.bayar_bunga, r.total)} dari total`,
            },
            {
              label: 'Bunga tebus',
              nilai: juta(r.bunga_tebus, 1),
              sub: `${pct(r.bunga_tebus, r.total)} dari total`,
            },
          ]
        : [
            { label: 'Total bunga', nilai: juta(r.total, 1), sub: periodeTeks(d) },
            {
              label: 'Rata-rata per bulan',
              nilai: juta(r.rata_rata, 1),
              sub: `dari ${angka(r.bulan_lengkap)} bulan lengkap`,
            },
            {
              label: 'Bulan tertinggi',
              nilai: r.tertinggi ? namaBulan(r.tertinggi.bulan) : '-',
              sub: r.tertinggi ? juta(r.tertinggi.total, 1) : '',
              nada: 'baik',
            },
          ],
    kolom: [
      {
        judul: 'Bulan & Minggu',
        isi: (b) => (
          <Dua
            atas={`${namaBulan(b.bulan)} · Minggu ${b.minggu}`}
            bawah={`${b.dari}–${b.sampai} ${bulanPendek(b.bulan)}`}
            tebal
            className="whitespace-nowrap"
          />
        ),
      },
      { judul: 'Bayar bunga', kanan: true, isi: (b) => rupiah(b.bayar_bunga) },
      { judul: 'Bunga tebus', kanan: true, isi: (b) => rupiah(b.bunga_tebus) },
      { judul: 'Total bunga', kanan: true, isi: (b) => <b>{rupiah(b.total)}</b> },
      { judul: 'Transaksi', kanan: true, isi: (b) => angka(b.transaksi) },
    ],
  },
};
