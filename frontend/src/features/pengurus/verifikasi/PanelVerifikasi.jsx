import { IdCard, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from './gaya';

const TAG = {
  menunggu: ['Menunggu', 'bg-[#e8f0fe] text-[#2563eb]'],
  aktif: ['Aktif', 'bg-[#e7f6ec] text-[#059638]'],
  ditolak: ['Ditolak', 'bg-[#fdecec] text-[#dc2626]'],
};

const Baris = ({ label, children, className }) => (
  <div className="flex items-start gap-2 text-sm">
    <dt className="flex-1 text-[#667085]">{label}</dt>
    <dd className={cn('max-w-[60%] text-right font-medium break-words text-[#101828]', className)}>
      {children}
    </dd>
  </div>
);

// Figma: "Panel Verifikasi" (61:441) di layar "03 Pendaftaran".
export function PanelVerifikasi({ anggota, galatMuat, proses, galat, onTerima, onTolak }) {
  if (galatMuat) return <Alert variant="error">{galatMuat}</Alert>;
  if (!anggota)
    return (
      <p className="flex items-center gap-2 text-sm text-[#667085]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
      </p>
    );

  const [labelTag, warnaTag] = TAG[anggota.status_akun] ?? TAG.menunggu;
  const menunggu = anggota.status_akun === 'menunggu';

  return (
    <section className={cn(kartu, 'flex h-full flex-col gap-3')} aria-labelledby="judul-panel">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="judul-panel" className="font-heading text-base font-bold text-[#101828]">
            Verifikasi
          </h2>
          <p className="truncate text-xs font-medium text-[#667085]">
            {anggota.kode_pendaftaran} · {anggota.nama_sesuai_ktp}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
            warnaTag,
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {labelTag}
        </span>
      </div>

      {/* shortcut: placeholder sampai endpoint berkas privat Atfal tersedia; tombol Perbesar/Putar ditambah bersama fotonya. */}
      <div className="flex h-[170px] flex-col items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#d1e5f7] to-[#e5f5eb] text-center">
        <IdCard className="size-10 text-[#2563eb]" aria-hidden />
        <p className="text-xs font-semibold text-[#101828]">Foto KTP</p>
        <p className="px-4 text-xs text-[#667085]">Belum dapat ditampilkan</p>
      </div>

      <dl className="space-y-3">
        <Baris label="Nama sesuai KTP">{anggota.nama_sesuai_ktp}</Baris>
        <Baris label="NIK">{anggota.nik_tersamar}</Baris>
        <Baris label="Alamat">{anggota.alamat}</Baris>
        <Baris label="Nomor HP">{anggota.nomor_telepon}</Baris>
        {anggota.kode_anggota && (
          <Baris label="Kode anggota" className="font-semibold whitespace-nowrap text-[#0b5d2a]">
            {anggota.kode_anggota}
          </Baris>
        )}
        {anggota.alasan_tolak && <Baris label="Alasan ditolak">{anggota.alasan_tolak}</Baris>}
      </dl>

      {menunggu && (
        <p className="text-xs text-[#667085]">
          Kode anggota dibuat otomatis saat pendaftaran diterima.
        </p>
      )}

      <div className="flex-1" />
      {galat && <Alert variant="error">{galat}</Alert>}

      {menunggu && (
        <div className="grid grid-cols-2 gap-2.5">
          <button onClick={onTolak} disabled={proses} className={cn(pill, warna.danger)}>
            Tolak
          </button>
          <button onClick={onTerima} disabled={proses} className={cn(pill, warna.lime)}>
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Terima
          </button>
        </div>
      )}
    </section>
  );
}
