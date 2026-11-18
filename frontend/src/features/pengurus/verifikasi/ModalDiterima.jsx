import { UserPlus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { pill, warna } from './gaya';

// Figma: "Modal — Pendaftaran Diterima" (68:1872).
// Baris "Nama pengguna" disembunyikan sampai backend bisa mengambilnya dari tabel Pengguna.
export function ModalDiterima({ anggota, onSelesai }) {
  const namaDepan = anggota.nama_sesuai_ktp.split(' ')[0];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-diterima"
        className="flex w-full max-w-110 flex-col items-center gap-4 rounded-t-3xl bg-white p-6 text-center shadow-[0_24px_48px_-8px_rgba(15,26,20,0.18)] sm:rounded-3xl"
      >
        <button
          onClick={onSelesai}
          aria-label="Tutup"
          className="flex size-11 items-center justify-center self-end rounded-full bg-[#f5f7f6]"
        >
          <X className="size-4" />
        </button>
        <span className="flex size-16 items-center justify-center rounded-full bg-[#059638] text-[#99ff00]">
          <UserPlus className="size-7" aria-hidden />
        </span>
        <h2
          id="judul-diterima"
          className="font-heading text-2xl font-bold tracking-tight text-[#101828]"
        >
          Pendaftaran diterima
        </h2>
        <p className="text-sm text-[#667085]">
          Akun {namaDepan} kini aktif. Ia bisa masuk dengan nama pengguna dan kata sandi yang dibuat
          saat mendaftar.
        </p>
        <dl className="w-full space-y-2 rounded-2xl bg-[#f5f7f6] p-3.5 text-sm">
          <div className="flex gap-2">
            <dt className="flex-1 text-left text-[#667085]">Kode anggota</dt>
            <dd className="font-semibold whitespace-nowrap text-[#101828]">
              {anggota.kode_anggota}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="flex-1 text-left text-[#667085]">Nama</dt>
            <dd className="text-right font-semibold text-[#101828]">{anggota.nama_sesuai_ktp}</dd>
          </div>
        </dl>
        <button onClick={onSelesai} className={cn(pill, warna.lime, 'w-full')} autoFocus>
          Selesai
        </button>
      </div>
    </div>
  );
}
