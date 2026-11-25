import { AppLayout } from '@/components/layout/AppLayout';
import { PemilikBeranda } from './PemilikBeranda';
import { TransaksiPemantauanPage } from './TransaksiPemantauanPage';

// Rute peran Pemilik (penanggung jawab: Atfal).
export const menuPemilik = [
  { to: '/pemilik', label: 'Beranda' },
  { to: '/pemilik/transaksi', label: 'Transaksi & Pemantauan' },
];

export const rutePemilik = {
  path: '/pemilik',
  element: <AppLayout judulPeran="Pemilik" menu={menuPemilik} />,
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'transaksi', element: <TransaksiPemantauanPage /> },
  ],
};