import { SlidersHorizontal, UserRound } from 'lucide-react'; // Parameter Gadai & Akun belum ada ikonnya di Figma
import {
  IkonAnggota,
  IkonAsisten,
  IkonBeranda,
  IkonGadaiLangsung,
  IkonMasterData,
  IkonPemantauan,
  IkonPembayaran,
  IkonPendaftaran,
  IkonPengajuan,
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
import { GadaiLangsungPage } from './gadai-langsung/GadaiLangsungPage';
import { ParameterPage } from './parameter/ParameterPage';
import { EskalasiPage } from './eskalasi/EskalasiPage';
import { AkunPage } from './akun/AkunPage';

// Rute peran Pengurus (penanggung jawab: Daniel).
// Grup & urutan mengikuti Sidebar Pengurus di Figma. Tambahkan item HANYA setelah halamannya
// berfungsi (NFR-13): Transaksi, Laporan, Asisten menyusul bersama fiturnya.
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
      { to: '/pengurus/gadai-langsung', label: 'Gadai Langsung', ikon: IkonGadaiLangsung },
      { to: '/pengurus/pembayaran', label: 'Pembayaran & Tebus', ikon: IkonPembayaran },
      { to: '/pengurus/pemantauan', label: 'Pemantauan', ikon: IkonPemantauan },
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
        to: '/pengurus/eskalasi',
        label: 'Eskalasi',
        ikon: IkonAsisten,
        hitung: 'eskalasi',
      },
    ],
  },
  {
    grup: 'Pengaturan',
    item: [
      { to: '/pengurus/master-data', label: 'Master Data', ikon: IkonMasterData },
      { to: '/pengurus/parameter', label: 'Parameter Gadai', ikon: SlidersHorizontal },
      { to: '/pengurus/akun', label: 'Akun', ikon: UserRound },
    ],
  },
];

export const rutePengurus = {
  path: '/pengurus',
  element: <PengurusLayout menu={menuPengurus} />,
  children: [
    { index: true, element: <PengurusBeranda /> },
    { path: 'verifikasi', element: <VerifikasiPage /> },
    { path: 'verifikasi/:id', element: <VerifikasiPage /> },
    { path: 'pengajuan', element: <PengajuanPage /> },
    { path: 'pengajuan/:kode', element: <PengajuanPage /> },
    { path: 'pembayaran', element: <PembayaranPage /> },
    { path: 'pembayaran/:kode', element: <PembayaranPage /> },
    { path: 'gadai-langsung', element: <GadaiLangsungPage /> },
    { path: 'pemantauan', element: <PemantauanPage /> },
    { path: 'anggota', element: <AnggotaPage /> },
    { path: 'anggota/:id', element: <ProfilAnggotaPage /> },
    { path: 'eskalasi', element: <EskalasiPage /> },
    { path: 'master-data', element: <MasterDataPage /> },
    { path: 'parameter', element: <ParameterPage /> },
    { path: 'akun', element: <AkunPage /> },
  ],
};
