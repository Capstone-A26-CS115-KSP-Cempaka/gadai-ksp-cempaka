import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Phone, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { jumlahHalaman } from '@/features/pengurus/pemantauan/halaman';
import { Pilihan } from './KartuAnalitik';
import { angka, juta, tanggalPendek, waktuBatas } from './format';
import { useAnggotaRfm } from './useAnalitik';

/**
 * Daftar anggota satu segmen RFM untuk dihubungi kembali (rekomendasi notebook no. 7).
 * Data pribadi (nama, telepon), hanya untuk Pemilik. Urut total pinjaman terbesar.
 * 10 anggota per halaman (Paginasi yang sama dengan daftar prioritas Pemantauan); ganti segmen
 * kembali ke halaman 1.
 * Modul: pemilik/analitik · Penanggung jawab: Patrich
 */

const SEGMEN = [
  ['pasif-tinggi', 'Pasif Bernilai Tinggi'],
  ['aktif-tinggi', 'Aktif Bernilai Tinggi'],
  ['pasif-rendah', 'Pasif Bernilai Rendah'],
  ['aktif-rendah', 'Aktif Bernilai Rendah'],
];

const PER_HALAMAN = 10;

export function DaftarAnggotaRfm({ bulanAkhir, versi = 0, onTutup }) {
  const [segmen, setSegmen] = useState('pasif-tinggi');
  const [pilihanHalaman, setHalaman] = useState(1);
  const hasil = useAnggotaRfm(segmen, bulanAkhir, versi);
  const { data, memuat, galat, muatUlang } = hasil;
  const ref = useRef(null);

  // Dibatasi ke halaman terakhir: pembaruan latar bisa membuat daftar lebih pendek.
  const jumlah = data?.anggota.length ?? 0;
  const halaman = Math.min(pilihanHalaman, jumlahHalaman(jumlah, PER_HALAMAN));
  const awal = (halaman - 1) * PER_HALAMAN;
  const tampil = data?.anggota.slice(awal, awal + PER_HALAMAN) ?? [];

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const gantiSegmen = (s) => {
    setSegmen(s);
    setHalaman(1);
  };

  // Ganti halaman dari tombol di bawah daftar: gulir ke awal daftar bila sudah tidak terlihat.
  const gantiHalaman = (n) => {
    setHalaman(n);
    if (ref.current && ref.current.getBoundingClientRect().top < 0)
      ref.current.scrollIntoView({ block: 'start' });
  };

  return (
    <section
      ref={ref}
      aria-labelledby="judul-daftar-rfm"
      aria-busy={memuat}
      className="scroll-mt-4 rounded-2xl bg-white p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="judul-daftar-rfm" className="text-sm font-semibold">
            Daftar Anggota per Segmen
          </h2>
          {data && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {angka(data.jumlah)} anggota {data.segmen}, per {waktuBatas(data.periode)} · urut
              total pinjaman terbesar
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup daftar anggota"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted sm:size-9"
        >
          <X className="size-4" />
        </button>
      </div>

      <Pilihan
        nilai={segmen}
        opsi={SEGMEN}
        onUbah={gantiSegmen}
        label="Pilih segmen"
        className="mt-3 w-fit max-w-full flex-wrap"
      />

      <div className={memuat && data ? 'mt-3 opacity-60' : 'mt-3'}>
        {galat ? (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-muted px-4 py-8 text-center">
            <AlertCircle className="size-6 text-destructive" aria-hidden />
            <p className="text-sm">
              <span className="font-semibold">Daftar belum dapat dimuat.</span>{' '}
              <span className="text-muted-foreground">{galat}</span>
            </p>
            <Button variant="outline" loading={memuat} onClick={muatUlang}>
              {!memuat && <RefreshCw className="size-4" aria-hidden />} Coba lagi
            </Button>
          </div>
        ) : !data ? (
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        ) : !data.anggota.length ? (
          <p className="rounded-xl bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
            Tidak ada anggota di segmen ini.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-border">
              <Tabel anggota={tampil} />
              <DaftarHp anggota={tampil} />
            </div>
            <Paginasi
              halaman={halaman}
              jumlah={jumlah}
              onGanti={gantiHalaman}
              satuan="anggota"
              label="Halaman daftar anggota"
              perHalaman={PER_HALAMAN}
            />
          </div>
        )}
      </div>
    </section>
  );
}

function Telepon({ nomor }) {
  if (!nomor) return <span className="text-muted-foreground">-</span>;
  return (
    <a
      href={`tel:${nomor}`}
      className="inline-flex min-h-11 items-center gap-1.5 font-medium text-[#0B5D2A] hover:underline sm:min-h-0"
    >
      <Phone className="size-3.5" aria-hidden /> {nomor}
    </a>
  );
}

const terakhir = (a) => `${tanggalPendek(a.gadai_terakhir)} · ${angka(a.hari_sejak)} hari lalu`;

/** Laptop: tabel, satu halaman (10 anggota). */
function Tabel({ anggota }) {
  return (
    <table className="hidden w-full text-left text-sm sm:table">
      <thead className="bg-[#F5F7F6] text-xs text-muted-foreground">
        <tr>
          <th className="px-3 py-2 font-medium">Anggota</th>
          <th className="px-3 py-2 font-medium">Telepon</th>
          <th className="px-3 py-2 font-medium">Gadai terakhir</th>
          <th className="px-3 py-2 text-right font-medium">Jumlah gadai</th>
          <th className="px-3 py-2 text-right font-medium">Total pinjaman</th>
          <th className="px-3 py-2 text-right font-medium">Gadai aktif</th>
        </tr>
      </thead>
      <tbody>
        {anggota.map((a, i) => (
          <tr key={a.kode_anggota ?? i} className="border-t border-border">
            <td className="px-3 py-2">
              <p className="font-medium">{a.nama ?? '-'}</p>
              <p className="text-xs text-muted-foreground">{a.kode_anggota ?? '-'}</p>
            </td>
            <td className="px-3 py-2">
              <Telepon nomor={a.nomor_telepon} />
            </td>
            <td className="px-3 py-2 whitespace-nowrap">{terakhir(a)}</td>
            <td className="px-3 py-2 text-right tabular-nums">{angka(a.jumlah_gadai)}</td>
            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
              {juta(a.total_pinjaman, 1)}
            </td>
            <td className="px-3 py-2 text-right tabular-nums">{angka(a.gadai_aktif)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** HP: satu kartu per anggota. */
function DaftarHp({ anggota }) {
  return (
    <ul className="divide-y divide-border sm:hidden">
      {anggota.map((a, i) => (
        <li key={a.kode_anggota ?? i} className="px-3 py-2 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 truncate font-medium">{a.nama ?? '-'}</p>
            <p className="shrink-0 font-semibold tabular-nums">{juta(a.total_pinjaman, 1)}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            {a.kode_anggota ?? '-'} · {angka(a.jumlah_gadai)} gadai · {angka(a.gadai_aktif)} aktif
          </p>
          <p className="text-xs text-muted-foreground">Terakhir {terakhir(a)}</p>
          <Telepon nomor={a.nomor_telepon} />
        </li>
      ))}
    </ul>
  );
}
