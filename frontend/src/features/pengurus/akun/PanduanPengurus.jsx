import { Settings } from 'lucide-react';
import {
  IkonAnggota,
  IkonAsisten,
  IkonMasterData,
  IkonPemantauan,
  IkonPembayaran,
  IkonPendaftaran,
  IkonPengajuan,
} from '../ikon';
import { B, DaftarPanduan } from './DaftarPanduan';

/** Panduan Pengurus: alur kerja harian per menu, langkah bernomor dengan nama tombol di layar. */
const PANDUAN = [
  {
    ikon: IkonPendaftaran,
    judul: 'Memverifikasi pendaftaran',
    sub: 'Cocokkan KTP lalu terima atau tolak',
    ke: ['/pengurus/verifikasi', 'Buka Pendaftaran'],
    langkah: [
      <>
        Buka <B>Pendaftaran</B>. Pendaftaran baru ada di status <B>Menunggu</B>, paling lama di
        atas.
      </>,
      <>
        Tekan <B>Periksa</B>, lalu cocokkan nama, alamat, dan nomor HP dengan <B>Foto KTP</B>.
      </>,
      <>
        Tekan <B>Lanjut ke keputusan</B>. <B>Terima</B> mengaktifkan akun dan membuat kode anggota
        otomatis.
      </>,
      <>
        <B>Tolak</B> wajib disertai alasan. Calon anggota melihat alasan itu dan boleh mendaftar
        ulang.
      </>,
    ],
  },
  {
    ikon: IkonPengajuan,
    judul: 'Meninjau pengajuan gadai',
    sub: 'Terima/tolak, lalu cek fisik di kantor',
    ke: ['/pengurus/pengajuan', 'Buka Pengajuan Masuk'],
    langkah: [
      <>
        Buka <B>Pengajuan Masuk</B>, tab <B>Diajukan</B>. Periksa data barang, foto, dokumen, dan
        estimasi taksiran.
      </>,
      <>
        <B>Terima</B> bila layak: anggota diminta datang membawa barang sebelum batas kedatangan.{' '}
        <B>Tolak</B> wajib disertai alasan.
      </>,
      <>
        Saat anggota datang, buka tab <B>Diterima</B> dan tekan <B>Cek fisik</B>.
      </>,
      <>
        Periksa barang, pilih <B>Grade kondisi</B>, isi lokasi barang, lalu <B>Tentukan pinjaman</B>
        . Sistem memperingatkan bila melebihi batas maksimal.
      </>,
      <>
        Tekan <B>Konfirmasi</B>: transaksi gadai aktif dibuat (kode GD), bunga 2% dan jatuh tempo +1
        bulan dihitung otomatis.
      </>,
      'Pengajuan Diterima yang tidak didatangi sampai batas waktunya otomatis menjadi Kedaluwarsa.',
    ],
  },
  {
    ikon: IkonPembayaran,
    judul: 'Mencatat bunga & tebus',
    sub: 'Bayar bunga, tebus barang, kuitansi',
    ke: ['/pengurus/pembayaran', 'Buka Pembayaran & Tebus'],
    langkah: [
      <>
        Buka <B>Pembayaran & Tebus</B>, cari nama, nomor HP, atau kode GD, lalu pilih gadainya.
      </>,
      <>
        <B>Bayar bunga</B>: pilih jumlah bulan yang dibayar. Jatuh tempo maju sesuai bulan yang
        dibayar.
      </>,
      <>
        <B>Tebus barang</B>: sistem menghitung pokok + semua bunga yang belum dibayar, tanpa denda.
        Centang ketiga konfirmasi sebelum menyimpan.
      </>,
      'Setelah disimpan, kuitansi siap dicetak. Izinkan pop-up di browser bila kuitansi tidak terbuka.',
      <>
        Untuk laporan bulanan, tekan <B>Rekap & ekspor</B> lalu unduh CSV.
      </>,
    ],
  },
  {
    ikon: IkonPembayaran,
    judul: 'Mengecek bukti transfer',
    sub: 'Bukti dari aplikasi anggota',
    ke: ['/pengurus/pembayaran', 'Buka Pembayaran & Tebus'],
    langkah: [
      <>
        Di <B>Pembayaran & Tebus</B>, lihat bagian <B>Bukti menunggu verifikasi</B> (urut terlama).
      </>,
      <>
        Tekan <B>Cek bukti</B>, bandingkan nominal, tanggal, dan rekening di bukti dengan mutasi
        rekening koperasi.
      </>,
      <>
        <B>Terima</B> mencatat pembayaran bertanggal transfer dan membuat kuitansi. <B>Tolak</B>{' '}
        wajib disertai alasan, misalnya dana belum masuk di mutasi.
      </>,
    ],
  },
  {
    ikon: IkonPemantauan,
    judul: 'Pemantauan & lelang',
    sub: 'Tunggakan, prediksi risiko, lelang',
    ke: ['/pengurus/pemantauan', 'Buka Pemantauan'],
    langkah: [
      <>
        Buka <B>Pemantauan</B>. Pilih tab <B>Jatuh tempo</B> atau <B>Batas lelang</B>, lalu saring{' '}
        <B>Mendekati</B> / <B>Melewati</B>.
      </>,
      <>
        Kolom <B>Prediksi</B> memperkirakan risiko telat bayar di jatuh tempo berikutnya. Untuk
        risiko tinggi, tekan <B>Hubungi anggota</B> untuk melihat nomor HP-nya.
      </>,
      <>
        Gadai yang melewati batas lelang: buka <B>Lihat detail</B>, lalu <B>Lelang barang</B>.
        Statusnya menjadi Dilelang dan tidak bisa dibayar atau ditebus lagi.
      </>,
      <>
        Setelah barang laku, buka tab <B>Lelang</B> dan tekan <B>Tandai terjual</B>, lalu isi
        tanggal dan hasil penjualan.
      </>,
    ],
  },
  {
    ikon: IkonAnggota,
    judul: 'Mengelola anggota',
    sub: 'Profil, riwayat gadai, nonaktifkan',
    ke: ['/pengurus/anggota', 'Buka Anggota'],
    langkah: [
      <>
        Buka <B>Anggota</B>, cari kode atau nama, lalu tekan <B>Lihat</B>.
      </>,
      'Profil berisi data diri, foto KTP, gadai aktif, pembayaran, dan riwayat pengajuan anggota.',
      <>
        <B>Nonaktifkan</B> akun bila perlu (wajib alasan); <B>Aktifkan kembali</B> untuk membukanya
        lagi. Semua perubahan dicatat di jejak audit.
      </>,
    ],
  },
  {
    ikon: IkonAsisten,
    judul: 'Membalas pesan anggota',
    sub: 'Pertanyaan yang diteruskan dari asisten',
    ke: ['/pengurus/pesan-anggota', 'Buka Pesan Anggota'],
    langkah: [
      <>
        Buka <B>Pesan Anggota</B>. Pesan yang <B>Menunggu balasan</B> berasal dari anggota yang
        menekan Teruskan ke Pengurus di asisten.
      </>,
      <>
        Baca pertanyaan dan jawaban asisten sebelumnya, lalu tekan <B>Balas</B>.
      </>,
      <>
        Tekan <B>Tandai selesai</B> bila masalahnya sudah tuntas.
      </>,
      <>
        Semua percakapan anggota dengan asisten bisa dilihat di <B>Riwayat asisten</B>.
      </>,
    ],
  },
  {
    ikon: IkonMasterData,
    judul: 'Master Data & rekening',
    sub: 'Katalog, harga acuan, rekening tujuan',
    ke: ['/pengurus/master-data', 'Buka Master Data'],
    langkah: [
      <>
        Buka <B>Master Data</B>, pilih jenis barang, lalu kelola merek, model, dan harga acuan per
        tahun.
      </>,
      'Setiap perubahan harga wajib disertai alasan dan tersimpan di riwayat harga.',
      'Data yang sudah dipakai transaksi tidak bisa dihapus: nonaktifkan saja.',
      <>
        Bagian <B>Rekening tujuan</B> berisi rekening transfer koperasi. Rekening nonaktif tidak
        tampil di aplikasi anggota.
      </>,
    ],
  },
  {
    ikon: Settings,
    judul: 'Parameter gadai',
    sub: 'Bunga, masa gadai, batas waktu',
    ke: ['/pengurus/parameter', 'Buka Parameter Gadai'],
    langkah: [
      <>
        Buka <B>Parameter Gadai</B> untuk mengatur bunga per bulan, masa gadai, batas datang ke
        kantor, dan kapan gadai siap lelang.
      </>,
      'Perhatikan keterangan di tiap isian: sebagian langsung berlaku untuk semua gadai aktif, sebagian hanya untuk pengajuan berikutnya.',
      'Perubahan parameter tercatat di jejak audit di bawah halaman ini.',
    ],
  },
];

export function PanduanPengurus() {
  return <DaftarPanduan panduan={PANDUAN} awalan="panduan-pengurus" />;
}
