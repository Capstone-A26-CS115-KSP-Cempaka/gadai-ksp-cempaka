import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CircleCheck, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { warna } from '../verifikasi/gaya';
import { ambilBukti, ambilTagihan } from './api';
import { muat } from './bagian';
import { teksTempo } from './hitung';
import { PanelTagihan } from './PanelTagihan';
import { TabRiwayat } from './TabRiwayat';
import { TabVerifikasi } from './TabVerifikasi';
import { useAmbangHari } from '../useParameter';

/**
 * Pembayaran & Tebus (Figma P1–P8, Verifikasi transfer, Riwayat & kuitansi). FR-13–15, FR-48.
 * Tab Tagihan: daftar yang perlu ditagih; klik baris → panel samping (/pengurus/pembayaran/:kode).
 * Penanggung jawab: Daniel.
 */

const TAB = [
  ['tagihan', 'Tagihan'],
  ['verifikasi', 'Verifikasi transfer'],
  ['riwayat', 'Riwayat & kuitansi'],
];
const FILTER = [
  ['semua', 'Semua'],
  // Nilai API tetap 'menunggak', isinya grup Perlu segera (menunggak + mendekati/siap lelang).
  ['menunggak', 'Perlu segera'],
  ['tujuh_hari', '≤ {n} hari'],
];
const GRUP = [
  ['perlu_segera', 'Perlu segera', 'text-[#dc2626]'],
  ['tujuh_hari', 'Jatuh tempo {n} hari ke depan', 'text-[#b54708]'],
];
const WARNA_TEMPO = { merah: 'text-[#dc2626]', oranye: 'text-[#b54708]' };

function BarisTagihan({ t, aktif, onPilih }) {
  const [tempo, nada] = teksTempo(t);
  return (
    <li>
      <button
        type="button"
        onClick={onPilih}
        aria-current={aktif || undefined}
        className={cn(
          'flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-2.5 text-left',
          aktif
            ? 'border-[#059638] bg-[#e7f6ec]'
            : 'border-transparent bg-[#f5f7f6] hover:bg-[#eef1ef]',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[#101828]">
            {t.anggota.nama}
          </span>
          <span className="block truncate text-xs text-[#667085]">
            {t.kode} · {t.nama_barang}
          </span>
          {t.ada_bukti_menunggu && (
            <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
              Bukti transfer menunggu
            </span>
          )}
        </span>
        <span className="text-right">
          <span className="block text-sm font-semibold text-[#101828]">
            {formatRupiah(t.tagihan.nominal)}
          </span>
          <span className={cn('block text-xs', WARNA_TEMPO[nada])}>{tempo}</span>
        </span>
      </button>
    </li>
  );
}

/** P1: daftar tagihan dikelompokkan, filter, cari; baris "Baru saja" setelah simpan. */
function DaftarTagihan({
  data,
  jumlah,
  galat,
  filter,
  onFilter,
  cari,
  onCari,
  kode,
  onPilih,
  baruSaja,
}) {
  const ambang = useAmbangHari();
  return (
    <section aria-label="Tagihan hari ini" className="space-y-3 rounded-3xl bg-white p-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">Tagihan hari ini</h2>
        <label className="flex h-11 items-center gap-2 rounded-full bg-[#f5f7f6] pl-3.5 sm:w-64">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari nama, no. HP, atau kode GD</span>
          <input
            type="search"
            value={cari}
            onChange={(e) => onCari(e.target.value)}
            placeholder="Cari nama, no. HP, atau kode GD"
            className="min-w-0 flex-1 bg-transparent pr-3.5 text-base outline-none placeholder:text-[#667085] sm:text-sm"
          />
        </label>
      </div>
      <div className="flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Saring tagihan">
        {FILTER.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={filter === v}
            onClick={() => onFilter(v)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
              filter === v ? warna.gelap : 'bg-[#f5f7f6] text-[#667085]',
            )}
          >
            {l.replace('{n}', ambang)}
            {jumlah && (
              <span
                className={cn(
                  'rounded-full px-1.5',
                  filter === v ? 'bg-[#99ff00] text-[#0e2a1a]' : 'bg-white',
                )}
              >
                {jumlah[v]}
              </span>
            )}
          </button>
        ))}
      </div>
      {baruSaja && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#e7f6ec] px-3 py-2.5 text-xs font-medium text-[#067647]"
        >
          <CircleCheck className="size-4 shrink-0" aria-hidden /> Baru saja: {baruSaja.teks}
        </p>
      )}
      {galat && <Alert variant="error">{galat}</Alert>}
      {!data && !galat && muat}
      {data?.length === 0 && (
        <p className="py-6 text-center text-sm text-[#667085]">
          {cari ? 'Tidak ada tagihan yang cocok.' : 'Tidak ada tagihan yang perlu ditagih.'}
        </p>
      )}
      {GRUP.map(([g, label, warnaJudul]) => {
        const isi = data?.filter((t) => t.grup === g) ?? [];
        if (!isi.length) return null;
        return (
          <div key={g} className="space-y-2">
            <h3 className={cn('text-xs font-semibold tracking-[0.6px] uppercase', warnaJudul)}>
              {label.replace('{n}', ambang)}
            </h3>
            <ul className="space-y-2">
              {isi.map((t) => (
                <BarisTagihan
                  key={t.kode}
                  t={t}
                  aktif={t.kode === kode}
                  onPilih={() => onPilih(t.kode)}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

export function PembayaranPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // ?tab=bukti dari Beranda lama tetap membuka Verifikasi transfer.
  const tabParam = params.get('tab') === 'bukti' ? 'verifikasi' : params.get('tab');
  const tab = kode ? 'tagihan' : (TAB.find(([v]) => v === tabParam)?.[0] ?? 'tagihan');

  const [filter, setFilter] = useState('semua');
  const [cari, setCari] = useState('');
  const [hasil, setHasil] = useState(null);
  const [galat, setGalat] = useState('');
  const [menunggu, setMenunggu] = useState(null);
  const [baruSaja, setBaruSaja] = useState(null);

  useJudul('Pembayaran & Tebus', 'Klik anggota untuk terima bayar bunga atau tebus barang');

  const muatTagihan = useCallback(() => {
    ambilTagihan({ filter, cari: cari.trim() || undefined }).then(
      (d) => {
        setHasil(d);
        setGalat('');
      },
      (e) => setGalat(e.message),
    );
  }, [filter, cari]);
  useEffect(() => {
    const t = setTimeout(muatTagihan, 300);
    return () => clearTimeout(t);
  }, [muatTagihan]);

  const muatBadge = useCallback(() => {
    ambilBukti('menunggu').then(
      (d) => setMenunggu(d.length),
      () => setMenunggu(null),
    );
  }, []);
  useEffect(muatBadge, [muatBadge]);

  const buka = (k) => navigate(k ? `/pengurus/pembayaran/${k}` : '/pengurus/pembayaran');
  const data = hasil?.data;
  // Berikutnya = baris setelah yang sedang dibuka (urutan daftar saat ini), selain yang baru dibayar.
  const berikutnya = (() => {
    if (!data || !kode) return null;
    const i = data.findIndex((t) => t.kode === kode);
    return [...data.slice(i + 1), ...data.slice(0, Math.max(i, 0))].find((t) => t.kode !== kode);
  })();

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Pembayaran & Tebus"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1"
      >
        {TAB.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            onClick={() =>
              v === 'tagihan' ? navigate('/pengurus/pembayaran') : setParams({ tab: v })
            }
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
              tab === v ? warna.gelap : 'text-[#667085]',
            )}
          >
            {l}
            {v === 'verifikasi' && menunggu > 0 && (
              <span className="rounded-full bg-[#dc2626] px-1.5 text-white">{menunggu}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'verifikasi' && <TabVerifikasi onBerubah={muatBadge} />}
      {tab === 'riwayat' && <TabRiwayat />}
      {tab === 'tagihan' && (
        <div className={cn('grid grid-cols-1 items-start gap-4', kode && 'lg:grid-cols-2')}>
          <div className={cn(kode && 'max-lg:hidden')}>
            <DaftarTagihan
              data={data}
              jumlah={hasil?.jumlah}
              galat={galat}
              filter={filter}
              onFilter={setFilter}
              cari={cari}
              onCari={setCari}
              kode={kode}
              onPilih={buka}
              baruSaja={baruSaja}
            />
          </div>
          {kode && (
            <PanelTagihan
              key={kode}
              kode={kode}
              onTutup={() => buka(null)}
              onTersimpan={(r) => {
                setBaruSaja(r);
                muatTagihan();
                muatBadge();
              }}
              adaBerikutnya={!!berikutnya}
              onBerikutnya={() => buka(berikutnya.kode)}
            />
          )}
        </div>
      )}
    </div>
  );
}
