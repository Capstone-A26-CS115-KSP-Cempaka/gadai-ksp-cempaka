import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CircleCheck, FileSpreadsheet, ReceiptText, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { pill, warna } from '../verifikasi/gaya';
import { ambilJumlahBukti, ambilTagihan } from './api';
import { muat } from './bagian';
import { teksBulan, teksTempo } from './hitung';
import { PanelTagihan } from './PanelTagihan';
import { TabRiwayat } from './TabRiwayat';
import { TabVerifikasi } from './TabVerifikasi';
import { useAmbangHari } from '../useParameter';

/**
 * Pembayaran & Tebus (Figma P1–P8, Verifikasi transfer, Riwayat & kuitansi). FR-13–15, FR-48.
 * Tab Tagihan (Figma S-16): daftar yang perlu ditagih; Proses → alur layar penuh
 * (/pengurus/pembayaran/:kode, S-17..S-25). Rekap & ekspor dibuka dari sini.
 * Daftar tagihan per halaman dari server, aturannya sama dengan Pemantauan: 20 per halaman,
 * filter/cari/halaman di URL (?filter=, ?cari=, ?hal=), ikut dibawa saat membuka & menutup
 * alur bayar supaya kembali ke halaman yang sama.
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

function BarisTagihan({ t, onPilih }) {
  const [tempo, nada] = teksTempo(t);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-[#f5f7f6] px-4 py-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-y-3 max-sm:py-4 sm:flex-nowrap">
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="truncate text-sm font-semibold text-[#101828]">{t.anggota.nama}</p>
        <p className="truncate text-xs text-[#667085]">
          {t.kode}, {t.nama_barang}
        </p>
        {t.ada_bukti_menunggu && (
          <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
            Bukti transfer menunggu
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 sm:w-36 sm:flex-none">
        <p className="text-sm font-semibold text-[#101828]">{formatRupiah(t.tagihan.nominal)}</p>
        <p className="text-xs text-[#667085]">
          {t.tagihan.jenis === 'tebus'
            ? 'total tebus'
            : `bunga bulan ${teksBulan(t.tagihan.bulan_dari, t.tagihan.bulan_sampai)}`}
        </p>
      </div>
      <div className="min-w-0 flex-1 sm:w-32 sm:flex-none">
        <p className="text-sm font-medium text-[#101828]">{formatTanggal(t.jatuh_tempo)}</p>
        <p className={cn('text-xs font-medium', WARNA_TEMPO[nada])}>{tempo}</p>
      </div>
      <button
        type="button"
        onClick={onPilih}
        className={cn(pill, warna.lime, 'h-10 px-5 max-sm:h-11')}
      >
        Proses
      </button>
    </li>
  );
}

/** S-16: daftar tagihan dikelompokkan, filter, cari; baris "Baru saja" setelah simpan. */
function DaftarTagihan({
  kini,
  halaman,
  filter,
  onFilter,
  cari,
  onCari,
  onHalaman,
  onPilih,
  baruSaja,
}) {
  const ambang = useAmbangHari();
  const [kata, setKata] = useState(cari);
  const refDaftar = useRef(null);
  const data = kini?.d?.data;
  const jumlah = kini?.d?.jumlah;
  const meta = kini?.d?.meta;
  const halamanTerakhir = meta?.total_halaman;
  const gantiHalaman = (n) => {
    onHalaman(n);
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCari(kata.trim());
          }}
          className="flex gap-2 md:w-96"
        >
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari nama, no. HP, atau kode GD</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={100}
              placeholder="Cari nama, no. HP, atau kode GD"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'h-11 px-5')}>
            Cari
          </button>
        </form>
        <div
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1 md:ml-auto"
          role="tablist"
          aria-label="Saring tagihan"
        >
          {FILTER.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={filter === v}
              onClick={() => filter !== v && onFilter(v)}
              className={cn(
                'inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
                filter === v ? warna.gelap : 'text-[#667085]',
              )}
            >
              {l.replace('{n}', ambang)}
              {jumlah && <span>{jumlah[v]}</span>}
            </button>
          ))}
        </div>
      </div>
      {baruSaja && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#e7f6ec] px-3 py-2.5 text-xs font-medium text-[#067647]"
        >
          <CircleCheck className="size-4 shrink-0" aria-hidden /> Baru saja: {baruSaja.teks}
        </p>
      )}
      <section
        ref={refDaftar}
        aria-label="Tagihan"
        className="scroll-mt-4 space-y-3 rounded-3xl bg-white p-4 sm:p-5"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <div className="py-6">{muat}</div>}
        {data?.length === 0 && halaman <= halamanTerakhir && (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <ReceiptText className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {cari ? 'Tidak ada tagihan yang cocok' : 'Belum ada tagihan'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {cari
                ? 'Coba nama, nomor HP, atau kode GD lain.'
                : 'Gadai aktif yang jatuh tempo atau menunggak akan muncul di sini.'}
            </p>
          </div>
        )}
        {GRUP.map(([g, label, warnaJudul]) => {
          const isi = data?.filter((t) => t.grup === g) ?? [];
          if (!isi.length) return null;
          return (
            <div key={g} className="space-y-2">
              {/* Angka = seluruh grup (semua halaman), bukan hanya baris di halaman ini. */}
              <h3 className={cn('text-xs font-semibold tracking-[0.6px] uppercase', warnaJudul)}>
                {label.replace('{n}', ambang)}, {jumlah[g === 'perlu_segera' ? 'menunggak' : g]}
              </h3>
              <ul className="space-y-2">
                {isi.map((t) => (
                  <BarisTagihan key={t.kode} t={t} onPilih={() => onPilih(t.kode)} />
                ))}
              </ul>
            </div>
          );
        })}
        {data?.length > 0 && (
          <Paginasi
            halaman={Math.min(halaman, halamanTerakhir)}
            jumlah={meta.total}
            onGanti={gantiHalaman}
            satuan="tagihan"
            label="Halaman tagihan"
          />
        )}
      </section>
    </div>
  );
}

export function PembayaranPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // ?tab=bukti dari Beranda lama tetap membuka Verifikasi transfer.
  const tabParam = params.get('tab') === 'bukti' ? 'verifikasi' : params.get('tab');
  const tab = kode ? 'tagihan' : (TAB.find(([v]) => v === tabParam)?.[0] ?? 'tagihan');

  // Saringan tab Tagihan di URL; dibaca hanya saat tab Tagihan (tab lain punya ?cari= sendiri).
  const diTagihan = tab === 'tagihan';
  const filter =
    diTagihan && FILTER.some(([v]) => v === params.get('filter')) ? params.get('filter') : 'semua';
  const cari = diTagihan ? (params.get('cari') ?? '') : '';
  const halaman = diTagihan ? halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER) : 1;
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [muatUlang, setMuatUlang] = useState(0);
  const [menunggu, setMenunggu] = useState(null);
  const [baruSaja, setBaruSaja] = useState(null);

  const [judulDetail, setJudulDetail] = useState(null);
  useJudul(
    'Pembayaran & Tebus',
    kode ? (judulDetail ?? kode) : 'Klik anggota untuk terima bayar bunga atau tebus barang',
  );

  const kunci = `${filter}|${cari}|${halaman}`;
  useEffect(() => {
    if (!diTagihan) return;
    let usang = false;
    const k = `${filter}|${cari}|${halaman}`;
    ambilTagihan({ filter, cari: cari || undefined, page: halaman, limit: PER_HALAMAN }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [diTagihan, filter, cari, halaman, muatUlang]);
  const muatTagihan = () => setMuatUlang((n) => n + 1);
  // Saat dimuat ulang setelah simpan, daftar lama tetap tampil sampai yang baru datang.
  const kini = hasil?.kunci === kunci ? hasil : null;
  const halamanTerakhir = kini?.d?.meta?.total_halaman;

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParams(p, { replace: true });
  };
  // ?hal= melewati halaman terakhir (mis. tagihan berkurang setelah dibayar) → halaman terakhir.
  useEffect(() => {
    if (!kode && diTagihan && halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [kode, diTagihan, halaman, halamanTerakhir, params, setParams]);

  const muatBadge = useCallback(() => {
    ambilJumlahBukti().then(setMenunggu, () => setMenunggu(null));
  }, []);
  useEffect(muatBadge, [muatBadge]);

  // Saringan & halaman daftar ikut dibawa ke alur bayar dan kembali lagi.
  const buka = (k) =>
    navigate({
      pathname: k ? `/pengurus/pembayaran/${k}` : '/pengurus/pembayaran',
      search: params.toString(),
    });
  const data = kini?.d?.data;
  // Berikutnya = baris setelah yang sedang dibuka (urutan halaman daftar saat ini), selain yang
  // baru dibayar.
  const berikutnya = (() => {
    if (!data || !kode) return null;
    const i = data.findIndex((t) => t.kode === kode);
    return [...data.slice(i + 1), ...data.slice(0, Math.max(i, 0))].find((t) => t.kode !== kode);
  })();

  if (kode)
    return (
      <PanelTagihan
        key={kode}
        kode={kode}
        onJudul={setJudulDetail}
        onTutup={() => buka(null)}
        onTersimpan={(r) => {
          setBaruSaja(r);
          muatTagihan();
          muatBadge();
        }}
        adaBerikutnya={!!berikutnya}
        onBerikutnya={() => buka(berikutnya.kode)}
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          role="tablist"
          aria-label="Pembayaran & Tebus"
          className={cn(
            'flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1',
            kelasBarTabPonsel,
          )}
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
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
                kelasTabPonsel,
                tab === v ? warna.gelap : 'text-[#667085]',
              )}
            >
              {l}
              {v === 'verifikasi' && menunggu > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs',
                    tab === v ? 'bg-[#b6f24a] text-[#0e2a1a]' : 'bg-[#fdecec] text-[#dc2626]',
                  )}
                >
                  {menunggu}
                </span>
              )}
            </button>
          ))}
        </div>
        <Link
          to="/pengurus/rekap"
          className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#101828] hover:bg-[#eceeed]"
        >
          <FileSpreadsheet className="size-4" aria-hidden /> Rekap & ekspor
        </Link>
      </div>

      {tab === 'verifikasi' && <TabVerifikasi onBerubah={muatBadge} />}
      {tab === 'riwayat' && <TabRiwayat />}
      {tab === 'tagihan' && (
        <DaftarTagihan
          kini={kini}
          halaman={halaman}
          filter={filter}
          onFilter={(v) => ubah('filter', v === 'semua' ? '' : v)}
          cari={cari}
          onCari={(v) => ubah('cari', v)}
          onHalaman={(n) => ubah('hal', n > 1 ? String(n) : '')}
          onPilih={buka}
          baruSaja={baruSaja}
        />
      )}
    </div>
  );
}
