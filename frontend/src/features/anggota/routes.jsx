import { AppLayout } from '@/components/layout/AppLayout';
import { AnggotaBeranda } from './AnggotaBeranda';

// Rute peran Anggota (penanggung jawab: Hafizh).
// Tambahkan halaman baru ke `children` dan ke `menu` setelah fiturnya berfungsi.
export const menuAnggota = [{ to: '/anggota', label: 'Beranda' }];

export const ruteAnggota = {
  path: '/anggota',
  element: <AppLayout judulPeran="Anggota" menu={menuAnggota} />,
  children: [{ index: true, element: <AnggotaBeranda /> }],
};
