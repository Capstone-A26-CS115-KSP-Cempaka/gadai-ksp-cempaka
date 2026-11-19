import { House } from 'lucide-react';
import { AnggotaLayout } from './AnggotaLayout';
import { AnggotaBeranda } from './AnggotaBeranda';
import { AjukanGadaiPage } from './AjukanGadaiPage';

// Rute peran Anggota (penanggung jawab: Hafizh).
// Tambahkan item ke `menuAnggota` HANYA setelah halamannya berfungsi penuh (NFR-13).
// TODO(Task D): tambah "Ajukan Gadai" (grup Gadai) setelah langkah dokumen & kirim selesai.
export const menuAnggota = [
  { grup: 'Utama', item: [{ to: '/anggota', label: 'Beranda', ikon: House }] },
];

export const ruteAnggota = {
  path: '/anggota',
  element: <AnggotaLayout menu={menuAnggota} />,
  children: [
    { index: true, element: <AnggotaBeranda /> },
    { path: 'ajukan', element: <AjukanGadaiPage /> },
  ],
};
