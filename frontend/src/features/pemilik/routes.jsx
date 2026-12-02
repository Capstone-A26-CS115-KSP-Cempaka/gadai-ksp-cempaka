import { PengurusLayout } from '@/features/pengurus/PengurusLayout';
import { IkonAnalitik, IkonBeranda, IkonMasterData, IkonTransaksi } from '@/features/pengurus/ikon';
import { AnalitikPage } from './analitik/AnalitikPage';
import { ParameterPage } from './ParameterPage';
import { PemilikBeranda } from './PemilikBeranda';
import { TransaksiPemantauanPage } from './TransaksiPemantauanPage';

// Rute peran Pemilik (penanggung jawab: Daniel sejak 2 Des 2026; Analitik: tim DS).
// Grup & urutan mengikuti Sidebar Pemilik di Figma (98:3317). Anggota, Rekap & Ekspor, Jejak Audit
// menyusul bersama API-nya (NFR-13: tanpa menu "segera hadir").
export const menuPemilik = [
  {
    grup: 'Ringkasan',
    item: [
      { to: '/pemilik', label: 'Beranda', ikon: IkonBeranda },
      {
        to: '/pemilik/analitik',
        label: 'Analitik Usaha',
        ikon: IkonAnalitik,
        judulSendiri: true, // AnalitikPage (DS) punya judul sendiri
      },
    ],
  },
  {
    grup: 'Data Usaha',
    item: [{ to: '/pemilik/transaksi', label: 'Transaksi', ikon: IkonTransaksi }],
  },
  {
    grup: 'Lainnya',
    item: [{ to: '/pemilik/ketentuan', label: 'Ketentuan', ikon: IkonMasterData }],
  },
];

const TANPA_BADGE = {};

export const rutePemilik = {
  path: '/pemilik',
  element: (
    <PengurusLayout menu={menuPemilik} panel="Pemilik" hitung={TANPA_BADGE} akun="/pemilik" />
  ),
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'transaksi', element: <TransaksiPemantauanPage /> },
    { path: 'analitik', element: <AnalitikPage /> },
    { path: 'ketentuan', element: <ParameterPage /> },
  ],
};
