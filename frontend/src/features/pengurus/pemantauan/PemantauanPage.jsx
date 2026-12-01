import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BellRing, ChevronRight, Gavel, Loader2, Search, Sparkles } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { ModalLelang } from './Lelang';
import { chipRisiko, RISIKO, ringkasPrediksi, URUTAN, urutkan } from './prediksi';

// Urutan = tingkat keparahan, sama dengan back-end.
const PENANDA = {
  siap_lelang: ['Siap lelang', 'bg-[#fdecec] text-[#dc2626]'],
  mendekati_lelang: ['Mendekati lelang', 'bg-[#fff1e6] text-[#c2410c]'],
  menunggak: ['Menunggak', 'bg-[#fef4e2] text-[#b45309]'],
  mendekati_jatuh_tempo: ['Mendekati jatuh tempo', 'bg-[#eef4ff] text-[#3538cd]'],
};
const LANCAR = ['Lancar', 'bg-[#e7f6ec] text-[#059638]'];
const PER_HALAMAN = 20;

const ambilPemantauan = (params) => api.get('/pemantauan', { params }).then((r) => r.data);

function Lencana({ penanda }) {
  const [label, gaya] = PENANDA[penanda] ?? LANCAR;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

/** FR-19: perkiraan untuk jatuh tempo berikutnya (berbeda dengan penanda = kondisi sekarang). */
function BlokPrediksi({ prediksi }) {
  const r = ringkasPrediksi(prediksi);
  if (!r) {
    return (
      <div className="text-sm">
        <p className="flex items-center gap-1 text-xs text-[#667085]">
          <Sparkles className="size-3.5" aria-hidden /> Prediksi
        </p>
        <p className="text-xs text-[#667085]">Prediksi belum tersedia</p>
      </div>
    );
  }
  return (
    <div className="min-w-0 space-y-1.5 text-sm">
      <p className="flex items-center gap-1 text-xs text-[#667085]">
        <Sparkles className="size-3.5" aria-hidden /> Prediksi jatuh tempo {r.tanggal}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
            r.gaya,
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {r.label} · {r.persen}
          <span className="sr-only"> peluang telat</span>
        </span>
        <span className="font-semibold text-[#101828]">{r.judul}</span>
      </div>
      <p className="text-xs text-[#667085]">{r.alasan.join(' · ')}</p>
      {r.saran && (
        <p className="flex items-center gap-1 text-xs font-semibold text-[#101828]">
          <BellRing className="size-3.5 shrink-0" aria-hidden /> {r.saran}
        </p>
      )}
    </div>
  );
}

const sisa = (n) => (n > 0 ? `${n} hari lagi` : n === 0 ? 'hari ini' : `lewat ${-n} hari`);

/**
 * FR-18 · Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, lelang + filter.
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: lencana + kalimat + alasan + saran,
 * filter risiko (?risiko=), dan urutan peluang telat (?urut=peluang, diurutkan di sini).
 */
export function PemantauanPage() {
  useJudul('Pemantauan', 'Gadai aktif yang perlu ditindaklanjuti');
  const [params, setParams] = useSearchParams();
  const penanda = params.get('penanda') ?? '';
  const cari = params.get('cari') ?? '';
  const risiko = params.get('risiko') ?? '';
  const urut = params.get('urut') ?? '';
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [lelang, setLelang] = useState(null); // gadai yang sedang ditandai dilelang
  const [segar, setSegar] = useState(0);

  const kunci = `${penanda}|${risiko}|${cari}`;
  // Jumlah kartu yang tampil; kembali ke 20 setiap saringan berubah.
  const [batas, setBatas] = useState({ kunci, n: PER_HALAMAN });
  const tampil = batas.kunci === kunci ? batas.n : PER_HALAMAN;
  useEffect(() => {
    let usang = false;
    const k = `${penanda}|${risiko}|${cari}`;
    ambilPemantauan({
      penanda: penanda || undefined,
      risiko: risiko || undefined,
      cari: cari || undefined,
    }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [penanda, risiko, cari, segar]);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;

  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const ringkasan = kini?.d?.ringkasan ?? hasil?.d?.ringkasan;
  const daftar = kini?.d ? urutkan(kini.d.data, urut) : [];

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>

      {/* Chip ringkasan = filter penanda. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ['', 'Semua aktif', ringkasan?.total_aktif],
          ...Object.entries(PENANDA).map(([k, [l]]) => [k, l, ringkasan?.[k]]),
        ].map(([nilai, label, jumlah]) => (
          <button
            key={nilai || 'semua'}
            onClick={() => ubah('penanda', nilai)}
            aria-pressed={penanda === nilai}
            className={cn(
              'flex min-h-11 flex-col items-start rounded-2xl px-4 py-3 text-left',
              penanda === nilai ? 'bg-[#0e2a1a] text-white' : 'bg-white text-[#101828]',
            )}
          >
            <span className="font-heading text-2xl font-bold">{jumlah ?? '–'}</span>
            <span
              className={cn(
                'text-xs font-semibold',
                penanda === nilai ? 'text-[#99ff00]' : 'text-[#667085]',
              )}
            >
              {label}
            </span>
          </button>
        ))}
      </div>

      {/* FR-19: chip = filter prediksi risiko (bisa digabung dengan penanda) + urutan. */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 text-xs font-semibold text-[#667085]">
          <Sparkles className="size-3.5" aria-hidden /> Prediksi bulan depan
        </span>
        {chipRisiko(ringkasan).map(([nilai, label, jumlah]) => (
          <button
            key={nilai || 'semua'}
            onClick={() => ubah('risiko', nilai)}
            aria-pressed={risiko === nilai}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold',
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
        <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-[#667085]">
          Urutkan
          <select
            value={urut === 'peluang' ? 'peluang' : 'mendesak'}
            onChange={(e) => ubah('urut', e.target.value === 'peluang' ? 'peluang' : '')}
            className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-[#101828]"
          >
            {Object.entries(URUTAN).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ubah('cari', kata.trim());
        }}
        className="flex gap-2"
      >
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-full bg-white px-4">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari kode GD, barang, nama, atau kode anggota</span>
          <input
            type="search"
            value={kata}
            onChange={(e) => setKata(e.target.value)}
            maxLength={100}
            placeholder="Cari kode GD, barang, nama, atau kode anggota"
            className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
          />
        </label>
        <button type="submit" className={cn(pill, warna.gelap, 'px-5')}>
          Cari
        </button>
      </form>

      {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
      {!kini && (
        <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />
      )}
      {kini?.d?.data.length === 0 && (
        <p className={cn(kartu, 'text-sm text-[#667085]')}>
          Tidak ada gadai aktif{penanda ? ` berpenanda ${PENANDA[penanda][0]}` : ''}
          {RISIKO[risiko] ? ` dengan prediksi risiko ${RISIKO[risiko].label.toLowerCase()}` : ''}
          {risiko === 'belum_ada' ? ' yang belum punya prediksi' : ''}
          {cari ? ` untuk "${cari}"` : ''}.
        </p>
      )}

      <ul className="grid grid-cols-1 gap-3">
        {daftar.slice(0, tampil).map((t) => (
          <li key={t.kode}>
            <Link
              to={`/pengurus/pembayaran/${t.kode}`}
              className={cn(
                kartu,
                'grid min-w-0 gap-3 hover:ring-2 hover:ring-[#b6f24a] lg:grid-cols-[1.3fr_0.9fr_1fr_1.7fr_auto] lg:items-center',
              )}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#101828]">{t.kode}</span>
                  <Lencana penanda={t.penanda} />
                  {t.ada_bukti_menunggu && (
                    <span className="rounded-full bg-[#f5f7f6] px-2.5 py-1 text-xs font-semibold text-[#101828]">
                      Ada bukti menunggu
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-[#101828]">{t.nama_barang}</p>
                <p className="truncate text-xs text-[#667085]">
                  {t.anggota.nama} · {t.anggota.kode_anggota}
                </p>
              </div>
              <div className="text-sm">
                <p className="text-xs text-[#667085]">Pinjaman</p>
                <p className="font-semibold text-[#101828]">{formatRupiah(t.pinjaman)}</p>
              </div>
              <div className="text-sm">
                <p className="text-xs text-[#667085]">Jatuh tempo</p>
                <p className="font-semibold text-[#101828]">{formatTanggal(t.jatuh_tempo)}</p>
                <p className={cn('text-xs', t.sisa_hari < 0 ? 'text-[#dc2626]' : 'text-[#667085]')}>
                  {sisa(t.sisa_hari)}
                  {t.bulan_tertunggak > 0 && ` · ${t.bulan_tertunggak} bln tertunggak`}
                </p>
              </div>
              <BlokPrediksi prediksi={t.prediksi} />
              <ChevronRight className="hidden size-5 text-[#667085] lg:block" aria-hidden />
            </Link>
            {t.penanda === 'siap_lelang' && (
              <button
                type="button"
                onClick={() => setLelang(t)}
                className={cn(pill, 'mt-1.5 w-full bg-[#fdecec] px-4 text-[#dc2626]')}
              >
                <Gavel className="size-4" aria-hidden /> Tandai dilelang
              </button>
            )}
          </li>
        ))}
      </ul>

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

      {daftar.length > tampil && (
        <button
          onClick={() => setBatas({ kunci, n: tampil + PER_HALAMAN })}
          className={cn(pill, warna.soft, 'w-full')}
        >
          Tampilkan lagi ({daftar.length - tampil} tersisa)
        </button>
      )}
    </div>
  );
}
