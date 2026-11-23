import { AppLayout } from '@/components/layout/AppLayout';
import { PengurusBeranda } from './PengurusBeranda';
import { VerifikasiPage } from './verifikasi/VerifikasiPage';
import { MasterDataPage } from './master-data/MasterDataPage';
import { PengajuanPage } from './pengajuan/PengajuanPage';

// Rute peran Pengurus (penanggung jawab: Daniel).
// Tambahkan halaman baru ke `children` dan ke `menu` setelah fiturnya berfungsi.
export const menuPengurus = [
  { to: '/pengurus', label: 'Beranda' },
  { to: '/pengurus/verifikasi', label: 'Pendaftaran' },
  { to: '/pengurus/pengajuan', label: 'Pengajuan' },
  { to: '/pengurus/master-data', label: 'Master Data' },
];

export const rutePengurus = {
  path: '/pengurus',
  element: <AppLayout judulPeran="Pengurus" menu={menuPengurus} />,
  children: [
    { index: true, element: <PengurusBeranda /> },
    { path: 'verifikasi', element: <VerifikasiPage /> },
    { path: 'verifikasi/:id', element: <VerifikasiPage /> },
    { path: 'pengajuan', element: <PengajuanPage /> },
    { path: 'pengajuan/:kode', element: <PengajuanPage /> },
    { path: 'master-data', element: <MasterDataPage /> },
  ],
};
