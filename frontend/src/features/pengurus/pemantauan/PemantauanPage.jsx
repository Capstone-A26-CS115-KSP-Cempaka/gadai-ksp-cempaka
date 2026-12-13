import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, Search, Sparkles, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { IkonJam, IkonPeringatan, IkonPermata } from '../ikon';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { AlurLelang } from './Lelang';
import { chipRisiko, RISIKO, ringkasPrediksi, tanggalPendek, URUTAN, urutkan } from './prediksi';
import { useAmbangHari } from '../useParameter';
import { SaringanGadai } from '../SaringanGadai';
import { rentangTempo } from '../tempo';

// Urutan = tingkat keparahan, sama dengan back-end. [label lencana, gaya lencana, warna titik]
const PENANDA = {
  siap_lelang: ['Siap lelang', 'bg-[#0e2a1a] text-white', 'bg-[#99ff00]'],
  mendekati_lelang: ['Batas lelang', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  menunggak: ['Menunggak', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  mendekati_jatuh_tempo: ['Jatuh tempo dekat', 'bg-[#fef4e2] text-[#d97706]', 'bg-current'],
};
const LANCAR = ['Lancar', 'bg-[#e7f6ec] text-[#059638]', 'bg-current'];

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

const PER_HALAMAN = 20;

const ambilPemantauan = (params) => api.get('/pemantauan', { params }).then((r) => r.data);

export function Lencana({ penanda }) {
  const [label, gaya, titik] = PENANDA[penanda] ?? LANCAR;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className={cn('size-1.5 rounded-full', titik)} aria-hidden />
      {label}
    </span>
  );
}

/** FR-19: ringkasan prediksi jatuh tempo berikutnya di bawah lencana penanda (Figma S-31). */
function TeksPrediksi({ prediksi }) {
  const r = ringkasPrediksi(prediksi);
  if (!r) return <p className="text-xs text-[#667085]">Prediksi belum tersedia</p>;
  const detail = [...r.alasan, r.saran && `Saran: ${r.saran}`].filter(Boolean).join('. ');
  return (
    <p className="text-xs text-[#667085]" title={detail || undefined}>
      Prediksi {r.label.toLowerCase()}, {r.persen} peluang telat bayar
      {detail && <span className="sr-only">. {detail}</span>}
    </p>
  );
}

// Warna teks risiko di kotak ringkas HP (Figma MS-31).
const WARNA_RISIKO = {
  Tinggi: 'text-[#b42318]',
  Sedang: 'text-[#b54708]',
  Rendah: 'text-[#067647]',
};

/** HP (Figma MS-31): kotak putih dua kolom, tunggakan/jatuh tempo dan risiko telat bayar. */
function RingkasPonsel({ t }) {
  const r = ringkasPrediksi(t.prediksi);
  const nunggak = t.bulan_tertunggak > 0;
  return (
    <dl className="grid basis-full grid-cols-2 gap-3 rounded-xl bg-white p-3 sm:hidden">
      <div>
        <dt className="text-xs text-[#667085]">{nunggak ? 'Tunggakan' : 'Jatuh tempo'}</dt>
        <dd className={cn('text-sm font-semibold', nunggak ? 'text-[#dc2626]' : 'text-[#101828]')}>
          {nunggak ? `${t.bulan_tertunggak} bulan` : sisa(t.sisa_hari)}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-[#667085]">Risiko telat bayar</dt>
        <dd className={cn('text-sm font-semibold', r ? WARNA_RISIKO[r.label] : 'text-[#667085]')}>
          {r ? `${r.label}, ${r.persen}` : 'Belum tersedia'}
        </dd>
      </div>
    </dl>
  );
}

const sisa = (n) =>
  n > 0 ? `${n} hari lagi` : n === 0 ? 'jatuh tempo hari ini' : `terlambat ${-n} hari`;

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
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: label + peluang + alasan + saran,
 * filter risiko (?risiko=), dan urutan peluang telat (?urut=peluang, diurutkan di sini).
 * Tata letak mengikuti Figma S-31 (kartu ringkasan, tab segmen, daftar prioritas); Tandai dilelang
 * membuka alur S-32/S-32b.
 */
export function PemantauanPage() {
  const ambang = useAmbangHari();
  const [params, setParams] = useSearchParams();
  const penanda = params.get('penanda') ?? '';
  const cari = params.get('cari') ?? '';
  const risiko = params.get('risiko') ?? '';
  const urut = params.get('urut') ?? '';
  const jenis = params.get('jenis') ?? '';
  const tempo = params.get('tempo') ?? '';
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [lelang, setLelang] = useState(null); // gadai yang sedang ditandai dilelang
  const [segar, setSegar] = useState(0);
  useJudul(
    lelang ? 'Tandai Dilelang' : 'Pemantauan',
    lelang
      ? `${lelang.kode}, ${lelang.anggota.nama}, ${lelang.nama_barang}`
      : 'Gadai aktif yang perlu ditindaklanjuti, paling mendesak di atas',
  );

  const kunci = `${penanda}|${risiko}|${cari}|${jenis}|${tempo}`;
  // Jumlah baris yang tampil; kembali ke 20 setiap saringan berubah.
  const [batas, setBatas] = useState({ kunci, n: PER_HALAMAN });
  const tampil = batas.kunci === kunci ? batas.n : PER_HALAMAN;
  useEffect(() => {
    let usang = false;
    const k = `${penanda}|${risiko}|${cari}|${jenis}|${tempo}`;
    ambilPemantauan({
      penanda: penanda || undefined,
      risiko: risiko || undefined,
      cari: cari || undefined,
      jenis_barang_id: jenis || undefined,
      ...rentangTempo(tempo),
    }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [penanda, risiko, cari, jenis, tempo, segar]);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;

  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const hapusFilter = () => {
    setKata('');
    setParams(urut ? { urut } : {}, { replace: true });
  };
  const adaFilter = Boolean(penanda || risiko || cari || jenis || tempo);
  const ringkasan = kini?.d?.ringkasan ?? hasil?.d?.ringkasan;
  const daftar = kini?.d ? urutkan(kini.d.data, urut) : [];

  // Kalimat filter yang sedang aktif, mis. "Menunggak · prediksi tinggi · "budi"".
  const keteranganFilter = [
    penanda && PENANDA[penanda][0],
    RISIKO[risiko] && `prediksi ${RISIKO[risiko].label.toLowerCase()}`,
    risiko === 'belum_ada' && 'belum ada prediksi',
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
                'flex min-w-0 items-center gap-3 rounded-3xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md max-sm:flex-col max-sm:items-start max-sm:gap-2.5',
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

      {/* Baris 2: filter prediksi (FR-19, bisa digabung dengan penanda) + urutan. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1 pr-1 text-xs font-semibold text-[#667085]">
          <Sparkles className="size-3.5" aria-hidden /> Prediksi bulan depan
        </span>
        {chipRisiko(ringkasan).map(([nilai, label, jumlah]) => (
          <button
            key={nilai || 'semua'}
            type="button"
            onClick={() => ubah('risiko', nilai)}
            aria-pressed={risiko === nilai}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
              risiko === nilai ? 'bg-[#0e2a1a] text-white' : 'bg-white text-[#101828]',
            )}
          >
            {RISIKO[nilai] && (
              <span className={cn('size-2 rounded-full', RISIKO[nilai].titik)} aria-hidden />
            )}
            {label}
            <span className={risiko === nilai ? 'text-[#b6f24a]' : 'text-[#667085]'}>
              {jumlah ?? '–'}
            </span>
          </button>
        ))}
        <SaringanGadai
          jenis={jenis}
          tempo={tempo}
          onJenis={(v) => ubah('jenis', v)}
          onTempo={(v) => ubah('tempo', v)}
          kelas="text-xs"
        />
        <label className="ml-auto flex min-h-9 items-center gap-1.5 rounded-full bg-white pl-3.5 text-xs font-semibold text-[#667085]">
          Urutkan
          <select
            value={urut === 'peluang' ? 'peluang' : 'mendesak'}
            onChange={(e) => ubah('urut', e.target.value === 'peluang' ? 'peluang' : '')}
            className="min-h-9 rounded-full bg-transparent pr-3 text-xs font-semibold text-[#101828] outline-none"
          >
            {Object.entries(URUTAN).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {adaFilter && (
          <button
            type="button"
            onClick={hapusFilter}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#0b5d2a] hover:bg-[#e7f6ec]"
          >
            <X className="size-3.5" aria-hidden /> Hapus filter ({keteranganFilter})
          </button>
        )}
      </div>

      <section className={cn(kartu, 'space-y-2 p-4 sm:p-5')} aria-label="Daftar prioritas">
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
          <ul className="space-y-2">
            {daftar.slice(0, tampil).map((t) => (
              <li
                key={t.kode}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-[#f5f7f6] px-4 py-3 lg:flex-nowrap"
              >
                <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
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
                    </div>
                    <span className="shrink-0 sm:hidden">
                      <Lencana penanda={t.penanda} />
                    </span>
                  </div>
                  {t.ada_bukti_menunggu && (
                    <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
                      Bukti transfer menunggu
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1 max-sm:hidden lg:w-64 lg:flex-none">
                  <Lencana penanda={t.penanda} />
                  <TeksPrediksi prediksi={t.prediksi} />
                </div>
                <p
                  className="text-sm font-medium text-[#101828] max-sm:hidden lg:w-40 lg:text-right"
                  title={`Jatuh tempo ${tanggalPendek(t.jatuh_tempo)}`}
                >
                  {t.bulan_tertunggak > 0
                    ? `${t.bulan_tertunggak} bulan belum dibayar`
                    : sisa(t.sisa_hari)}
                </p>
                <RingkasPonsel t={t} />
                {t.penanda === 'siap_lelang' ? (
                  <button
                    type="button"
                    onClick={() => setLelang(t)}
                    className={cn(
                      pill,
                      warna.gelap,
                      'h-10 shrink-0 px-5 max-sm:h-11 max-sm:basis-full lg:w-44',
                    )}
                  >
                    Tandai dilelang
                  </button>
                ) : (
                  <Link
                    to={`/pengurus/pembayaran/${t.kode}`}
                    className={cn(
                      pill,
                      warna.lime,
                      'h-10 shrink-0 px-5 max-sm:h-11 max-sm:basis-full lg:w-44',
                    )}
                  >
                    {t.bulan_tertunggak > 0 ? 'Catat pembayaran' : 'Lihat detail'}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}

        {daftar.length > tampil && (
          <button
            type="button"
            onClick={() => setBatas({ kunci, n: tampil + PER_HALAMAN })}
            className={cn(pill, warna.soft, 'w-full')}
          >
            Tampilkan {Math.min(PER_HALAMAN, daftar.length - tampil)} lagi ({daftar.length - tampil}{' '}
            tersisa)
          </button>
        )}
      </section>
    </div>
  );
}
