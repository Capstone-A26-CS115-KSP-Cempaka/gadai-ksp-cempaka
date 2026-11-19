import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Loader2, UserPlus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { getPendaftaran } from './verifikasi/api';
import { kartu } from './verifikasi/gaya';

const hariIni = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

/**
 * Figma "02 Beranda" (60:184).
 * Hanya bagian yang datanya sudah ada di backend. Kartu ringkasan, tile transaksi/lelang,
 * Aksi Cepat, dan Aktivitas Terbaru ditambah bersama fiturnya (Minggu 2), tanpa "segera hadir".
 */
export function PengurusBeranda() {
  const [jumlah, setJumlah] = useState(null);
  const [galat, setGalat] = useState('');
  const [tanggal] = useState(() => hariIni.format(new Date()));

  useEffect(() => {
    getPendaftaran('menunggu').then(
      (d) => setJumlah(d.length),
      (e) => setGalat(e.message),
    );
  }, []);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-[#101828]">
          Halo, Pengurus
        </h1>
        <p className="text-sm text-[#667085]">{tanggal} · ringkasan operasional hari ini</p>
      </header>

      <section className={`${kartu} space-y-3`} aria-labelledby="judul-tindak">
        <h2 id="judul-tindak" className="font-heading text-base font-bold text-[#101828]">
          Perlu Tindak Lanjut
        </h2>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            to="/pengurus/verifikasi"
            className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-[#f5f7f6] p-3 hover:bg-[#eceeed]"
          >
            <span className="flex size-8.5 shrink-0 items-center justify-center rounded-full bg-[#e8f0fe] text-[#2563eb]">
              <UserPlus className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-heading text-xl font-bold tracking-tight text-[#101828]">
                {jumlah ?? <Loader2 className="my-1.5 size-4 animate-spin" aria-label="Memuat" />}
              </span>
              <span className="block text-xs font-medium text-[#667085]">Pendaftaran baru</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
