import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Gavel, Search, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { Lencana, LencanaRisiko } from './Lencana';
import { ModalKontak } from './ModalKontak';
import { ModalLelang } from './Lelang';
import { keteranganPenanda } from './kontak';
import { halamanDariUrl, jumlahHalaman, PER_HALAMAN } from './halaman';
import { Paginasi } from './Paginasi';
import { pilihanRisiko, RISIKO, ringkasPrediksi, tanggalPendek } from './prediksi';
import { useAmbangHari } from '../useParameter';
import { PilihanBulat, SaringanGadai } from '../SaringanGadai';

// Kartu ringkasan (gaya Kotak di analitik/BarisKpi), sekaligus tombol filter penanda.
// [penanda, judul, keterangan, warna angka]
const KARTU = [
  ['mendekati_jatuh_tempo', 'Jatuh tempo dekat', '{n} hari lagi atau kurang', 'text-[#d97706]'],
  ['menunggak', 'Menunggak', '1–2 bulan belum dibayar', 'text-[#dc2626]'],
  ['mendekati_lelang', 'Batas lelang', '3 bulan belum dibayar', 'text-[#dc2626]'],
  ['siap_lelang', 'Siap lelang', '4 bulan atau lebih', 'text-[#99ff00]'],
];

// Tab segmen = filter penanda (?penanda=).
const SEGMEN = [
  ['', 'Semua aktif'],
  ['mendekati_jatuh_tempo', 'Jatuh tempo'],
  ['menunggak', 'Menunggak'],
  ['mendekati_lelang', 'Batas lelang'],
  ['siap_lelang', 'Siap lelang'],
];

const KOLOM =
  'lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.5fr)_148px] lg:items-center lg:gap-4';
// Dropdown filter setinggi bar tab (52 px), huruf sama persis dengan tab yang tidak aktif.
const DROPDOWN = 'min-h-13 text-xs font-semibold text-[#667085]';

const ambilPemantauan = (params) => api.get('/pemantauan', { params }).then((r) => r.data);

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
          className="-my-2.5 inline-flex min-h-11 items-center gap-0.5 text-left text-xs font-semibold text-[#0b5d2a] hover:underline"
        >
          {r.aksi}
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * FR-18 · Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, lelang + filter.
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: label + alasan singkat di kolom
 * Prediksi, filter risiko (?risiko=), dan untuk risiko tinggi rekomendasi "Hubungi anggota
 * sebelum …" yang membuka pop up nomor HP anggota.
 */
export function PemantauanPage() {
  const ambang = useAmbangHari();
  useJudul('Pemantauan', 'Gadai aktif yang perlu ditindaklanjuti, paling mendesak di atas');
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

  // Kalimat filter yang sedang aktif, mis. "Menunggak · prediksi tinggi · "budi"".
  const keteranganFilter = [
    KARTU.find(([k]) => k === penanda)?.[1],
    RISIKO[risiko] && `prediksi ${RISIKO[risiko].label.toLowerCase()}`,
    risiko === 'belum_ada' && 'belum ada prediksi',
    jenis && 'jenis barang',
    cari && `"${cari}"`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4">
      {/* Kartu ringkasan = jalan pintas filter penanda (klik lagi untuk melepas). */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {KARTU.map(([k, judul, ketAsli, warnaAngka]) => {
          const gelap = k === 'siap_lelang';
          const aktif = penanda === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => ubah('penanda', aktif ? '' : k)}
              aria-pressed={aktif}
              className={cn(
                'flex min-w-0 flex-col rounded-2xl p-4 text-left transition hover:shadow-md',
                gelap ? 'bg-[#0e2a1a]' : 'bg-white',
              )}
            >
              <span
                className={cn('text-xs font-medium', gelap ? 'text-[#F2FFE0]' : 'text-[#667085]')}
              >
                {judul}
              </span>
              <span
                className={cn(
                  'mt-1 font-heading text-xl font-bold tracking-[-0.4px] sm:text-2xl',
                  warnaAngka,
                )}
              >
                {ringkasan?.[k] ?? '–'}
              </span>
              <span
                className={cn(
                  'mt-1 text-xs font-medium',
                  gelap ? 'text-[#F2FFE0]' : 'text-[#667085]',
                )}
              >
                {ketAsli.replace('{n}', ambang)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Satu baris filter: tab penanda + prediksi + jenis barang + pencarian. Bila tidak muat,
          kotak cari turun ke baris baru (tidak menyempit sampai teksnya terpotong). */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 lg:mx-0 lg:w-auto lg:px-0">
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
        <PilihanBulat
          label="Prediksi risiko"
          value={risiko}
          onChange={(v) => ubah('risiko', v)}
          titik={RISIKO[risiko]?.titik}
          kelas={DROPDOWN}
        >
          {pilihanRisiko(ringkasan, risiko).map((p) => (
            <option key={p[0] || 'semua'} value={p[0]}>
              {p[1]}
            </option>
          ))}
        </PilihanBulat>
        <SaringanGadai jenis={jenis} onJenis={(v) => ubah('jenis', v)} kelas={DROPDOWN} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="flex w-full gap-2 sm:w-auto sm:min-w-72 sm:flex-1"
        >
          <label className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white pl-4.5">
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
          <button type="submit" className={cn(pill, warna.gelap, 'h-13 px-6')}>
            Cari
          </button>
        </form>
      </div>

      <section ref={refDaftar} className={cn(kartu, 'scroll-mt-4 space-y-3')}>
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
              <span>GADAI</span>
              <span>ANGGOTA</span>
              <span>PENANDA</span>
              <span>PREDIKSI</span>
              <span />
            </div>
            <ul className="divide-y divide-[#e4e7ec]">
              {barisHalaman.map((t) => {
                const ket = keteranganPenanda(t, tanggalPendek(t.jatuh_tempo));
                return (
                  <li key={t.kode} className="px-4 py-3 hover:bg-[#fafbfa]">
                    <div className={cn(KOLOM, 'flex flex-col gap-3')}>
                      {/* Gadai */}
                      <div className="flex min-w-0 flex-col items-start gap-0.5">
                        <Link
                          to={`/pengurus/pembayaran/${t.kode}`}
                          className="text-sm font-semibold text-[#0b5d2a] hover:underline"
                        >
                          {t.kode}
                        </Link>
                        <p
                          className="max-w-full truncate text-xs text-[#667085]"
                          title={t.nama_barang}
                        >
                          {t.nama_barang}
                        </p>
                        {t.ada_bukti_menunggu && (
                          <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
                            Bukti transfer menunggu
                          </span>
                        )}
                      </div>
                      {/* Anggota */}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#101828]">
                          {t.anggota.nama}
                        </p>
                        <p className="text-xs text-[#667085]">
                          {t.anggota.kode_anggota ?? '-'} · {formatRupiah(t.pinjaman)}
                        </p>
                      </div>
                      {/* Penanda: kondisi sekarang */}
                      <div className="flex flex-col items-start gap-1.5">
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
                      <div className="min-w-0">
                        <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                          PREDIKSI
                        </p>
                        <SelPrediksi
                          prediksi={t.prediksi}
                          nama={t.anggota.nama}
                          onHubungi={() => setKontak(t)}
                        />
                      </div>
                      {/* Aksi */}
                      <div className="flex items-center lg:justify-end">
                        {t.penanda === 'siap_lelang' ? (
                          <button
                            type="button"
                            onClick={() => setLelang(t)}
                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#fdecec] px-3.5 text-xs font-semibold whitespace-nowrap text-[#dc2626] hover:brightness-95 lg:w-37 lg:flex-none"
                          >
                            <Gavel className="size-3.5" aria-hidden /> Tandai dilelang
                          </button>
                        ) : (
                          <Link
                            to={`/pengurus/pembayaran/${t.kode}`}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#f5f7f6] px-3.5 text-xs font-semibold whitespace-nowrap text-[#101828] hover:bg-[#eceeed] lg:w-37 lg:flex-none"
                          >
                            {t.bulan_tertunggak > 0 ? 'Catat pembayaran' : 'Lihat detail'}
                          </Link>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {daftar.length > 0 && (
          <Paginasi halaman={halaman} jumlah={daftar.length} onGanti={gantiHalaman} />
        )}
      </section>

      {kontak && <ModalKontak t={kontak} onTutup={() => setKontak(null)} />}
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
