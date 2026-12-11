import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Gavel, Info, Search, Sparkles, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { IkonJam, IkonPeringatan, IkonPermata } from '../ikon';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { ModalLelang } from './Lelang';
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
    'text-[#d97706]',
  ],
  [
    'menunggak',
    'Menunggak',
    '1–2 bulan belum dibayar',
    IkonPeringatan,
    'bg-[#fdecec] text-[#dc2626]',
    'text-[#dc2626]',
  ],
  [
    'mendekati_lelang',
    'Mendekati batas lelang',
    '3 bulan belum dibayar',
    IkonPeringatan,
    'bg-[#fdecec] text-[#dc2626]',
    'text-[#dc2626]',
  ],
  [
    'siap_lelang',
    'Siap lelang',
    '4 bulan atau lebih',
    IkonPermata,
    'bg-white/12 text-[#99ff00]',
    'text-[#99ff00]',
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

// Warna teks baris prediksi di tabel (Figma: danger / warning / success).
const WARNA_RISIKO = {
  Tinggi: 'text-[#dc2626]',
  Sedang: 'text-[#d97706]',
  Rendah: 'text-[#059638]',
};

const PER_HALAMAN = 20;
const KOLOM =
  'lg:grid lg:grid-cols-[116px_minmax(0,1fr)_160px_150px_140px_140px] lg:items-center lg:gap-3';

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

/**
 * FR-19: perkiraan jatuh tempo berikutnya, ditampilkan sebagai strip terpisah di bawah baris
 * supaya tidak tercampur dengan penanda (= kondisi sekarang).
 */
function StripPrediksi({ prediksi }) {
  const r = ringkasPrediksi(prediksi);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#f4f3ff] px-3 py-2 text-xs">
      <span className="inline-flex items-center gap-1 font-semibold text-[#5925dc]">
        <Sparkles className="size-3.5 shrink-0" aria-hidden />
        {r ? `Prediksi jatuh tempo ${r.tanggal}` : 'Prediksi'}
      </span>
      {!r ? (
        <span className="text-[#667085]">Prediksi belum tersedia</span>
      ) : (
        <>
          <span className={cn('rounded-full px-2 py-0.5 font-semibold', r.gaya)}>
            Risiko {r.label.toLowerCase()} · {r.persen}
            <span className="sr-only"> peluang telat bayar</span>
          </span>
          <span className={cn('font-semibold', WARNA_RISIKO[r.label])}>{r.judul}</span>
          {r.alasan.length > 0 && (
            <span className="min-w-0 text-[#667085]">{r.alasan.join(' · ')}</span>
          )}
          {r.saran && <span className="font-semibold text-[#101828]">→ {r.saran}</span>}
        </>
      )}
    </div>
  );
}

const sisa = (n) =>
  n > 0 ? `${n} hari lagi` : n === 0 ? 'jatuh tempo hari ini' : `terlambat ${-n} hari`;

/** Kerangka baris saat data dimuat. */
function BarisMemuat() {
  return (
    <ul className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-4 px-4 py-4">
          <span className="h-4 w-24 rounded-full bg-[#f2f4f7]" />
          <span className="h-4 flex-1 rounded-full bg-[#f2f4f7]" />
          <span className="hidden h-4 w-32 rounded-full bg-[#f2f4f7] sm:block" />
          <span className="h-8 w-24 rounded-full bg-[#f2f4f7]" />
        </li>
      ))}
    </ul>
  );
}

/**
 * FR-18 · Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, lelang + filter.
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: label + peluang + alasan + saran,
 * filter risiko (?risiko=), dan urutan peluang telat (?urut=peluang, diurutkan di sini).
 * Tata letak mengikuti Figma "10 Pemantauan" (kartu ringkasan, tab segmen, tabel Daftar prioritas).
 */
export function PemantauanPage() {
  const ambang = useAmbangHari();
  useJudul('Pemantauan', 'Gadai aktif yang perlu ditindaklanjuti, paling mendesak di atas');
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
    .join(' · ');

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
                'flex min-w-0 flex-col gap-2 rounded-3xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md',
                gelap ? 'bg-[#0e2a1a]' : 'bg-white',
                aktif && 'ring-2 ring-[#99ff00] ring-offset-2 ring-offset-[#f5f7f6]',
              )}
            >
              <span className="flex w-full items-center gap-2">
                <span
                  className={cn(
                    'min-w-0 flex-1 text-sm font-medium',
                    gelap ? 'text-white' : 'text-[#101828]',
                  )}
                >
                  {judul}
                </span>
                <span
                  className={cn(
                    'flex size-7.5 shrink-0 items-center justify-center rounded-full',
                    gayaIkon,
                  )}
                >
                  <Ikon className="size-4" />
                </span>
              </span>
              <span
                className={cn(
                  'font-heading text-[28px] leading-9 font-bold tracking-[-0.4px]',
                  warnaAngka,
                )}
              >
                {ringkasan?.[k] ?? '–'}
              </span>
              <span className={cn('text-xs font-medium', gelap ? 'text-white' : 'text-[#667085]')}>
                {ket}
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
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
                    aktif ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-[#f5f7f6]',
                  )}
                >
                  {label}
                  {aktif && (
                    <span className="rounded-full bg-[#99ff00] px-1.5 text-[#0e2a1a]">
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
          className="flex gap-2 lg:ml-auto lg:w-96"
        >
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white pl-4.5">
            <Search className="size-4.5 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari kode GD, barang, nama, atau kode anggota</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={100}
              placeholder="Cari nama, kode GD, barang"
              className="w-full min-w-0 bg-transparent pr-4 text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'px-5')}>
            Cari
          </button>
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
              'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
              risiko === nilai ? 'bg-[#0e2a1a] text-white' : 'bg-white text-[#101828]',
            )}
          >
            {RISIKO[nilai] && (
              <span className={cn('size-2 rounded-full', RISIKO[nilai].titik)} aria-hidden />
            )}
            {label}
            <span className={risiko === nilai ? 'text-[#99ff00]' : 'text-[#667085]'}>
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
        <label className="ml-auto flex min-h-11 items-center gap-1.5 rounded-full border border-[#e4e7ec] bg-white pl-3.5 text-xs font-semibold text-[#667085]">
          Urutkan
          <select
            value={urut === 'peluang' ? 'peluang' : 'mendesak'}
            onChange={(e) => ubah('urut', e.target.value === 'peluang' ? 'peluang' : '')}
            className="min-h-11 rounded-full bg-transparent pr-3 text-xs font-semibold text-[#101828] outline-none"
          >
            {Object.entries(URUTAN).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className={cn(kartu, 'space-y-3')}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-base font-bold text-[#101828]">Daftar prioritas</h2>
          {kini?.d && (
            <span className="rounded-full bg-[#f5f7f6] px-2.5 py-0.5 text-xs font-semibold text-[#101828]">
              {daftar.length} gadai
            </span>
          )}
          {adaFilter && (
            <button
              type="button"
              onClick={hapusFilter}
              className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#0b5d2a] hover:bg-[#e7f6ec]"
            >
              <X className="size-3.5" aria-hidden /> Hapus filter ({keteranganFilter})
            </button>
          )}
        </div>

        <p className="flex items-start gap-1.5 rounded-2xl bg-[#f5f7f6] px-3 py-2 text-xs text-[#667085]">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Kolom <b className="font-semibold text-[#101828]">Penanda</b> menunjukkan kondisi
            pembayaran <b className="font-semibold text-[#101828]">saat ini</b>. Strip ungu{' '}
            <b className="font-semibold text-[#5925dc]">Prediksi</b> adalah perkiraan sistem untuk
            jatuh tempo <b className="font-semibold text-[#101828]">berikutnya</b>, hanya sebagai
            bahan pertimbangan.
          </span>
        </p>

        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <BarisMemuat />}
        {kini?.d?.data.length === 0 && (
          <div className="space-y-3 rounded-2xl border border-dashed border-[#e4e7ec] px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#101828]">Tidak ada gadai yang cocok</p>
            <p className="text-sm text-[#667085]">
              {adaFilter
                ? `Belum ada gadai aktif untuk filter ${keteranganFilter}.`
                : 'Belum ada gadai aktif saat ini.'}
            </p>
            {adaFilter && (
              <button type="button" onClick={hapusFilter} className={cn(pill, warna.soft)}>
                Hapus filter
              </button>
            )}
          </div>
        )}

        {daftar.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
            <div
              className={cn(
                KOLOM,
                'hidden h-10 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085]',
              )}
              aria-hidden
            >
              <span>KODE</span>
              <span>ANGGOTA</span>
              <span>BARANG</span>
              <span>BELUM DIBAYAR</span>
              <span>PENANDA</span>
              <span />
            </div>
            <ul className="divide-y divide-[#e4e7ec]">
              {daftar.slice(0, tampil).map((t) => (
                <li key={t.kode} className="space-y-2 px-4 py-3 hover:bg-[#fafbfa]">
                  <div className={cn(KOLOM, 'flex flex-col gap-2')}>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 lg:block">
                      <Link
                        to={`/pengurus/pembayaran/${t.kode}`}
                        className="text-sm font-semibold text-[#0b5d2a] hover:underline"
                      >
                        {t.kode}
                      </Link>
                      <span className="lg:hidden">
                        <Lencana penanda={t.penanda} />
                      </span>
                      {t.ada_bukti_menunggu && (
                        <span className="inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd] lg:mt-1">
                          Bukti transfer menunggu
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 font-medium">
                      <p className="truncate text-sm text-[#101828]">{t.anggota.nama}</p>
                      <p className="text-xs text-[#667085]">{t.anggota.kode_anggota}</p>
                    </div>
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-medium text-[#101828]"
                        title={t.nama_barang}
                      >
                        {t.nama_barang}
                      </p>
                      <p className="text-xs text-[#667085]">Pinjaman {formatRupiah(t.pinjaman)}</p>
                    </div>
                    <div>
                      {t.bulan_tertunggak > 0 ? (
                        <p className="text-sm font-semibold text-[#dc2626]">
                          {t.bulan_tertunggak} bulan bunga
                        </p>
                      ) : (
                        <p className="text-sm font-medium text-[#059638]">Tidak ada tunggakan</p>
                      )}
                      <p
                        className={cn(
                          'text-xs',
                          t.sisa_hari < 0 ? 'text-[#dc2626]' : 'text-[#667085]',
                        )}
                      >
                        Jatuh tempo {tanggalPendek(t.jatuh_tempo)} · {sisa(t.sisa_hari)}
                      </p>
                    </div>
                    <div className="hidden lg:block">
                      <Lencana penanda={t.penanda} />
                    </div>
                    <div>
                      {t.penanda === 'siap_lelang' ? (
                        <button
                          type="button"
                          onClick={() => setLelang(t)}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[#fdecec] px-3.5 text-xs font-semibold whitespace-nowrap text-[#dc2626] hover:brightness-95 lg:w-auto"
                        >
                          <Gavel className="size-3.5" aria-hidden /> Tandai dilelang
                        </button>
                      ) : (
                        <Link
                          to={`/pengurus/pembayaran/${t.kode}`}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#f5f7f6] px-3.5 text-xs font-semibold whitespace-nowrap text-[#101828] hover:bg-[#eceeed] lg:w-auto"
                        >
                          {t.bulan_tertunggak > 0 ? 'Catat pembayaran' : 'Lihat detail'}
                        </Link>
                      )}
                    </div>
                  </div>
                  <StripPrediksi prediksi={t.prediksi} />
                </li>
              ))}
            </ul>
          </div>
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

      {lelang && (
        <ModalLelang
          t={lelang}
          onTutup={() => setLelang(null)}
          onSelesai={() => {
            setLelang(null);
            setSegar((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
