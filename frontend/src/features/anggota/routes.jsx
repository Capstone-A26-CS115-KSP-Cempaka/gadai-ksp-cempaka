import {
  IkonAkun,
  IkonAsisten,
  IkonBeranda,
  IkonKotakMasuk,
  IkonLonceng,
  IkonPermata,
  IkonTambah,
} from '@/features/pengurus/ikon';
import { AnggotaLayout } from './AnggotaLayout';
import { AnggotaBeranda } from './AnggotaBeranda';
import { AjukanGadaiPage } from './AjukanGadaiPage';
import { PengajuanSayaPage } from './pengajuan/PengajuanSayaPage';
import { DetailPengajuanPage } from './pengajuan/DetailPengajuanPage';
import { GadaiSayaPage } from './gadai/GadaiSayaPage';
import { DetailGadaiPage } from './gadai/DetailGadaiPage';
import { BayarTransferPage } from './gadai/BayarTransferPage';
import { NotifikasiPage } from './notifikasi/NotifikasiPage';
import { AsistenPage } from './asisten/AsistenPage';
import { CekBarangPage } from './CekBarangPage';
import { ProfilPage } from './ProfilPage';

// Rute peran Anggota (penanggung jawab: Hafizh).
// Tambahkan item ke `menuAnggota` HANYA setelah halamannya berfungsi penuh (NFR-13).
export const menuAnggota = [
  {
    grup: 'Utama',
    item: [
      { to: '/anggota', label: 'Beranda', ikon: IkonBeranda },
      { to: '/anggota/notifikasi', label: 'Notifikasi', ikon: IkonLonceng, lencana: 'notifikasi' },
    ],
  },
  {
    grup: 'Gadai',
    item: [
      // hanyaAktif: akun yang belum Aktif tidak melihat menu ini (BR-14); back-end tetap menolak 403.
      { to: '/anggota/ajukan', label: 'Ajukan Gadai', ikon: IkonTambah, hanyaAktif: true },
      {
        to: '/anggota/pengajuan',
        label: 'Pengajuan Saya',
        ikon: IkonKotakMasuk,
        lencana: 'pengajuan',
      },
      { to: '/anggota/gadai', label: 'Gadai Saya', ikon: IkonPermata },
    ],
  },
  {
    grup: 'Bantuan',
    item: [
      { to: '/anggota/asisten', label: 'Asisten', ikon: IkonAsisten, hanyaAktif: true },
      { to: '/anggota/profil', label: 'Profil', ikon: IkonAkun },
    ],
  },
];

export const ruteAnggota = {
  path: '/anggota',
  element: <AnggotaLayout menu={menuAnggota} />,
  children: [
    { index: true, element: <AnggotaBeranda /> },
    { path: 'notifikasi', element: <NotifikasiPage /> },
    { path: 'ajukan', element: <AjukanGadaiPage /> },
    { path: 'ajukan/cek', element: <CekBarangPage /> },
    { path: 'pengajuan', element: <PengajuanSayaPage /> },
    { path: 'pengajuan/:kode', element: <DetailPengajuanPage /> },
    { path: 'gadai', element: <GadaiSayaPage /> },
    { path: 'gadai/:kode', element: <DetailGadaiPage /> },
    { path: 'gadai/:kode/bayar', element: <BayarTransferPage /> },
    { path: 'asisten', element: <AsistenPage /> },
    { path: 'profil', element: <ProfilPage /> },
  ],
};
