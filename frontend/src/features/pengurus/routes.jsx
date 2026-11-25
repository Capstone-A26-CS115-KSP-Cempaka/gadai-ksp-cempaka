import {
  Activity,
  Banknote,
  Database,
  HandCoins,
  House,
  Inbox,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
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

// Rute peran Pengurus (penanggung jawab: Daniel).
// Grup & urutan mengikuti Sidebar Pengurus di Figma. Tambahkan item HANYA setelah halamannya
// berfungsi (NFR-13): Transaksi, Anggota, Laporan,
// Asisten, Akun menyusul bersama fiturnya.
export const menuPengurus = [
  { grup: 'Utama', item: [{ to: '/pengurus', label: 'Beranda', ikon: House }] },
  {
    grup: 'Layanan Gadai',
    item: [
      { to: '/pengurus/pengajuan', label: 'Pengajuan Masuk', ikon: Inbox, hitung: 'pengajuan' },
      { to: '/pengurus/gadai-langsung', label: 'Gadai Langsung', ikon: HandCoins },
      { to: '/pengurus/pembayaran', label: 'Pembayaran', ikon: Banknote },
      { to: '/pengurus/pemantauan', label: 'Pemantauan', ikon: Activity },
    ],
  },
  {
    grup: 'Keanggotaan',
    item: [
      { to: '/pengurus/verifikasi', label: 'Pendaftaran', ikon: UserPlus, hitung: 'pendaftaran' },
      // TODO(menunggu backend asisten): munculkan menu Eskalasi (/pengurus/eskalasi) beserta
      // jumlah yang baru di PengurusLayout setelah keluhan anggota bisa masuk (NFR-13).
    ],
  },
  {
    grup: 'Pengaturan',
    item: [
      { to: '/pengurus/master-data', label: 'Master Data', ikon: Database },
      { to: '/pengurus/parameter', label: 'Parameter Gadai', ikon: SlidersHorizontal },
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
    { path: 'eskalasi', element: <EskalasiPage /> },
    { path: 'master-data', element: <MasterDataPage /> },
    { path: 'parameter', element: <ParameterPage /> },
  ],
};
