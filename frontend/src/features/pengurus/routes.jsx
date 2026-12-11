import { SlidersHorizontal } from 'lucide-react'; // Parameter Gadai belum ada di Figma
import {
  IkonAkun,
  IkonAnggota,
  IkonAsisten,
  IkonBeranda,
  IkonMasterData,
  IkonPemantauan,
  IkonPembayaran,
  IkonPendaftaran,
  IkonPengajuan,
  IkonTransaksi,
} from './ikon';
import { AnggotaPage } from './anggota/AnggotaPage';
import { ProfilAnggotaPage } from './anggota/ProfilAnggotaPage';
import { PengurusLayout } from './PengurusLayout';
import { PengurusBeranda } from './PengurusBeranda';
import { VerifikasiPage } from './verifikasi/VerifikasiPage';
import { MasterDataPage } from './master-data/MasterDataPage';
import { PengajuanPage } from './pengajuan/PengajuanPage';
import { PembayaranPage } from './pembayaran/PembayaranPage';
import { PemantauanPage } from './pemantauan/PemantauanPage';
import { ParameterPage } from './parameter/ParameterPage';
import { PesanAnggotaPage } from './eskalasi/PesanAnggotaPage';
import { RiwayatAsistenPage } from './eskalasi/RiwayatAsistenPage';
import { AkunPage } from './akun/AkunPage';
import { RekapPage } from './rekap/RekapPage';

// Rute peran Pengurus (penanggung jawab: Daniel).
// Grup & urutan mengikuti Sidebar Pengurus di Figma. Tambahkan item HANYA setelah halamannya
// berfungsi (NFR-13): Transaksi menyusul bersama fiturnya.
export const menuPengurus = [
  { grup: 'Utama', item: [{ to: '/pengurus', label: 'Beranda', ikon: IkonBeranda }] },
  {
    grup: 'Layanan Gadai',
    item: [
      {
        to: '/pengurus/pengajuan',
        label: 'Pengajuan Masuk',
        ikon: IkonPengajuan,
        hitung: 'pengajuan',
      },
      { to: '/pengurus/pembayaran', label: 'Pembayaran & Tebus', ikon: IkonPembayaran },
      { to: '/pengurus/pemantauan', label: 'Pemantauan', ikon: IkonPemantauan },
      { to: '/pengurus/rekap', label: 'Rekap & Ekspor', ikon: IkonTransaksi },
    ],
  },
  {
    grup: 'Keanggotaan',
    item: [
      {
        to: '/pengurus/verifikasi',
        label: 'Pendaftaran',
        ikon: IkonPendaftaran,
        hitung: 'pendaftaran',
      },
      { to: '/pengurus/anggota', label: 'Anggota', ikon: IkonAnggota },
      {
        to: '/pengurus/pesan-anggota',
        label: 'Pesan Anggota',
        ikon: IkonAsisten,
        hitung: 'eskalasi',
      },
      { to: '/pengurus/riwayat-asisten', label: 'Riwayat Asisten', ikon: IkonAsisten },
    ],
  },
  {
    grup: 'Pengaturan',
    item: [
      { to: '/pengurus/master-data', label: 'Master Data', ikon: IkonMasterData },
      { to: '/pengurus/parameter', label: 'Parameter Gadai', ikon: SlidersHorizontal },
      { to: '/pengurus/akun', label: 'Akun', ikon: IkonAkun },
    ],
  },
];

export const rutePengurus = {
  path: '/pengurus',
  element: <PengurusLayout menu={menuPengurus} />,
  children: [
    { index: true, element: <PengurusBeranda /> },
    { path: 'rekap', element: <RekapPage /> },
    { path: 'riwayat-asisten', element: <RiwayatAsistenPage /> },
    { path: 'verifikasi', element: <VerifikasiPage /> },
    { path: 'verifikasi/:id', element: <VerifikasiPage /> },
    { path: 'pengajuan', element: <PengajuanPage /> },
    { path: 'pengajuan/:kode', element: <PengajuanPage /> },
    { path: 'pembayaran', element: <PembayaranPage /> },
    { path: 'pembayaran/:kode', element: <PembayaranPage /> },
    { path: 'pemantauan', element: <PemantauanPage /> },
    { path: 'anggota', element: <AnggotaPage /> },
    { path: 'anggota/:id', element: <ProfilAnggotaPage /> },
    { path: 'pesan-anggota', element: <PesanAnggotaPage /> },
    { path: 'pesan-anggota/:id', element: <PesanAnggotaPage /> },
    { path: 'master-data', element: <MasterDataPage /> },
    { path: 'parameter', element: <ParameterPage /> },
    { path: 'akun', element: <AkunPage /> },
  ],
};
