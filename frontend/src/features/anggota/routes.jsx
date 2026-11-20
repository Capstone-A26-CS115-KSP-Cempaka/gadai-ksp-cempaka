import { CirclePlus, House, Inbox } from 'lucide-react';
import { AnggotaLayout } from './AnggotaLayout';
import { AnggotaBeranda } from './AnggotaBeranda';
import { AjukanGadaiPage } from './AjukanGadaiPage';
import { PengajuanSayaPage } from './pengajuan/PengajuanSayaPage';
import { DetailPengajuanPage } from './pengajuan/DetailPengajuanPage';

// Rute peran Anggota (penanggung jawab: Hafizh).
// Tambahkan item ke `menuAnggota` HANYA setelah halamannya berfungsi penuh (NFR-13).
export const menuAnggota = [
  { grup: 'Utama', item: [{ to: '/anggota', label: 'Beranda', ikon: House }] },
  {
    grup: 'Gadai',
    item: [
      // hanyaAktif: akun yang belum Aktif tidak melihat menu ini (BR-14); back-end tetap menolak 403.
      { to: '/anggota/ajukan', label: 'Ajukan Gadai', ikon: CirclePlus, hanyaAktif: true },
      { to: '/anggota/pengajuan', label: 'Pengajuan Saya', ikon: Inbox },
    ],
  },
];

export const ruteAnggota = {
  path: '/anggota',
  element: <AnggotaLayout menu={menuAnggota} />,
  children: [
    { index: true, element: <AnggotaBeranda /> },
    { path: 'ajukan', element: <AjukanGadaiPage /> },
    { path: 'pengajuan', element: <PengajuanSayaPage /> },
    { path: 'pengajuan/:kode', element: <DetailPengajuanPage /> },
  ],
};
