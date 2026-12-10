import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, SendHorizontal } from 'lucide-react';
import { ambilEskalasi, ambilSesiEskalasi, balasEskalasi, tandaiSelesai } from '@/api/eskalasi';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { HITUNG_BERUBAH } from '../PengurusLayout';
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

function Status({ status }) {
  const [label, gaya] = STATUS[status] ?? [status, ''];
  return (
    <span
      className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', gaya)}
    >
      {label}
    </span>
  );
}

function Daftar({ status, aktifId }) {
  const [, setParams] = useSearchParams();
  const [hasil, setHasil] = useState(null); // { status, d } | { status, galat }
  const muat = useCallback(() => {
    ambilEskalasi(status).then(
      (d) => setHasil({ status, d }),
      (err) => setHasil((h) => (h?.status === status && h.d ? h : { status, galat: err.message })),
    );
  }, [status]);
  useBerkala(muat, JEDA_DAFTAR);
  useEffect(() => {
    window.addEventListener(HITUNG_BERUBAH, muat);
    return () => window.removeEventListener(HITUNG_BERUBAH, muat);
  }, [muat]);
  const kini = hasil?.status === status ? hasil : null;

  return (
    <section
      className={cn(kartu, 'flex min-h-0 w-full flex-col gap-3 p-4')}
      aria-label="Daftar pesan"
    >
      <div role="tablist" className="flex gap-1 rounded-full bg-[#f5f7f6] p-1">
        {TAB.map(([nilai, label]) => (
          <button
            key={nilai}
            role="tab"
            aria-selected={status === nilai}
            onClick={() => setParams(nilai === 'terbuka' ? {} : { status: nilai })}
            className={cn(
              'min-h-11 flex-1 rounded-full px-4 text-sm font-semibold',
              status === nilai ? warna.gelap : 'text-[#667085]',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
      {!kini && (
        <Loader2 className="mx-auto my-6 size-6 animate-spin text-[#667085]" aria-label="Memuat" />
      )}
      {kini?.d?.length === 0 && (
        <p className="py-6 text-center text-sm text-[#667085]">
          {status === 'terbuka' ? 'Tidak ada pesan yang perlu dibalas.' : 'Belum ada sesi selesai.'}
        </p>
      )}
      <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {kini?.d?.map((e) => (
          <li key={e.id}>
            <Link
              to={`/pengurus/pesan-anggota/${e.id}${status === 'selesai' ? '?status=selesai' : ''}`}
              className={cn(
                'block rounded-2xl p-3 hover:bg-[#f5f7f6]',
                e.id === aktifId && 'bg-[#f5f7f6]',
              )}
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#101828]">
                  {e.anggota.nama}
                </span>
                <Status status={e.status} />
              </span>
              <span className="mt-0.5 block truncate text-xs text-[#667085]">
                {e.pesan_terakhir?.dari === 'pengurus' && 'Anda: '}
                {e.pesan_terakhir?.isi ?? e.ringkasan}
              </span>
              <span className="mt-0.5 block text-xs text-[#667085]">
                {terbuka(e.status)
                  ? `Sisa ${sisaWaktu(e.berakhir_pada)}`
                  : waktuAktivitas(e.ditangani_pada ?? e.berakhir_pada)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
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

  if (!sesi) {
    return (
      <section className={cn(kartu, 'flex items-center justify-center')}>
        {galat ? (
          <Alert variant="error">{galat}</Alert>
        ) : (
          <Loader2 className="size-6 animate-spin text-[#667085]" aria-label="Memuat" />
        )}
      </section>
    );
  }

  const bisa = terbuka(sesi.status);
  return (
    <section className={cn(kartu, 'flex min-h-0 flex-col gap-3 p-4')} aria-label="Obrolan">
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={kembali}
          aria-label="Kembali ke daftar"
          className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-[#f5f7f6] lg:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-heading font-bold text-[#101828]">
            {sesi.anggota.nama} <Status status={sesi.status} />
          </p>
          <p className="text-xs text-[#667085]">{sesi.anggota.kode_anggota ?? '-'}</p>
          <p className="text-xs text-[#667085]">
            Dibuka {formatTanggalJam(sesi.dibuka_pada)}
            {bisa
              ? `, sisa ${sisaWaktu(sesi.berakhir_pada)}`
              : sesi.ditangani_oleh && `, ditangani ${sesi.ditangani_oleh}`}
          </p>
        </div>
        {bisa && (
          <button
            type="button"
            onClick={selesai}
            disabled={!!proses}
            className={cn(pill, warna.lime, 'shrink-0 px-4')}
          >
            {proses === 'selesai' ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
            <span className="max-sm:sr-only">Tandai selesai</span>
          </button>
        )}
      </div>

      {sesi.asisten && (
        <details className="rounded-2xl bg-[#f5f7f6] px-3 text-sm">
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

      {info && <Alert variant="success">{info}</Alert>}
      {galat && <Alert variant="error">{galat}</Alert>}

      <ul
        ref={layar}
        role="log"
        aria-label="Pesan"
        className="min-h-60 flex-1 space-y-2 overflow-y-auto rounded-2xl bg-[#f5f7f6] p-3"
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
        <form onSubmit={kirim} className="flex items-end gap-2">
          <label htmlFor="balasan" className="sr-only">
            Tulis balasan
          </label>
          <textarea
            id="balasan"
            rows={2}
            value={teks}
            maxLength={MAKS_ISI}
            onChange={(e) => setTeks(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) kirim(e);
            }}
            placeholder="Tulis balasan untuk anggota…"
            className="min-h-11 flex-1 resize-none rounded-2xl border border-[#e4e7ec] px-4 py-2.5 text-base focus:ring-2 focus:ring-[#0b5d2a] focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            aria-label="Kirim balasan"
            disabled={!teks.trim() || !!proses}
            className={cn(pill, warna.gelap, 'size-11 shrink-0 px-0')}
          >
            {proses === 'kirim' ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : (
              <SendHorizontal className="size-5" aria-hidden />
            )}
          </button>
        </form>
      ) : (
        <p className="rounded-2xl bg-[#f5f7f6] p-3 text-center text-xs text-[#667085]">
          Sesi sudah {sesi.status === 'selesai' ? 'selesai' : 'berakhir karena waktunya habis'}.
          Anggota kembali dilayani asisten.
        </p>
      )}
    </section>
  );
}

export function PesanAnggotaPage() {
  useJudul('Pesan Anggota', 'Jawab langsung pertanyaan yang tidak bisa dijawab asisten');
  const { id } = useParams();
  const [params] = useSearchParams();
  const status = params.get('status') === 'selesai' ? 'selesai' : 'terbuka';
  const idSesi = id ? Number(id) : null;

  return (
    <div className="grid gap-4 lg:h-[calc(100dvh-9rem)] lg:min-h-120 lg:grid-cols-[340px_1fr]">
      {/* Ponsel: daftar ATAU obrolan; laptop: berdampingan. */}
      <div className={cn('min-h-0 min-w-0 lg:flex', idSesi ? 'hidden' : 'flex')}>
        <Daftar status={status} aktifId={idSesi} />
      </div>
      {idSesi ? (
        <Obrolan key={idSesi} id={idSesi} />
      ) : (
        <section
          className={cn(kartu, 'hidden items-center justify-center text-sm text-[#667085] lg:flex')}
        >
          Pilih pesan anggota untuk membalas.
        </section>
      )}
    </div>
  );
}
