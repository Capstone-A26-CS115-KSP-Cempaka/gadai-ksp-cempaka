import { AppLayout } from '@/components/layout/AppLayout';
import { PemilikBeranda } from './PemilikBeranda';

// Rute peran Pemilik (penanggung jawab: Atfal).
// Tambahkan halaman baru ke `children` dan ke `menu` setelah fiturnya berfungsi.
export const menuPemilik = [{ to: '/pemilik', label: 'Beranda' }];

export const rutePemilik = {
  path: '/pemilik',
  element: <AppLayout judulPeran="Pemilik" menu={menuPemilik} />,
  children: [{ index: true, element: <PemilikBeranda /> }],
};
