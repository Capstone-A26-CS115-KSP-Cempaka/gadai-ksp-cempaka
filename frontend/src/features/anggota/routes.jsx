import { Bell, CirclePlus, Gem, House, Inbox, MessageSquareText, User } from 'lucide-react';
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
      { to: '/anggota', label: 'Beranda', ikon: House },
      { to: '/anggota/notifikasi', label: 'Notifikasi', ikon: Bell, lencana: true },
    ],
  },
  {
    grup: 'Gadai',
    item: [
      // hanyaAktif: akun yang belum Aktif tidak melihat menu ini (BR-14); back-end tetap menolak 403.
      { to: '/anggota/ajukan', label: 'Ajukan Gadai', ikon: CirclePlus, hanyaAktif: true },
      { to: '/anggota/pengajuan', label: 'Pengajuan Saya', ikon: Inbox },
      { to: '/anggota/gadai', label: 'Gadai Saya', ikon: Gem },
    ],
  },
  {
    grup: 'Bantuan',
    item: [
      // TODO(menunggu back-end asisten): jangan di-merge sebelum POST /asisten/chat berfungsi (NFR-13).
      { to: '/anggota/asisten', label: 'Asisten', ikon: MessageSquareText, hanyaAktif: true },
      { to: '/anggota/profil', label: 'Profil', ikon: User },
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
