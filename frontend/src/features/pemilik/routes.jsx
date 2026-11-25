import { AppLayout } from '@/components/layout/AppLayout';
import { PemilikBeranda } from './PemilikBeranda';
import { ParameterPage } from './ParameterPage';

// Rute peran Pemilik (penanggung jawab: Atfal).
// Tambahkan halaman baru ke `children` dan ke `menu` setelah fiturnya berfungsi.
export const menuPemilik = [
  { to: '/pemilik', label: 'Beranda' },
  { to: '/pemilik/parameter', label: 'Parameter Gadai' },
];

export const rutePemilik = {
  path: '/pemilik',
  element: <AppLayout judulPeran="Pemilik" menu={menuPemilik} />,
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'parameter', element: <ParameterPage /> },
  ],
};
