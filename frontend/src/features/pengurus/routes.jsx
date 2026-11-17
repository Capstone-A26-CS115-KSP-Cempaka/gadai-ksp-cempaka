import { AppLayout } from '@/components/layout/AppLayout';
import { PengurusBeranda } from './PengurusBeranda';

// Rute peran Pengurus (penanggung jawab: Daniel).
// Tambahkan halaman baru ke `children` dan ke `menu` setelah fiturnya berfungsi.
export const menuPengurus = [{ to: '/pengurus', label: 'Beranda' }];

export const rutePengurus = {
  path: '/pengurus',
  element: <AppLayout judulPeran="Pengurus" menu={menuPengurus} />,
  children: [{ index: true, element: <PengurusBeranda /> }],
};
