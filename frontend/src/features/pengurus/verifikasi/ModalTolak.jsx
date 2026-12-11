import { useState } from 'react';
import { IdCard, Loader2, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { pill, warna } from './gaya';

const PILIHAN = [
  'Foto KTP tidak terbaca',
  'Nama tidak sesuai KTP',
  'NIK sudah terdaftar',
  'Lainnya',
];

// Figma: "Modal — Tolak Pendaftaran" (94:3337).
// Pilihan + pesan digabung jadi satu `alasan` karena backend hanya punya kolom alasan_tolak.
export function ModalTolak({ anggota, proses, galat, onBatal, onKirim }) {
  const [pilihan, setPilihan] = useState(PILIHAN[0]);
  const [pesan, setPesan] = useState('');

  const alasan =
    pilihan === 'Lainnya' ? pesan.trim() : [pilihan, pesan.trim()].filter(Boolean).join(' — ');
  const valid = alasan.length >= 5;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-tolak"
        className="max-h-dvh w-full max-w-110 space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-6 shadow-[0_24px_48px_-8px_rgba(15,26,20,0.18)] sm:rounded-3xl"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#fdecec] text-[#dc2626]">
            <IdCard className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="judul-tolak"
              className="font-heading text-xl font-bold tracking-tight text-[#101828]"
            >
              Tolak pendaftaran
            </h2>
            <p className="truncate text-xs font-medium text-[#667085]">
              {anggota.kode_pendaftaran} · {anggota.nama_sesuai_ktp}
            </p>
          </div>
          <button
            onClick={onBatal}
            disabled={proses}
            aria-label="Tutup"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#f5f7f6]"
          >
            <X className="size-4" />
          </button>
        </div>

        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-[#101828]">Alasan (wajib)</legend>
          <div className="flex flex-wrap gap-1.5">
            {PILIHAN.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pilihan === p}
                onClick={() => setPilihan(p)}
                className={cn(
                  'min-h-11 rounded-full px-3 text-xs font-semibold',
                  pilihan === p ? warna.gelap : 'bg-[#f5f7f6] text-[#667085]',
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="pesan-tolak" className="block text-xs font-semibold text-[#101828]">
            Pesan untuk calon anggota{pilihan === 'Lainnya' ? ' (wajib)' : ' (opsional)'}
          </label>
          <textarea
            id="pesan-tolak"
            rows={2}
            maxLength={pilihan === 'Lainnya' ? 200 : 200 - pilihan.length - 3} // gabungan "pilihan — pesan" ≤ 200 (kolom alasan_tolak)
            value={pesan}
            onChange={(e) => setPesan(e.target.value)}
            placeholder="Contoh: Foto KTP buram di bagian NIK. Silakan unggah ulang foto yang lebih terang."
            className="w-full rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base text-[#101828] outline-none focus:border-[#059638] sm:text-sm"
          />
        </div>

        {galat && <Alert variant="error">{galat}</Alert>}

        <div className="grid grid-cols-2 gap-2.5">
          <button onClick={onBatal} disabled={proses} className={cn(pill, warna.soft)}>
            Batal
          </button>
          <button
            onClick={() => onKirim(alasan)}
            disabled={!valid || proses}
            className={cn(pill, warna.danger, 'px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Tolak Pendaftaran
          </button>
        </div>
        {!valid && <p className="text-xs text-[#667085]">Tulis pesan minimal 5 karakter.</p>}
      </div>
    </div>
  );
}
