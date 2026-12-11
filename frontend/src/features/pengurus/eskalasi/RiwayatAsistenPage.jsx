import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Select } from '@/components/ui/select';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu } from '../verifikasi/gaya';

/**
 * Riwayat percakapan asisten (FR-30) untuk pengurus: satu baris per pesan anggota.
 * NIK di pertanyaan sudah disamarkan saat disimpan; tanpa KTP/foto.
 */

const STATUS = {
  ok: ['Terjawab', 'bg-[#e7f6ec] text-[#059638]'],
  fallback: ['Cadangan', 'bg-[#fff7e6] text-[#7a4b00]'],
  galat: ['Galat', 'bg-[#fdecec] text-[#dc2626]'],
};

export function RiwayatAsistenPage() {
  useJudul('Riwayat Asisten', 'Pertanyaan anggota ke asisten virtual');
  const [cari, setCari] = useState('');
  const [kata, setKata] = useState('');
  const [status, setStatus] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');

  // Pencarian dikirim 400 ms setelah berhenti mengetik.
  useEffect(() => {
    const t = setTimeout(() => {
      setKata(cari.trim());
      setHalaman(1);
    }, 400);
    return () => clearTimeout(t);
  }, [cari]);

  useEffect(() => {
    let usang = false;
    const params = { halaman };
    if (kata) params.cari = kata;
    if (status) params.status = status;
    api.get('/asisten/riwayat', { params }).then(
      (r) => {
        if (usang) return;
        setGalat('');
        setData(r.data.data);
      },
      (e) => !usang && setGalat(e.message),
    );
    return () => {
      usang = true;
    };
  }, [kata, status, halaman]);

  const jumlahHalaman = data ? Math.max(1, Math.ceil(data.total / data.per_halaman)) : 1;

  return (
    <section className={`${kartu} space-y-3`} aria-label="Riwayat percakapan asisten">
      <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
        <label className="flex min-h-11 items-center gap-2 rounded-full bg-muted px-3.5">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari</span>
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari kode/nama anggota atau isi pertanyaan"
            className="w-full bg-transparent text-base outline-none sm:text-sm"
          />
        </label>
        <Select
          aria-label="Status jawaban"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setHalaman(1);
          }}
        >
          <option value="">Semua status</option>
          {Object.entries(STATUS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </div>

      {galat && <Alert variant="error">{galat}</Alert>}
      {!data && !galat && <p className="text-sm text-muted-foreground">Memuat riwayat…</p>}
      {data?.percakapan.length === 0 && (
        <p className="text-sm text-muted-foreground">Belum ada percakapan.</p>
      )}
      {data?.percakapan.length > 0 && (
        <ul className="space-y-2">
          {data.percakapan.map((c) => {
            const [label, kelas] = STATUS[c.status] ?? [c.status, 'bg-muted'];
            return (
              <li key={c.id} className="space-y-2 rounded-2xl border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-[#0b5d2a]">
                    {c.anggota?.kode_anggota ?? '-'}
                  </span>
                  <span>{c.anggota?.nama_sesuai_ktp}</span>
                  <span className="ml-auto">{formatTanggalJam(c.dibuat_pada)}</span>
                  <span className={cn('rounded-full px-2.5 py-0.5 font-semibold', kelas)}>
                    {label}
                  </span>
                </div>
                <p className="wrap-break-word text-[#101828]">
                  <b>Anggota:</b> {c.pertanyaan}
                </p>
                <p className="wrap-break-word text-[#475467]">
                  <b>Asisten:</b> {c.jawaban}
                </p>
                <p className="text-xs text-muted-foreground">
                  Topik {c.intent.replaceAll('_', ' ')}
                  {c.sumber && `, sumber ${c.sumber}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.total > data.per_halaman && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <button
            type="button"
            disabled={halaman <= 1}
            onClick={() => setHalaman((h) => h - 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:opacity-50"
          >
            Sebelumnya
          </button>
          <span className="text-muted-foreground">
            Halaman {halaman} dari {jumlahHalaman}
          </span>
          <button
            type="button"
            disabled={halaman >= jumlahHalaman}
            onClick={() => setHalaman((h) => h + 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:opacity-50"
          >
            Berikutnya
          </button>
        </div>
      )}
    </section>
  );
}
