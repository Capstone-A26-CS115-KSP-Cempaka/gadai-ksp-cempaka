import { Lightbulb } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { PengurusLayout } from '@/features/pengurus/PengurusLayout';
import {
  IkonAkun,
  IkonAnggota,
  IkonAnalitik,
  IkonBeranda,
  IkonMasterData,
  IkonTransaksi,
} from '@/features/pengurus/ikon';
import { AkunPage } from './AkunPage';
import { AnggotaPemilikPage, ProfilAnggotaPemilikPage } from './AnggotaPage';
import { DetailTransaksiPage } from './DetailTransaksiPage';
import { AnalitikPage } from './analitik/AnalitikPage';
import { WhatIfPage } from './analitik/WhatIfPage';
import { KetentuanPage } from './KetentuanPage';
import { PemilikBeranda } from './PemilikBeranda';
import { RekapPage } from '@/features/pengurus/rekap/RekapPage';
import { TransaksiPage } from './TransaksiPage';

// Rute peran Pemilik (penanggung jawab: Daniel sejak 2 Des 2026; Analitik: tim DS).
// Grup & urutan mengikuti Sidebar Pemilik di Figma P02 (1069:15059): Pengajuan jadi tab di
// Transaksi (P07), Rekap & Ekspor dibuka dari Transaksi. Jejak audit ada di halaman Akun.
export const menuPemilik = [
  {
    grup: 'Ringkasan',
    item: [
      { to: '/pemilik', label: 'Beranda', ikon: IkonBeranda },
      {
        to: '/pemilik/analitik',
        label: 'Analitik Usaha',
        ikon: IkonAnalitik,
      },
    ],
  },
  {
    grup: 'Data Usaha',
    item: [
      { to: '/pemilik/transaksi', label: 'Transaksi', ikon: IkonTransaksi },
      { to: '/pemilik/anggota', label: 'Anggota', ikon: IkonAnggota },
    ],
  },
  {
    grup: 'Lainnya',
    item: [
      { to: '/pemilik/simulasi', label: 'What-if Simulator', ikon: Lightbulb },
      { to: '/pemilik/ketentuan', label: 'Ketentuan', ikon: IkonMasterData },
      { to: '/pemilik/akun', label: 'Akun', ikon: IkonAkun },
    ],
  },
];

export const rutePemilik = {
  path: '/pemilik',
  element: (
    <PengurusLayout
      menu={menuPemilik}
      panel="Pemilik"
      hitung={null}
      akun="/pemilik/akun"
      subAkun="Pemilik, hanya baca"
    />
  ),
  children: [
    { index: true, element: <PemilikBeranda /> },
    { path: 'transaksi', element: <TransaksiPage /> },
    { path: 'transaksi/:kode', element: <DetailTransaksiPage /> },
    { path: 'pengajuan', element: <Navigate to="/pemilik/transaksi?tab=pengajuan" replace /> },
    { path: 'rekap', element: <RekapPage /> },
    { path: 'anggota', element: <AnggotaPemilikPage /> },
    { path: 'anggota/:id', element: <ProfilAnggotaPemilikPage /> },
    { path: 'analitik', element: <AnalitikPage /> },
    { path: 'simulasi', element: <WhatIfPage /> },
    { path: 'ketentuan', element: <KetentuanPage /> },
    { path: 'akun', element: <AkunPage /> },
  ],
};
