import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Download, Inbox } from 'lucide-react';
import {
  IkonAnalitik,
  IkonAnggota,
  IkonBeranda,
  IkonMasterData,
  IkonPemantauan,
  IkonTransaksi,
} from '@/features/pengurus/ikon';
import { cn } from '@/lib/utils';

const B = ({ children }) => <strong className="font-semibold">{children}</strong>;

/** Panduan Pemilik (pola sama dengan FAQ Profil Anggota): langkah bernomor, semua hanya baca. */
const PANDUAN = [
  {
    ikon: IkonBeranda,
    judul: 'Membaca Beranda',
    sub: 'Kartu ringkasan & sorotan risiko',
    ke: ['/pemilik', 'Buka Beranda'],
    langkah: [
      <>
        Kartu paling atas merangkum usaha bulan ini, misalnya <B>Pinjaman cair</B> dan{' '}
        <B>Bunga diterima</B>.
      </>,
      <>
        <B>Sorotan risiko</B> menunjukkan gadai yang menunggak atau mendekati batas lelang. Tekan
        untuk melihat daftarnya.
      </>,
      <>
        <B>Bulan ini vs bulan lalu</B> membandingkan angka utama, supaya naik-turunnya langsung
        terlihat.
      </>,
      <>
        <B>Pendapatan bunga 6 bulan</B> menunjukkan tren bunga yang masuk ke koperasi.
      </>,
    ],
  },
  {
    ikon: IkonTransaksi,
    judul: 'Melihat transaksi gadai',
    sub: 'Cari, saring, dan buka detail',
    ke: ['/pemilik/transaksi', 'Buka Transaksi'],
    langkah: [
      <>
        Buka <B>Transaksi</B>, tab <B>Daftar transaksi</B>.
      </>,
      <>
        Ketik kode GD, nama anggota, atau nama barang, lalu tekan <B>Cari</B>.
      </>,
      'Saring dengan dropdown status, jenis barang, dan jatuh tempo. Daftar tampil 20 per halaman.',
      <>
        Tekan satu baris untuk melihat detail: data barang, masa gadai, serta{' '}
        <B>Riwayat pembayaran & aktivitas</B>.
      </>,
      <>
        Untuk rekap bulanan, tekan <B>Rekap & ekspor</B> di bawah daftar.
      </>,
    ],
  },
  {
    ikon: IkonPemantauan,
    judul: 'Pemantauan risiko',
    sub: 'Arti penanda dan prediksi tunggakan',
    ke: ['/pemilik/transaksi?tab=pemantauan', 'Buka Pemantauan'],
    langkah: [
      <>
        Buka <B>Transaksi</B>, tab <B>Pemantauan</B>.
      </>,
      <>
        <B>Menunggak</B> berarti 1–2 jatuh tempo lewat. <B>Mendekati batas lelang</B> berarti 3
        jatuh tempo lewat. <B>Melewati batas lelang</B> berarti 4 jatuh tempo lewat.
      </>,
      <>
        Label <B>Prediksi</B> (tinggi, sedang, rendah) adalah perkiraan risiko menunggak di jatuh
        tempo berikutnya, beserta alasannya. Ini perkiraan, bukan kepastian.
      </>,
      'Cari dan saring daftar dengan prediksi risiko atau jenis barang. Kartu di atas tetap menghitung semua gadai berisiko.',
      'Menghubungi anggota dan menandai lelang dilakukan oleh Pengurus.',
    ],
  },
  {
    ikon: Inbox,
    judul: 'Pengajuan per bulan',
    sub: 'Diterima vs ditolak dan alasannya',
    ke: ['/pemilik/transaksi?tab=pengajuan', 'Buka Pengajuan'],
    langkah: [
      <>
        Buka <B>Transaksi</B>, tab <B>Pengajuan</B>, lalu pilih bulan di dropdown.
      </>,
      <>
        <B>Diterima vs ditolak</B> menunjukkan jumlah pengajuan masuk, diterima, ditolak, dan yang
        masih menunggu, serta rata-rata waktu peninjauan.
      </>,
      <>
        <B>Alasan penolakan</B> menampilkan alasan yang paling sering dipakai Pengurus.
      </>,
      <>
        <B>Daftar & status</B> memuat semua pengajuan bulan itu, 20 per halaman. Foto, dokumen, dan
        KTP hanya dapat dilihat Pengurus.
      </>,
    ],
  },
  {
    ikon: IkonAnalitik,
    judul: 'Memahami Analitik Usaha',
    sub: 'Tren, segmen, dan wilayah',
    ke: ['/pemilik/analitik', 'Buka Analitik'],
    langkah: [
      <>
        Buka <B>Analitik Usaha</B> dan pilih periode yang ingin dilihat.
      </>,
      <>
        Tab <B>Ringkasan</B> berisi tren transaksi, pendapatan bunga, tunggakan, dan penyelesaian
        gadai.
      </>,
      <>
        Tab <B>Segmen & wilayah</B> mengelompokkan anggota dan menunjukkan asal wilayah serta jenis
        barang yang paling banyak digadaikan.
      </>,
      'Arahkan kursor (atau ketuk di HP) ke grafik untuk melihat angka tepatnya.',
    ],
  },
  {
    ikon: IkonAnggota,
    judul: 'Melihat anggota',
    sub: 'Cari anggota dan barang gadainya',
    ke: ['/pemilik/anggota', 'Buka Anggota'],
    langkah: [
      <>
        Buka <B>Anggota</B>, ketik kode atau nama, lalu tekan <B>Cari</B>.
      </>,
      'Setiap baris menunjukkan jumlah gadai aktif dan status pembayaran terburuk anggota itu.',
      'Tekan satu baris untuk melihat profil singkat, total pokok, dan daftar barang gadainya.',
      'NIK, foto KTP, alamat, dan nomor HP anggota tidak ditampilkan untuk Pemilik.',
    ],
  },
  {
    ikon: Download,
    judul: 'Rekap & unduh CSV',
    sub: 'Laporan bulanan untuk diolah sendiri',
    ke: ['/pemilik/rekap', 'Buka Rekap & Ekspor'],
    langkah: [
      <>
        Buka <B>Transaksi</B>, lalu tekan <B>Rekap & ekspor</B>.
      </>,
      'Pilih bulan yang ingin direkap.',
      <>
        Tekan <B>Unduh CSV</B>. Berkas bisa dibuka di Excel atau Google Sheets.
      </>,
      'Data KTP dan NIK tidak ikut di berkas ekspor.',
    ],
  },
  {
    ikon: IkonMasterData,
    judul: 'Ketentuan gadai',
    sub: 'Katalog dan parameter yang berlaku',
    ke: ['/pemilik/ketentuan', 'Buka Ketentuan'],
    langkah: [
      <>
        Buka <B>Ketentuan</B> untuk melihat katalog barang dan harga acuannya.
      </>,
      <>
        <B>Parameter gadai</B> berisi bunga per bulan, masa gadai, batas kedatangan, dan batas
        pinjaman yang sedang berlaku.
      </>,
      'Halaman ini hanya baca. Perubahan katalog dan parameter dilakukan oleh Pengurus.',
    ],
  },
];

function Item({ item: { ikon: Ikon, judul, sub, ke, langkah }, no, buka, onTekan }) {
  const isi = `panduan-pemilik-${no}`;
  return (
    <li className="rounded-2xl bg-muted">
      <h3>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={isi}
          onClick={onTekan}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-[#eceeed] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16a34a]">
            <Ikon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#101828]">{judul}</span>
            <span className="block text-xs text-muted-foreground">{sub}</span>
          </span>
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              buka && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
      </h3>
      {/* grid 0fr → 1fr: tinggi isi beranimasi tanpa diukur; inert = tidak bisa difokus saat tertutup. */}
      <div
        id={isi}
        inert={buka ? undefined : ''}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
          buka ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <ol className="space-y-2.5 px-3 pt-1 pb-3 text-sm text-[#101828]">
            {langkah.map((l, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-xs font-bold text-success">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5 wrap-break-word">{l}</span>
              </li>
            ))}
          </ol>
          <Link
            to={ke[0]}
            className="mx-3 mb-3 inline-flex min-h-11 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-success hover:bg-white/70"
          >
            {ke[1]} <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </li>
  );
}

/** Daftar panduan Pemilik; satu terbuka sekaligus, tekan lagi untuk menutup. */
export function PanduanPemilik() {
  const [buka, setBuka] = useState(null);
  return (
    <ul className="space-y-2">
      {PANDUAN.map((item, i) => (
        <Item
          key={item.judul}
          item={item}
          no={i}
          buka={buka === i}
          onTekan={() => setBuka(buka === i ? null : i)}
        />
      ))}
    </ul>
  );
}
