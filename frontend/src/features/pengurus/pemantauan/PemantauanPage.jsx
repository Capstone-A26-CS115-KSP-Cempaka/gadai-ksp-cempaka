import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Eye, Search, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { IkonJam, IkonPeringatan, IkonPermata } from '../ikon';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { AlurLelang } from './Lelang';
import { Lencana, LencanaRisiko } from './Lencana';
import { ModalKontak } from './ModalKontak';
import { keteranganPenanda } from './kontak';
import { halamanDariUrl, jumlahHalaman, PER_HALAMAN } from './halaman';
import { Paginasi } from './Paginasi';
import { pilihanRisiko, RISIKO, ringkasPrediksi, tanggalPendek } from './prediksi';
import { useAmbangHari } from '../useParameter';
import { kelasPil, PilSaring, SaringanGadai } from '../SaringanGadai';

// Kartu ringkasan (Figma "10 Pemantauan"), sekaligus tombol filter penanda.
// [penanda, judul, keterangan, ikon, gaya lingkaran ikon, warna angka]
const KARTU = [
  [
    'mendekati_jatuh_tempo',
    'Mendekati jatuh tempo',
    '{n} hari lagi atau kurang',
    IkonJam,
    'bg-[#fef4e2] text-[#d97706]',
    'text-[#101828]',
  ],
  [
    'menunggak',
    'Menunggak',
    '1–2 bulan belum dibayar',
    IkonPeringatan,
    'bg-[#fdecec] text-[#dc2626]',
    'text-[#101828]',
  ],
  [
    'mendekati_lelang',
    'Mendekati batas lelang',
    '3 bulan belum dibayar',
    IkonPeringatan,
    'bg-[#fdecec] text-[#dc2626]',
    'text-[#101828]',
  ],
  [
    'siap_lelang',
    'Siap lelang',
    '4 bulan atau lebih',
    IkonPermata,
    'bg-white/12 text-[#b6f24a]',
    'text-white',
  ],
];

// Tab segmen = filter penanda (?penanda=).
const SEGMEN = [
  ['', 'Semua aktif'],
  ['mendekati_jatuh_tempo', 'Jatuh tempo'],
  ['menunggak', 'Menunggak'],
  ['mendekati_lelang', 'Batas lelang'],
  ['siap_lelang', 'Siap lelang'],
];

// Lebar kolom baris daftar di laptop; kepala kolom memakai lebar yang sama.
const LEBAR = { penanda: 'lg:w-52', prediksi: 'lg:w-64', aksi: 'lg:w-44' };

const ambilPemantauan = (params) => api.get('/pemantauan', { params }).then((r) => r.data);

/**
 * Isi kolom Prediksi (FR-19): lencana Tinggi/Sedang/Rendah + alasan singkat, tanpa persen.
 * Risiko tinggi mendapat rekomendasi "Hubungi anggota sebelum …" yang membuka pop up kontak.
 */
function SelPrediksi({ prediksi, nama, onHubungi }) {
  const r = ringkasPrediksi(prediksi);
  if (!r) return <p className="text-xs text-[#667085]">Belum ada prediksi</p>;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <LencanaRisiko label={prediksi.label_risiko} />
      {r.alasan && <p className="text-xs leading-[18px] text-[#667085]">{r.alasan}</p>}
      {r.aksi && (
        <button
          type="button"
          onClick={onHubungi}
          aria-label={`${r.aksi}: lihat nomor HP ${nama}`}
          className="-my-2.5 inline-flex min-h-11 items-center text-left text-xs font-semibold text-[#0b5d2a] hover:underline"
        >
          {/* Panah ikut baris terakhir teks saat terlipat di layar sempit. */}
          <span>
            {r.aksi}
            <ChevronRight className="ml-0.5 inline size-3.5 align-[-3px]" aria-hidden />
          </span>
        </button>
      )}
    </div>
  );
}

/** Kerangka baris saat data dimuat. */
function BarisMemuat() {
  return (
    <ul className="space-y-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="flex animate-pulse items-center gap-4 rounded-2xl bg-[#f5f7f6] px-4 py-4"
        >
          <span className="h-4 w-24 rounded-full bg-white" />
          <span className="h-4 flex-1 rounded-full bg-white" />
          <span className="hidden h-4 w-32 rounded-full bg-white sm:block" />
          <span className="h-8 w-24 rounded-full bg-white" />
        </li>
      ))}
    </ul>
  );
}

/**
 * FR-18 · Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, lelang + filter.
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: label + alasan singkat di kolom
 * Prediksi (tanpa persen), filter risiko (?risiko=), dan untuk risiko tinggi rekomendasi "Hubungi
 * anggota sebelum …" yang membuka pop up nomor HP anggota.
 * Tata letak mengikuti Figma S-31 (kartu ringkasan, tab segmen, daftar prioritas); Tandai dilelang
 * membuka alur S-32/S-32b. Daftar dibagi per 20 gadai, halaman di URL (?hal=).
 */
export function PemantauanPage() {
  const ambang = useAmbangHari();
  const [params, setParams] = useSearchParams();
  const penanda = params.get('penanda') ?? '';
  const cari = params.get('cari') ?? '';
  const risiko = params.get('risiko') ?? '';
  const jenis = params.get('jenis') ?? '';
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [lelang, setLelang] = useState(null); // gadai yang sedang ditandai dilelang
  const [kontak, setKontak] = useState(null); // gadai yang anggotanya sedang dihubungi
  const [segar, setSegar] = useState(0);
  useJudul(
    lelang ? 'Tandai Dilelang' : 'Pemantauan',
    lelang
      ? `${lelang.kode}, ${lelang.anggota.nama}, ${lelang.nama_barang}`
      : 'Gadai aktif yang perlu ditindaklanjuti, paling mendesak di atas',
  );

  const kunci = `${penanda}|${risiko}|${cari}|${jenis}`;
  const refDaftar = useRef(null);
  useEffect(() => {
    let usang = false;
    const k = `${penanda}|${risiko}|${cari}|${jenis}`;
    ambilPemantauan({
      penanda: penanda || undefined,
      risiko: risiko || undefined,
      cari: cari || undefined,
      jenis_barang_id: jenis || undefined,
    }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [penanda, risiko, cari, jenis, segar]);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParams(p, { replace: true });
  };
  const hapusFilter = () => {
    setKata('');
    setParams({}, { replace: true });
  };
  const adaFilter = Boolean(penanda || risiko || cari || jenis);
  const ringkasan = kini?.d?.ringkasan ?? hasil?.d?.ringkasan;
  const daftar = kini?.d?.data ?? [];

  // Halaman ada di URL (?hal=) supaya tombol kembali dari detail gadai tetap di halaman yang sama.
  const halaman = halamanDariUrl(params.get('hal'), jumlahHalaman(daftar.length));
  const barisHalaman = daftar.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };

  // Kalimat filter yang sedang aktif, mis. "Menunggak, prediksi tinggi, "budi"".
  const keteranganFilter = [
    SEGMEN.find(([k]) => k && k === penanda)?.[1],
    RISIKO[risiko] && `prediksi ${RISIKO[risiko].label.toLowerCase()}`,
    risiko === 'belum_ada' && 'belum ada prediksi',
    jenis && 'jenis barang',
    cari && `"${cari}"`,
  ]
    .filter(Boolean)
    .join(', ');

  if (lelang)
    return (
      <AlurLelang
        t={lelang}
        onTutup={() => setLelang(null)}
        onSelesai={() => {
          setLelang(null);
          setSegar((n) => n + 1);
        }}
      />
    );

  return (
    <div className="space-y-4">
      {/* Kartu ringkasan = jalan pintas filter penanda (klik lagi untuk melepas). */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {KARTU.map(([k, judul, ketAsli, Ikon, gayaIkon, warnaAngka]) => {
          const ket = ketAsli.replace('{n}', ambang);
          const gelap = k === 'siap_lelang';
          const aktif = penanda === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => ubah('penanda', aktif ? '' : k)}
              aria-pressed={aktif}
              className={cn(
                'flex min-w-0 items-center gap-3 rounded-3xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md',
                'bg-white',
                aktif && 'ring-2 ring-[#b6f24a] ring-offset-2 ring-offset-[#f5f7f6]',
              )}
            >
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full',
                  gelap ? 'bg-[#0e2a1a] text-[#b6f24a]' : gayaIkon,
                )}
              >
                <Ikon className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    'block font-heading text-2xl leading-8 font-bold',
                    gelap ? 'text-[#101828]' : warnaAngka,
                  )}
                >
                  {ringkasan?.[k] ?? '–'}
                </span>
                <span className="block text-sm font-semibold text-[#101828]">{judul}</span>
                <span className="block text-xs text-[#667085]">{ket}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Baris 1: tab penanda + pencarian. */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <div className="flex w-max gap-1 rounded-full bg-white p-1">
            {SEGMEN.map(([nilai, label]) => {
              const aktif = penanda === nilai;
              return (
                <button
                  key={nilai || 'semua'}
                  type="button"
                  onClick={() => ubah('penanda', nilai)}
                  aria-pressed={aktif}
                  className={cn(
                    'inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
                    aktif ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-[#f5f7f6]',
                  )}
                >
                  {label}
                  {aktif && (
                    <span className="rounded-full bg-[#b6f24a] px-1.5 text-xs text-[#0e2a1a]">
                      {(nilai ? ringkasan?.[nilai] : ringkasan?.total_aktif) ?? '–'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="lg:ml-auto lg:w-80"
        >
          <label className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-full bg-white px-4">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari kode GD, barang, nama, atau kode anggota</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={100}
              placeholder="Cari nama, kode GD, barang"
              className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
        </form>
      </div>

      {/* Baris 2: saringan prediksi (FR-19, bisa digabung dengan penanda) + jenis barang. */}
      <div className="flex flex-wrap items-center gap-2">
        <PilSaring>
          <select
            aria-label="Prediksi risiko"
            value={risiko}
            onChange={(e) => ubah('risiko', e.target.value)}
            className={kelasPil}
          >
            {pilihanRisiko(ringkasan, risiko).map(([nilai, label]) => (
              <option key={nilai || 'semua'} value={nilai}>
                {label}
              </option>
            ))}
          </select>
        </PilSaring>
        <SaringanGadai jenis={jenis} onJenis={(v) => ubah('jenis', v)} pil />
        {adaFilter && (
          <button
            type="button"
            onClick={hapusFilter}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#0b5d2a] hover:bg-[#e7f6ec] sm:ml-auto"
          >
            <X className="size-3.5" aria-hidden /> Hapus filter ({keteranganFilter})
          </button>
        )}
      </div>

      <section
        ref={refDaftar}
        className={cn(kartu, 'scroll-mt-4 space-y-2 p-4 sm:p-5')}
        aria-label="Daftar prioritas"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <BarisMemuat />}
        {kini?.d?.data.length === 0 && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <Eye className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {adaFilter ? 'Tidak ada gadai yang cocok' : 'Belum ada gadai aktif'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {adaFilter
                ? `Belum ada gadai aktif untuk filter ${keteranganFilter}.`
                : 'Gadai yang perlu ditindaklanjuti akan muncul di sini.'}
            </p>
            {adaFilter && (
              <button type="button" onClick={hapusFilter} className={cn(pill, warna.soft, 'mt-4')}>
                Hapus filter
              </button>
            )}
          </div>
        )}

        {daftar.length > 0 && (
          <>
            <div
              className="hidden gap-x-4 px-4 pb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:flex"
              aria-hidden
            >
              <span className="flex-1">GADAI</span>
              <span className={LEBAR.penanda}>PENANDA</span>
              <span className={LEBAR.prediksi}>PREDIKSI</span>
              <span className={LEBAR.aksi} />
            </div>
            <ul className="space-y-2">
              {barisHalaman.map((t) => {
                const ket = keteranganPenanda(t, tanggalPendek(t.jatuh_tempo));
                return (
                  <li
                    key={t.kode}
                    className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-2xl bg-[#f5f7f6] px-4 py-3 lg:flex-nowrap lg:items-center"
                  >
                    {/* Gadai dan anggota */}
                    <div className="min-w-0 flex-1 basis-full lg:basis-auto">
                      <p className="truncate text-sm font-semibold text-[#101828]">
                        {t.anggota.nama}
                      </p>
                      <p className="truncate text-xs text-[#667085]">
                        <Link
                          to={`/pengurus/pembayaran/${t.kode}`}
                          className="font-medium text-[#0b5d2a] hover:underline"
                        >
                          {t.kode}
                        </Link>
                        , {t.nama_barang}
                      </p>
                      {t.ada_bukti_menunggu && (
                        <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
                          Bukti transfer menunggu
                        </span>
                      )}
                    </div>
                    {/* Penanda: kondisi sekarang */}
                    <div className={cn('min-w-0 flex-1 space-y-1 lg:flex-none', LEBAR.penanda)}>
                      <Lencana penanda={t.penanda} />
                      <p
                        className={cn(
                          'text-xs leading-[18px]',
                          ket.telat ? 'text-[#dc2626]' : 'text-[#667085]',
                        )}
                      >
                        {ket.teks}
                      </p>
                    </div>
                    {/* Prediksi: perkiraan jatuh tempo berikutnya */}
                    <div className={cn('min-w-0 flex-1 lg:flex-none', LEBAR.prediksi)}>
                      <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                        PREDIKSI
                      </p>
                      <SelPrediksi
                        prediksi={t.prediksi}
                        nama={t.anggota.nama}
                        onHubungi={() => setKontak(t)}
                      />
                    </div>
                    {t.penanda === 'siap_lelang' ? (
                      <button
                        type="button"
                        onClick={() => setLelang(t)}
                        className={cn(pill, warna.gelap, 'h-10 w-full shrink-0 px-5 lg:w-44')}
                      >
                        Tandai dilelang
                      </button>
                    ) : (
                      <Link
                        to={`/pengurus/pembayaran/${t.kode}`}
                        className={cn(pill, warna.lime, 'h-10 w-full shrink-0 px-5 lg:w-44')}
                      >
                        {t.bulan_tertunggak > 0 ? 'Catat pembayaran' : 'Lihat detail'}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            <Paginasi halaman={halaman} jumlah={daftar.length} onGanti={gantiHalaman} />
          </>
        )}
      </section>

      {kontak && <ModalKontak t={kontak} onTutup={() => setKontak(null)} />}
    </div>
  );
}
