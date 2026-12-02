import { PengurusLayout } from '@/features/pengurus/PengurusLayout';
import {
  IkonAkun,
  IkonAnalitik,
  IkonBeranda,
  IkonMasterData,
  IkonTransaksi,
} from '@/features/pengurus/ikon';
import { AkunPage } from './AkunPage';
import { AnalitikPage } from './analitik/AnalitikPage';
import { KetentuanPage } from './KetentuanPage';
import { PemilikBeranda } from './PemilikBeranda';
import { TransaksiPage } from './TransaksiPage';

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
    item: [
      { to: '/pemilik/ketentuan', label: 'Ketentuan', ikon: IkonMasterData },
      { to: '/pemilik/akun', label: 'Akun', ikon: IkonAkun },
    ],
  },
];

const TANPA_BADGE = {};

export const rutePemilik = {
  path: '/pemilik',
  element: (
    <PengurusLayout menu={menuPemilik} panel="Pemilik" hitung={TANPA_BADGE} akun="/pemilik/akun" />
  ),
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'transaksi', element: <TransaksiPage /> },
    { path: 'analitik', element: <AnalitikPage /> },
    { path: 'ketentuan', element: <KetentuanPage /> },
    { path: 'akun', element: <AkunPage /> },
  ],
};
