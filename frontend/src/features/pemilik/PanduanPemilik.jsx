import { Download, Inbox } from 'lucide-react';
import { B, DaftarPanduan } from '@/features/pengurus/akun/DaftarPanduan';
import {
  IkonAnalitik,
  IkonAnggota,
  IkonBeranda,
  IkonMasterData,
  IkonPemantauan,
  IkonTransaksi,
} from '@/features/pengurus/ikon';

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

export function PanduanPemilik() {
  return <DaftarPanduan panduan={PANDUAN} awalan="panduan-pemilik" />;
}
