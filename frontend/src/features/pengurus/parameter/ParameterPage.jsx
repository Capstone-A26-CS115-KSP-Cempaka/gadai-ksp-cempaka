import { useJudul } from '@/features/anggota/useJudul';
import { DaftarParameter } from './DaftarParameter';

/** Pengaturan parameter gadai oleh Pengurus (FR-05). Modul: pengurus · Penanggung jawab: Hafizh */
export function ParameterPage() {
  useJudul('Parameter Gadai', 'Bunga, batas waktu, dan persentase pinjaman');
  return <DaftarParameter bisaUbah />;
}
