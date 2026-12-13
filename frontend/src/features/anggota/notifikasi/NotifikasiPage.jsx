import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCheck, ChevronRight } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ambilNotifikasi, tandaiDibaca, tandaiSemuaDibaca } from '@/api/notifikasi';
import { halamanDariUrl, PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { cn } from '@/lib/utils';
import { kelasBarTabPonsel, kelasTabPonsel } from '../Alur';
import { Kosong } from '../Ilustrasi';
import { TeksUtuh } from '../TeksUtuh';
import { useJudul } from '../useJudul';
import { gaya } from './gaya';
import { useNotifikasi } from './useNotifikasi';

/**
 * A05 Notifikasi: daftar per waktu, tab jenis, tandai dibaca, buka halaman terkait (FR-38).
 * Per halaman dari server, aturannya sama dengan Pemantauan pengurus: 20 per halaman, tab &
 * halaman di URL (?tab=, ?hal=), ganti tab kembali ke halaman 1.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const TAB = [
  ['semua', 'Semua'],
  ['pengajuan', 'Pengajuan'],
  ['gadai', 'Gadai'],
  ['pendaftaran', 'Pendaftaran'],
];

const hariWib = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(d));
const format = (opsi) => new Intl.DateTimeFormat('id-ID', { ...opsi, timeZone: 'Asia/Jakarta' });
const JAM = format({ hour: '2-digit', minute: '2-digit' });
const TANGGAL = format({ day: 'numeric', month: 'short' });
const LENGKAP = format({ dateStyle: 'long', timeStyle: 'short' });

/** Kelompok waktu menurut tanggal WIB. */
function kelompok(dibuat) {
  const selisih = Math.round(
    (Date.parse(hariWib(Date.now())) - Date.parse(hariWib(dibuat))) / 86_400_000,
  );
  if (selisih <= 0) return 'Hari ini';
  if (selisih === 1) return 'Kemarin';
  return selisih <= 7 ? 'Minggu ini' : 'Sebelumnya';
}

/** Satu notifikasi; klik menandai dibaca lalu membuka halaman terkait. */
function Baris({ n, onBuka }) {
  const [Ikon, warna] = gaya(n);
  const baru = ['Hari ini', 'Kemarin'].includes(kelompok(n.dibuat_pada));
  const waktu = new Date(n.dibuat_pada);
  return (
    <li>
      <button
        type="button"
        onClick={() => onBuka(n)}
        className={cn(
          'flex w-full items-center gap-4 rounded-2xl px-3.5 py-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:gap-3 sm:p-4',
          n.dibaca ? 'bg-muted hover:bg-border/60' : 'bg-[#e8f0fe] hover:bg-[#dbe7fd]',
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background">
          <Ikon className={cn('size-5', warna)} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-5 font-semibold wrap-break-word sm:text-base sm:leading-normal">
            {n.judul}
          </span>
          <span className="mt-0.5 block text-xs leading-4 font-medium wrap-break-word text-muted-foreground sm:mt-0 sm:text-sm sm:leading-normal sm:font-normal">
            <TeksUtuh>{n.pesan}</TeksUtuh>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 self-center text-xs text-muted-foreground">
          <time
            dateTime={n.dibuat_pada}
            title={`${LENGKAP.format(waktu)} WIB`}
            className="font-medium whitespace-nowrap sm:font-normal"
          >
            {/* Figma HP: jam tanpa "WIB" supaya muat di kanan. */}
            {baru ? JAM.format(waktu) : TANGGAL.format(waktu)}
            <span className="max-sm:hidden">{baru && ' WIB'}</span>
          </time>
          {!n.dibaca && (
            <span className="size-2 rounded-full bg-destructive max-sm:sr-only">
              <span className="sr-only">Belum dibaca</span>
            </span>
          )}
          <ChevronRight className="size-4 max-sm:hidden" aria-hidden />
        </span>
      </button>
    </li>
  );
}

export function NotifikasiPage() {
  useJudul('Notifikasi', 'Kabar terbaru untuk Anda');
  const navigate = useNavigate();
  const { belumDibaca, muat: muatJumlah, kurangiLokal } = useNotifikasi();
  const [params, setParams] = useSearchParams();
  const tab = TAB.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'semua';
  // Batas atas dari server (meta.total_halaman) baru diketahui setelah dimuat.
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [muatUlang, setMuatUlang] = useState(0);
  const [galatAksi, setGalatAksi] = useState(null);
  const refDaftar = useRef(null);

  const kunci = `${tab}|${halaman}`;
  useEffect(() => {
    let usang = false;
    const k = `${tab}|${halaman}`;
    ambilNotifikasi({ tab, page: halaman, limit: PER_HALAMAN }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [tab, halaman, muatUlang]);
  const kini = hasil?.kunci === kunci ? hasil : null;
  const data = kini?.d?.data;
  const meta = kini?.d?.meta;
  const halamanTerakhir = meta?.total_halaman;

  const ke = (t, h) => {
    const p = new URLSearchParams(params);
    if (t !== 'semua') p.set('tab', t);
    else p.delete('tab');
    if (h > 1) p.set('hal', String(h));
    else p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ke(tab, n);
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir → pindah ke halaman terakhir (sama dengan Pemantauan).
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, params, setParams]);

  // Tandai dibaca di layar lebih dulu supaya titik & lencana langsung hilang.
  const tandaiDiLayar = (cocok) =>
    setHasil((h) =>
      h?.d
        ? {
            ...h,
            d: { ...h.d, data: h.d.data.map((n) => (cocok(n) ? { ...n, dibaca: true } : n)) },
          }
        : h,
    );
  const buka = (n) => {
    if (!n.dibaca) {
      tandaiDiLayar((x) => x.id === n.id);
      kurangiLokal(1);
      tandaiDibaca(n.id).catch(muatJumlah); // gagal: ambil ulang supaya lencana kembali benar
    }
    if (n.tautan) navigate(n.tautan);
  };
  const semuaDibaca = async () => {
    setGalatAksi(null);
    tandaiDiLayar(() => true);
    kurangiLokal();
    try {
      await tandaiSemuaDibaca();
    } catch (err) {
      setGalatAksi(err.message);
      muatJumlah();
      setMuatUlang((x) => x + 1);
    }
  };

  if (!kini) return <p className="text-muted-foreground">Memuat notifikasi…</p>;
  if (kini.galat) return <Alert variant="error">{kini.galat}</Alert>;

  const barTab = (
    <div
      role="tablist"
      aria-label="Saring notifikasi"
      className={cn(
        'flex max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1',
        kelasBarTabPonsel,
      )}
    >
      {TAB.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={tab === k}
          onClick={() => tab !== k && ke(k, 1)}
          className={cn(
            'inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium',
            kelasTabPonsel,
            tab === k ? 'bg-secondary text-white' : 'hover:bg-muted max-sm:text-muted-foreground',
          )}
        >
          {label}
          {k === 'semua' && belumDibaca > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs text-secondary">
              {belumDibaca}
            </span>
          )}
        </button>
      ))}
    </div>
  );

  if (tab === 'semua' && meta.total === 0) {
    return (
      <section className="space-y-4 max-sm:space-y-5">
        {/* Figma MSA-11e: tab tetap tampil walau kosong. */}
        <div className="sm:hidden">{barTab}</div>
        <div className="rounded-3xl bg-background">
          <Kosong
            hero="hero-kosong-notifikasi"
            judul="Belum ada notifikasi"
            teks="Kabar soal pengajuan, jatuh tempo, dan pembayaran akan muncul di sini."
            aksi={
              <Link
                to="/anggota"
                className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95"
              >
                Ke Beranda
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  // Daftar sudah terbaru dulu, jadi urutan kelompok mengikuti urutan data.
  const perKelompok = new Map();
  for (const n of data) {
    const k = kelompok(n.dibuat_pada);
    perKelompok.set(k, [...(perKelompok.get(k) ?? []), n]);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {barTab}
        {/* Tab yang sedang kosong tidak perlu tombol ini. */}
        {data.length > 0 && (
          <Button
            variant="outline"
            className="ml-auto rounded-full max-sm:px-3 max-sm:text-xs"
            onClick={semuaDibaca}
            disabled={!belumDibaca}
          >
            <CheckCheck className="size-4" aria-hidden /> Tandai semua dibaca
          </Button>
        )}
      </div>

      {galatAksi && <Alert variant="error">{galatAksi}</Alert>}

      <div ref={refDaftar} className="scroll-mt-20 space-y-4 rounded-3xl bg-background p-4 sm:p-5">
        {!data.length && halaman <= halamanTerakhir && (
          <p className="py-14 text-center text-sm text-muted-foreground">
            Tidak ada notifikasi jenis ini.
          </p>
        )}
        {[...perKelompok].map(([judul, isi]) => (
          <div key={judul}>
            <h2 className="mb-2 px-1 font-sans text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {judul}
            </h2>
            <ul className="space-y-2">
              {isi.map((n) => (
                <Baris key={n.id} n={n} onBuka={buka} />
              ))}
            </ul>
          </div>
        ))}
        {data.length > 0 && (
          <Paginasi
            halaman={Math.min(halaman, halamanTerakhir)}
            jumlah={meta.total}
            onGanti={gantiHalaman}
            satuan="notifikasi"
            label="Halaman notifikasi"
          />
        )}
      </div>
    </section>
  );
}
