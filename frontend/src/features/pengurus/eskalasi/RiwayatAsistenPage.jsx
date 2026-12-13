import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Select } from '@/components/ui/select';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { halamanDariUrl } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { kartu, pill, warna } from '../verifikasi/gaya';

/**
 * Riwayat percakapan asisten (FR-30) untuk pengurus: satu baris per pesan anggota.
 * NIK di pertanyaan sudah disamarkan saat disimpan; tanpa KTP/foto.
 */

// Batas halaman dari server (GET /asisten/riwayat: halaman maks. 10000).
const MAKS_HALAMAN = 10000;

const STATUS = {
  ok: ['Terjawab', 'bg-[#e7f6ec] text-[#059638]'],
  fallback: ['Cadangan', 'bg-[#fff7e6] text-[#7a4b00]'],
  galat: ['Galat', 'bg-[#fdecec] text-[#dc2626]'],
};

export function RiwayatAsistenPage() {
  useJudul('Riwayat Asisten', 'Pertanyaan anggota ke asisten virtual');
  // Aturan Pemantauan: cari, status, halaman di URL (?cari=&status=&hal=); 20 per halaman (server).
  const [params, setParams] = useSearchParams();
  const cari = params.get('cari') ?? '';
  const status = STATUS[params.get('status')] ? params.get('status') : '';
  const halaman = halamanDariUrl(params.get('hal'), MAKS_HALAMAN);
  const [kata, setKata] = useState(cari);
  const refDaftar = useRef(null);

  const kunci = `${cari}|${status}|${halaman}`;
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  useEffect(() => {
    let usang = false;
    const k = `${cari}|${status}|${halaman}`;
    const q = { halaman };
    if (cari) q.cari = cari;
    if (status) q.status = status;
    api.get('/asisten/riwayat', { params: q }).then(
      (r) => !usang && setHasil({ kunci: k, d: r.data.data }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [cari, status, halaman]);
  const kini = hasil?.kunci === kunci ? hasil : null;
  const data = kini?.d;
  const halamanTerakhir = data ? Math.max(1, Math.ceil(data.total / data.per_halaman)) : null;

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir → halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, params, setParams]);

  return (
    <section
      ref={refDaftar}
      className={`${kartu} scroll-mt-4 space-y-3`}
      aria-label="Riwayat percakapan asisten"
    >
      <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="flex min-w-0 gap-2"
        >
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-muted px-3.5">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={60}
              placeholder="Cari kode/nama anggota atau isi pertanyaan"
              className="w-full bg-transparent text-base outline-none sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'h-11 shrink-0 px-5')}>
            Cari
          </button>
        </form>
        <Select
          aria-label="Status jawaban"
          value={status}
          onChange={(e) => ubah('status', e.target.value)}
        >
          <option value="">Semua status</option>
          {Object.entries(STATUS).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </div>

      {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
      {!kini && <p className="text-sm text-muted-foreground">Memuat riwayat…</p>}
      {data?.percakapan.length === 0 && halaman <= halamanTerakhir && (
        <p className="text-sm text-muted-foreground">
          {cari || status ? 'Tidak ada percakapan yang cocok.' : 'Belum ada percakapan.'}
        </p>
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
      {data?.percakapan.length > 0 && (
        <Paginasi
          halaman={Math.min(halaman, halamanTerakhir)}
          jumlah={data.total}
          onGanti={gantiHalaman}
          satuan="percakapan"
          label="Halaman riwayat asisten"
          perHalaman={data.per_halaman}
        />
      )}
    </section>
  );
}
