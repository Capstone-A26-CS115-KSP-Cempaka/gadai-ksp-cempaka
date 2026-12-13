import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, History, Loader2, MessageSquare, SendHorizontal } from 'lucide-react';
import {
  ambilEskalasi,
  ambilEskalasiHalaman,
  ambilSesiEskalasi,
  balasEskalasi,
  tandaiSelesai,
} from '@/api/eskalasi';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { HITUNG_BERUBAH } from '../PengurusLayout';
import { KepalaAlur } from '../alur';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { sisaWaktu, waktuAktivitas } from '../waktu';

/**
 * Pesan Anggota: obrolan langsung dengan anggota yang pertanyaannya tidak bisa dijawab asisten (FR-29).
 * Modul: pengurus · Penanggung jawab: Hafizh (sesi obrolan: Daniel)
 * Sesi hanya di jam kerja, paling lama 2 jam. Setelah ditandai selesai atau waktunya habis, anggota
 * kembali dilayani asisten. Daftar & obrolan diperbarui berkala (tanpa websocket).
 */

const MAKS_ISI = 1000;
const JEDA_DAFTAR = 10_000;
const JEDA_SESI = 5_000;
const TAB = [
  ['terbuka', 'Terbuka'],
  ['selesai', 'Selesai'],
];
const STATUS = {
  menunggu: ['Menunggu balasan', 'bg-[#fdecec] text-[#dc2626]'],
  aktif: ['Aktif', 'bg-[#e7f6ec] text-[#059638]'],
  selesai: ['Selesai', 'bg-[#f5f7f6] text-[#667085]'],
  kedaluwarsa: ['Waktu habis', 'bg-[#fef4e2] text-[#d97706]'],
};
const terbuka = (s) => s === 'menunggu' || s === 'aktif';
/** Daftar & badge menu dimuat ulang langsung setelah status sesi berubah. */
const kabariBerubah = () => window.dispatchEvent(new Event(HITUNG_BERUBAH));

/** Memanggil `fn` sekarang lalu tiap `jeda` ms selama komponen tampil. */
function useBerkala(fn, jeda) {
  useEffect(() => {
    fn();
    const t = setInterval(fn, jeda);
    return () => clearInterval(t);
  }, [fn, jeda]);
}

const inisial = (nama) =>
  nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function Status({ status }) {
  const [label, gaya] = STATUS[status] ?? [status, ''];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

/**
 * Terbuka: semua sesi (sedikit karena dibatasi jam kerja), diperbarui tiap 10 detik.
 * Selesai: per halaman dari server seperti Pemantauan (20 per halaman, ?hal= di URL).
 */
function Daftar({ status }) {
  const [params, setParams] = useSearchParams();
  const selesai = status === 'selesai';
  const halaman = selesai ? halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER) : 1;
  const kunci = `${status}|${halaman}`;
  const [hasil, setHasil] = useState(null); // { kunci, d, meta? } | { kunci, galat }
  const refDaftar = useRef(null);
  // Kunci permintaan terbaru: jawaban dari tab/halaman yang sudah ditinggalkan diabaikan.
  const terakhir = useRef(null);
  const muat = useCallback(() => {
    const k = `${status}|${halaman}`;
    terakhir.current = k;
    const ambil = selesai
      ? ambilEskalasiHalaman(status, halaman, PER_HALAMAN).then((r) => ({
          d: r.data,
          meta: r.meta,
        }))
      : ambilEskalasi(status).then((d) => ({ d }));
    ambil.then(
      (r) => terakhir.current === k && setHasil({ kunci: k, ...r }),
      (err) =>
        terakhir.current === k &&
        setHasil((h) => (h?.kunci === k && h.d ? h : { kunci: k, galat: err.message })),
    );
  }, [status, halaman, selesai]);
  useEffect(() => {
    muat();
    if (selesai) return;
    const t = setInterval(muat, JEDA_DAFTAR);
    return () => clearInterval(t);
  }, [muat, selesai]);
  useEffect(() => {
    window.addEventListener(HITUNG_BERUBAH, muat);
    return () => window.removeEventListener(HITUNG_BERUBAH, muat);
  }, [muat]);
  const kini = hasil?.kunci === kunci ? hasil : null;
  const halamanTerakhir = kini?.meta?.total_halaman;
  const gantiHalaman = (n) => {
    setParams(n > 1 ? { status, hal: String(n) } : { status }, { replace: true });
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir → pindah ke halaman terakhir (sama dengan Pemantauan).
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir)
      setParams(halamanTerakhir > 1 ? { status, hal: String(halamanTerakhir) } : { status }, {
        replace: true,
      });
  }, [status, halaman, halamanTerakhir, setParams]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex w-fit gap-1 rounded-full bg-white p-1">
          {TAB.map(([nilai, label]) => (
            <button
              key={nilai}
              type="button"
              role="tab"
              aria-selected={status === nilai}
              onClick={() => setParams(nilai === 'terbuka' ? {} : { status: nilai })}
              className={cn(
                'min-h-10 rounded-full px-4 text-sm font-semibold',
                status === nilai ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Link to="/pengurus/riwayat-asisten" className={cn(pill, 'bg-white text-[#101828]')}>
          <History className="size-4" aria-hidden /> Riwayat asisten
        </Link>
      </div>

      <section
        ref={refDaftar}
        className={cn(kartu, 'scroll-mt-4 space-y-2 p-4 sm:p-5')}
        aria-label="Daftar pesan"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && (
          <Loader2
            className="mx-auto my-6 size-6 animate-spin text-[#667085]"
            aria-label="Memuat"
          />
        )}
        {kini?.d?.length === 0 && !(halamanTerakhir && halaman > halamanTerakhir) && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <MessageSquare className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {status === 'terbuka'
                ? 'Tidak ada pesan yang perlu dibalas'
                : 'Belum ada sesi selesai'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {status === 'terbuka'
                ? 'Pertanyaan yang tidak bisa dijawab asisten akan muncul di sini.'
                : 'Sesi yang ditandai selesai atau waktunya habis akan muncul di sini.'}
            </p>
          </div>
        )}
        {kini?.d?.length > 0 && (
          <ul className="space-y-2">
            {kini.d.map((e) => (
              <li
                key={e.id}
                className="relative flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-[#f5f7f6] px-3.5 py-2.5 max-sm:flex-nowrap max-sm:items-start max-sm:py-3"
              >
                {/* HP (Figma MS-36): avatar inisial, jam di kanan atas, seluruh baris bisa diklik. */}
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0e2a1a] text-sm font-semibold text-[#99ff00] sm:hidden">
                  {inisial(e.anggota.nama)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-[#101828]">
                      {e.anggota.nama}
                    </span>
                    <Status status={e.status} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-[#667085]">
                    {e.pesan_terakhir?.dari === 'pengurus' && 'Anda: '}
                    {e.pesan_terakhir?.isi ?? e.ringkasan}
                  </span>
                </span>
                <span className="text-xs text-[#667085] max-sm:shrink-0 max-sm:pt-0.5">
                  {terbuka(e.status)
                    ? `Sisa ${sisaWaktu(e.berakhir_pada)}`
                    : waktuAktivitas(e.ditangani_pada ?? e.berakhir_pada)}
                </span>
                <Link
                  to={`/pengurus/pesan-anggota/${e.id}${params.toString() ? `?${params}` : ''}`}
                  aria-label={`${terbuka(e.status) ? 'Balas' : 'Lihat'} pesan ${e.anggota.nama}`}
                  className={cn(
                    pill,
                    terbuka(e.status) ? warna.lime : warna.soft,
                    'px-5 max-sm:absolute max-sm:inset-0 max-sm:h-auto max-sm:rounded-2xl max-sm:bg-transparent max-sm:text-transparent max-sm:hover:bg-transparent',
                  )}
                >
                  {terbuka(e.status) ? 'Balas' : 'Lihat'}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {kini?.meta && kini.d.length > 0 && (
          <Paginasi
            halaman={Math.min(halaman, halamanTerakhir)}
            jumlah={kini.meta.total}
            onGanti={gantiHalaman}
            satuan="sesi"
            label="Halaman sesi selesai"
          />
        )}
      </section>
    </div>
  );
}

function Obrolan({ id }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sesi, setSesi] = useState(null);
  const [galat, setGalat] = useState('');
  const [teks, setTeks] = useState('');
  const [proses, setProses] = useState(''); // '' | 'kirim' | 'selesai'
  const [info, setInfo] = useState('');
  const layar = useRef(null);

  const muat = useCallback(() => {
    ambilSesiEskalasi(id).then(
      (s) => {
        setSesi(s);
        setGalat('');
      },
      (err) => setGalat(err.message),
    );
  }, [id]);
  useBerkala(muat, JEDA_SESI);

  const jumlahPesan = sesi?.pesan.length;
  useEffect(() => {
    if (layar.current) layar.current.scrollTop = layar.current.scrollHeight;
  }, [jumlahPesan]);

  async function kirim(e) {
    e.preventDefault();
    const isi = teks.trim();
    if (!isi || proses) return;
    setProses('kirim');
    setGalat('');
    try {
      setSesi(await balasEskalasi(id, isi));
      setTeks('');
      kabariBerubah(); // menunggu → aktif
    } catch (err) {
      setGalat(err.message);
      muat();
    } finally {
      setProses('');
    }
  }

  async function selesai() {
    setProses('selesai');
    setGalat('');
    try {
      setSesi(await tandaiSelesai(id));
      setInfo('Sesi ditandai selesai. Anggota kembali dilayani asisten.');
      kabariBerubah();
    } catch (err) {
      setGalat(err.message);
      muat();
    } finally {
      setProses('');
    }
  }

  const kembali = () => navigate(`/pengurus/pesan-anggota?${params}`);

  const kepala = <KepalaAlur label="Daftar pesan" onKembali={kembali} />;
  if (!sesi) {
    return (
      <div className="space-y-4">
        {kepala}
        <section className={cn(kartu, 'flex items-center justify-center p-6')}>
          {galat ? (
            <Alert variant="error">{galat}</Alert>
          ) : (
            <Loader2 className="size-6 animate-spin text-[#667085]" aria-label="Memuat" />
          )}
        </section>
      </div>
    );
  }

  const bisa = terbuka(sesi.status);
  const tombolSelesai = (kelas) =>
    bisa && (
      <button
        type="button"
        onClick={selesai}
        disabled={!!proses}
        aria-label="Tandai selesai"
        className={kelas}
      >
        {proses === 'selesai' ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Check className="size-4" aria-hidden />
        )}
        <span className="max-sm:sr-only">Tandai selesai</span>
      </button>
    );
  return (
    // HP (Figma MS-37): obrolan layar penuh dengan kepala sendiri.
    <div className="flex flex-col gap-4 max-sm:fixed max-sm:inset-0 max-sm:z-40 max-sm:m-0 max-sm:gap-0 max-sm:bg-[#f5f7f6] lg:h-[calc(100dvh-9rem)] lg:min-h-120">
      {kepala}
      <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-[#e4e7ec] bg-white px-3 sm:hidden">
        <button
          type="button"
          onClick={kembali}
          aria-label="Kembali ke daftar pesan"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-[#f5f7f6]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0e2a1a] text-sm font-semibold text-[#99ff00]">
          {inisial(sesi.anggota.nama)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#101828]">{sesi.anggota.nama}</p>
          <p className="truncate text-xs text-[#667085]">
            {sesi.anggota.kode_anggota ?? '-'}, {(STATUS[sesi.status] ?? [sesi.status])[0]}
          </p>
        </div>
        {tombolSelesai(
          'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-[#101828] hover:bg-[#f5f7f6] disabled:opacity-60',
        )}
      </div>
      <section
        className={cn(
          kartu,
          'flex min-h-0 flex-1 flex-col gap-3 p-4 max-sm:rounded-none max-sm:bg-transparent max-sm:p-0 sm:p-5',
        )}
        aria-label="Obrolan"
      >
        <div className="flex items-start gap-2 max-sm:hidden">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-heading font-bold text-[#101828]">
              {sesi.anggota.nama} <Status status={sesi.status} />
            </p>
            <p className="text-xs text-[#667085]">
              {sesi.anggota.kode_anggota ?? '-'}, Dibuka {formatTanggalJam(sesi.dibuka_pada)}
              {bisa
                ? `, sisa ${sisaWaktu(sesi.berakhir_pada)}`
                : sesi.ditangani_oleh && `, ditangani ${sesi.ditangani_oleh}`}
            </p>
          </div>
          {tombolSelesai(cn(pill, warna.lime, 'shrink-0 px-4'))}
        </div>

        {sesi.asisten && (
          <details className="rounded-2xl bg-[#f5f7f6] px-3 text-sm max-sm:mx-3 max-sm:mt-2 max-sm:bg-white">
            <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-[#101828]">
              Jawaban asisten sebelumnya
            </summary>
            <dl className="space-y-2 pb-3 text-[#667085]">
              <div>
                <dt className="text-xs font-semibold text-[#101828]">Pertanyaan anggota</dt>
                <dd className="wrap-break-word whitespace-pre-line">
                  {sesi.asisten.pertanyaan || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#101828]">Jawaban asisten</dt>
                <dd className="wrap-break-word whitespace-pre-line">
                  {sesi.asisten.jawaban?.trim() || 'Asisten tidak memberi jawaban.'}
                </dd>
              </div>
            </dl>
          </details>
        )}

        {info && (
          <div className="max-sm:mx-3">
            <Alert variant="success">{info}</Alert>
          </div>
        )}
        {galat && (
          <div className="max-sm:mx-3">
            <Alert variant="error">{galat}</Alert>
          </div>
        )}

        <ul
          ref={layar}
          role="log"
          aria-label="Pesan"
          className="min-h-60 flex-1 space-y-2 overflow-y-auto rounded-2xl bg-[#f5f7f6] p-3 max-sm:min-h-0 max-sm:rounded-none"
        >
          {sesi.pesan.map((p) => {
            const saya = p.dari === 'pengurus';
            return (
              <li key={p.id} className={cn('flex flex-col', saya ? 'items-end' : 'items-start')}>
                <p
                  className={cn(
                    'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm wrap-break-word whitespace-pre-line',
                    saya ? 'bg-[#0e2a1a] text-white' : 'bg-white text-[#101828]',
                  )}
                >
                  {p.isi}
                </p>
                <span className="mt-0.5 px-1 text-xs text-[#667085]">
                  {saya && <span className="mr-2">{p.pengirim}</span>}
                  {waktuAktivitas(p.dibuat_pada)}
                </span>
              </li>
            );
          })}
        </ul>

        {bisa ? (
          <form
            onSubmit={kirim}
            className="flex items-end gap-2 max-sm:border-t max-sm:border-[#e4e7ec] max-sm:bg-white max-sm:p-2"
          >
            <label htmlFor="balasan" className="sr-only">
              Tulis balasan
            </label>
            <textarea
              id="balasan"
              rows={1}
              value={teks}
              maxLength={MAKS_ISI}
              onChange={(e) => setTeks(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) kirim(e);
              }}
              placeholder="Tulis balasan untuk anggota…"
              className="min-h-11 flex-1 resize-none rounded-full border border-[#e4e7ec] px-4 py-2.5 text-base focus:ring-2 focus:ring-[#0b5d2a] focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              aria-label="Kirim balasan"
              disabled={!teks.trim() || !!proses}
              className={cn(pill, warna.lime, 'size-11 shrink-0 px-0')}
            >
              {proses === 'kirim' ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                <SendHorizontal className="size-5" aria-hidden />
              )}
            </button>
          </form>
        ) : (
          <p className="rounded-2xl bg-[#f5f7f6] p-3 text-center text-xs text-[#667085] max-sm:rounded-none max-sm:bg-white">
            Sesi sudah {sesi.status === 'selesai' ? 'selesai' : 'berakhir karena waktunya habis'}.
            Anggota kembali dilayani asisten.
          </p>
        )}
      </section>
    </div>
  );
}

export function PesanAnggotaPage() {
  useJudul('Pesan Anggota', 'Jawab langsung pertanyaan yang tidak bisa dijawab asisten');
  const { id } = useParams();
  const [params] = useSearchParams();
  const status = params.get('status') === 'selesai' ? 'selesai' : 'terbuka';
  const idSesi = id ? Number(id) : null;
  // Figma S-36/S-37: daftar dan obrolan bergantian satu layar penuh.

  return idSesi ? <Obrolan key={idSesi} id={idSesi} /> : <Daftar status={status} />;
}
