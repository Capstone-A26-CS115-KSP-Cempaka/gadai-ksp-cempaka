import { AppLayout } from '@/components/layout/AppLayout';
import { AnalitikPage } from '@/components/analitik/AnalitikPage';
import { PemilikBeranda } from './PemilikBeranda';
import { TransaksiPemantauanPage } from './TransaksiPemantauanPage';

// Rute peran Pemilik (penanggung jawab: Atfal).
export const menuPemilik = [
  { to: '/pemilik', label: 'Beranda' },
  { to: '/pemilik/transaksi', label: 'Transaksi & Pemantauan' },
  { to: '/pemilik/analitik', label: 'Analitik' },
];

export const rutePemilik = {
  path: '/pemilik',
  element: <AppLayout judulPeran="Pemilik" menu={menuPemilik} />,
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'transaksi', element: <TransaksiPemantauanPage /> },
    { path: 'analitik', element: <AnalitikPage /> },
  ],
};