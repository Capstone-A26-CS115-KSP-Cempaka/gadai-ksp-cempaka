import { PengurusLayout } from '@/features/pengurus/PengurusLayout';
import {
  IkonAkun,
  IkonAnggota,
  IkonAnalitik,
  IkonBeranda,
  IkonMasterData,
  IkonPengajuan,
  IkonTransaksi,
} from '@/features/pengurus/ikon';
import { AkunPage } from './AkunPage';
import { AnggotaPemilikPage, ProfilAnggotaPemilikPage } from './AnggotaPage';
import { AnalitikPage } from './analitik/AnalitikPage';
import { KetentuanPage } from './KetentuanPage';
import { PemilikBeranda } from './PemilikBeranda';
import { RekapPage } from '@/features/pengurus/rekap/RekapPage';
import { PengajuanPemilikPage } from './PengajuanPage';
import { TransaksiPage } from './TransaksiPage';

// Rute peran Pemilik (penanggung jawab: Daniel sejak 2 Des 2026; Analitik: tim DS).
// Grup & urutan mengikuti Sidebar Pemilik di Figma (98:3317). Jejak audit ada di halaman Akun.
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
    item: [
      { to: '/pemilik/transaksi', label: 'Transaksi', ikon: IkonTransaksi },
      { to: '/pemilik/pengajuan', label: 'Pengajuan', ikon: IkonPengajuan },
      { to: '/pemilik/anggota', label: 'Anggota', ikon: IkonAnggota },
      { to: '/pemilik/rekap', label: 'Rekap & Ekspor', ikon: IkonTransaksi },
    ],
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
    { path: 'pengajuan', element: <PengajuanPemilikPage /> },
    { path: 'rekap', element: <RekapPage /> },
    { path: 'anggota', element: <AnggotaPemilikPage /> },
    { path: 'anggota/:id', element: <ProfilAnggotaPemilikPage /> },
    { path: 'analitik', element: <AnalitikPage /> },
    { path: 'ketentuan', element: <KetentuanPage /> },
    { path: 'akun', element: <AkunPage /> },
  ],
};
