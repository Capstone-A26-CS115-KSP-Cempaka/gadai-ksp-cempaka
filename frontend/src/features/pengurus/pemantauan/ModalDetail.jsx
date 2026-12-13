import { Fragment, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Gavel,
  HandCoins,
  Loader2,
  Phone,
  TriangleAlert,
  X,
} from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useParameter } from '../useParameter';
import { pill, warna } from '../verifikasi/gaya';
import { LencanaRisiko } from './Lencana';
import { keteranganPenanda } from './kontak';
import { hariSejak, langkahProses, ringkasLangkah, tanggalPanjang, teksLamaHari } from './detail';
import { ringkasPrediksi, tanggalPendek } from './prediksi';
import { teksPenanda } from './segmen';

const ambilDetail = (kode) => api.get(`/transaksi/${kode}`).then((r) => r.data.data);
const masukkanLelang = (kode) => api.post(`/transaksi/${kode}/lelang/masuk`);

const SUBJUDUL = 'text-[11px] font-semibold tracking-[0.6px] text-[#667085]';
const KARTU = 'rounded-2xl border border-[#e4e7ec] p-4';

// Status barang lelang di kepala pop up: [label, warna teks].
const STATUS_LELANG = {
  dilelang: ['Dilelang', 'text-[#b54708]'],
  terjual: ['Terjual', 'text-[#344054]'],
};

// Titik garis waktu per nada langkah. "bahaya" diberi cincin (kondisi sekarang yang perlu
// ditindak); "nanti" = lingkaran kosong (belum terjadi).
const TITIK = {
  baik: 'bg-[#059638]',
  peringatan: 'bg-[#d97706] ring-4 ring-[#fef0c7]',
  bahaya: 'bg-[#dc2626] ring-4 ring-[#fee4e2]',
  netral: 'bg-[#98a2b3]',
  nanti: 'border-2 border-[#98a2b3] bg-white',
};

/** Satu langkah garis waktu: titik + garis ke langkah berikutnya, judul, nominal, rincian. */
function Langkah({ l, garis }) {
  const keterangan = [l.tanggal && tanggalPanjang(l.tanggal), l.rinci].filter(Boolean).join(', ');
  const redup = l.batal || l.nada === 'nanti';
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0">
      {garis && (
        <span
          className={cn(
            'absolute top-5 bottom-1 left-[5px]',
            garis === 'putus' ? 'border-l-2 border-dashed border-[#d0d5dd]' : 'w-0.5 bg-[#e4e7ec]',
          )}
          aria-hidden
        />
      )}
      <span
        className={cn('relative mt-1 size-3 shrink-0 rounded-full', TITIK[l.nada])}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p
            className={cn(
              'text-sm font-semibold',
              l.batal && 'line-through',
              redup ? 'text-[#667085]' : 'text-[#101828]',
            )}
          >
            {l.judul}
          </p>
          {l.nominal != null && (
            <p
              className={cn(
                'shrink-0 text-sm font-semibold tabular-nums',
                l.batal && 'line-through',
                redup ? 'text-[#667085]' : 'text-[#101828]',
              )}
            >
              {formatRupiah(l.nominal)}
            </p>
          )}
        </div>
        {keterangan && <p className="mt-0.5 text-xs leading-[18px] text-[#667085]">{keterangan}</p>}
      </div>
    </li>
  );
}

/** Garis waktu proses gadai; pembayaran lama dilipat di balik tombol "Tampilkan …". */
function Proses({ hasil, batas, sisa }) {
  const [semua, setSemua] = useState(false);
  if (hasil?.galat) return <Alert variant="error">{hasil.galat}</Alert>;
  if (!hasil)
    return (
      <div className="space-y-4" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex animate-pulse gap-3.5">
            <span className="mt-1 size-3 rounded-full bg-[#f2f4f7]" />
            <span className="h-9 flex-1 rounded-xl bg-[#f2f4f7]" />
          </div>
        ))}
      </div>
    );

  const { tampil, tersembunyi } = ringkasLangkah(langkahProses(hasil.d, { batas, sisa }), semua);
  return (
    <ol>
      {tampil.map((l, i) => {
        const berikut = tampil[i + 1];
        const garis = !berikut ? null : berikut.nada === 'nanti' ? 'putus' : 'utuh';
        return (
          <Fragment key={l.kunci}>
            <Langkah l={l} garis={garis} />
            {i === 0 && tersembunyi > 0 && (
              <li className="relative flex gap-3.5 pb-5">
                <span
                  className="absolute top-0 bottom-0 left-[5px] w-0.5 bg-[#e4e7ec]"
                  aria-hidden
                />
                <span className="size-3 shrink-0" aria-hidden />
                <button
                  type="button"
                  onClick={() => setSemua(true)}
                  className="-my-2.5 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[#0b5d2a] hover:underline"
                >
                  <ChevronDown className="size-3.5" aria-hidden />
                  Tampilkan {tersembunyi} pembayaran sebelumnya
                </button>
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}

/** Satu angka tanpa kartu: label, nominal di bawahnya, lalu keterangan kecil (bila ada). */
function Angka({ label, sub, nilai, kelas }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#667085]">{label}</dt>
      <dd
        className={cn(
          'mt-0.5 text-[15px] font-semibold whitespace-nowrap text-[#101828] tabular-nums',
          kelas,
        )}
      >
        {nilai}
      </dd>
      {sub && <dd className="mt-0.5 text-xs text-[#98a2b3]">{sub}</dd>}
    </div>
  );
}

// Deretan angka di bawah kartu utama: 2 kolom di HP, 3 kolom di layar lebih lebar.
const DERET_ANGKA = 'grid grid-cols-2 gap-x-4 gap-y-4 px-1 sm:grid-cols-3';

/** Angka utama di kartu hijau tua: judul, nilai besar, keterangan. */
function KartuUtama({ judul, nilai, keterangan }) {
  return (
    <section className="rounded-2xl bg-[#0e2a1a] p-4 text-white">
      <p className="text-xs font-medium text-[#F2FFE0]">{judul}</p>
      <p className="mt-0.5 font-heading text-[28px] leading-9 font-bold text-[#99ff00] tabular-nums">
        {nilai}
      </p>
      {keterangan && <p className="mt-2 text-xs text-white/75">{keterangan}</p>}
    </section>
  );
}

/** Gadai aktif: biaya tebus hari ini di kartu utama, rinciannya di bawah (BR-05). */
function PanelAktif({ t, d, gagal }) {
  const telat = t.bulan_tertunggak > 0;
  return (
    <>
      <KartuUtama
        judul="Biaya tebus hari ini"
        nilai={d ? formatRupiah(d.sisa_tagihan ?? 0) : gagal ? '-' : '…'}
        keterangan="Pinjaman + bunga yang belum dibayar sampai bulan ini."
      />
      <dl className={DERET_ANGKA}>
        <Angka label="Pinjaman" nilai={formatRupiah(t.pinjaman)} />
        <Angka label="Bunga per bulan" nilai={formatRupiah(t.bunga_per_bulan)} />
        <Angka
          label="Tertunggak"
          nilai={`${t.bulan_tertunggak} bulan`}
          kelas={telat && 'text-[#dc2626]'}
        />
      </dl>
    </>
  );
}

/**
 * Barang yang sedang dilelang: patokan harga = pinjaman + bunga belum dibayar per hari ini, terus
 * bertambah sampai terjual (FR-21). Hanya gambaran: barang boleh terjual di bawahnya.
 */
function PanelDilelang({ t, d, gagal }) {
  const l = d?.lelang;
  const tunggu = gagal ? '-' : '…';
  const kewajiban = l?.kewajiban ?? t.kewajiban;
  const masuk = t.tanggal_masuk_lelang ?? d?.tanggal_masuk_lelang;
  return (
    <>
      <KartuUtama
        judul="Patokan harga hari ini"
        nilai={kewajiban != null ? formatRupiah(kewajiban) : tunggu}
        keterangan="Pinjaman + bunga yang belum dibayar, bertambah tiap jatuh tempo. Hanya gambaran: barang boleh terjual di bawahnya."
      />
      <dl className={DERET_ANGKA}>
        <Angka label="Pinjaman" nilai={formatRupiah(t.pinjaman)} />
        <Angka
          label="Bunga belum dibayar"
          sub={l ? `${l.bulan_tertunggak} bulan` : undefined}
          nilai={l ? formatRupiah(l.bunga_tertunggak) : tunggu}
          kelas={l?.bunga_tertunggak > 0 && 'text-[#dc2626]'}
        />
        <Angka
          label="Masuk lelang"
          sub={masuk ? teksLamaHari(hariSejak(masuk, hariIniWib())) : undefined}
          nilai={tanggalPanjang(masuk)}
        />
      </dl>
    </>
  );
}

/**
 * Gadai yang sudah terjual: hasil penjualan di kartu utama; pinjaman, patokan, dan selisih
 * di bawahnya (FR-21).
 */
function PanelLelang({ t, d, gagal }) {
  const l = d?.lelang;
  const tunggu = gagal ? '-' : '…';
  const selisih = l?.selisih;
  return (
    <>
      <KartuUtama
        judul="Hasil penjualan"
        nilai={t.hasil_lelang == null ? '-' : formatRupiah(t.hasil_lelang)}
      />
      <dl className={DERET_ANGKA}>
        <Angka label="Pinjaman" nilai={formatRupiah(t.pinjaman)} />
        <Angka
          label="Patokan"
          sub={l ? `+ ${l.bulan_tertunggak} bulan bunga` : undefined}
          nilai={l ? formatRupiah(l.kewajiban) : tunggu}
        />
        <Angka
          label={selisih < 0 ? 'Kekurangan' : 'Kelebihan'}
          sub={
            !l
              ? undefined
              : selisih > 0
                ? 'Keuntungan koperasi'
                : selisih < 0
                  ? 'Di bawah patokan'
                  : 'Sama dengan patokan'
          }
          nilai={l ? formatRupiah(Math.abs(selisih)) : tunggu}
          kelas={selisih < 0 ? 'text-[#dc2626]' : selisih > 0 && 'text-[#067647]'}
        />
      </dl>
    </>
  );
}

/**
 * Pop up "Lihat detail" dari baris Pemantauan (FR-18, FR-19).
 * Laptop: dua kolom (ringkasan + prediksi | proses gadai) supaya biasanya muat tanpa digulir.
 * HP: satu kolom; kepala & tombol tetap di tempat, hanya isi yang bisa digulir.
 * Riwayat diambil saat dibuka (GET /transaksi/:kode); kepala, angka, dan prediksi dari baris daftar.
 * Lelang dua langkah (FR-21):
 * - gadai yang melewati batas lelang: tombol "Lelang barang" → konfirmasi di pop up → status
 *   Dilelang (onMasukLelang). Sejak itu terkunci: tidak bisa dibayar atau ditebus.
 * - Dilelang (dari tab Lelang): patokan harga hari ini + tombol "Tandai terjual" (onTerjual → alur S-32).
 * - Terjual: hasil penjualan + selisih. Keduanya tanpa prediksi.
 * @param {{ t: object, onTutup: () => void, onHubungi: () => void,
 *   onMasukLelang: () => void, onTerjual: () => void }} props
 *   t = satu item GET /pemantauan atau GET /pemantauan/lelang; onHubungi membuka pop up kontak.
 */
export function ModalDetail({ t, onTutup, onHubungi, onMasukLelang, onTerjual }) {
  const [hasil, setHasil] = useState(null); // { d } | { galat }
  const [muncul, setMuncul] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false); // tanya dulu sebelum masuk lelang
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const tutupRef = useRef(null);
  const batas = Number(useParameter().batas_lelang_bulan) || 4;

  useEffect(() => {
    let usang = false;
    ambilDetail(t.kode).then(
      (d) => !usang && setHasil({ d }),
      (e) => !usang && setHasil({ galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [t.kode]);

  // Masuk dengan animasi, fokus ke tombol tutup, halaman belakang tidak ikut tergulir;
  // saat ditutup fokus kembali ke tombol yang membuka pop up.
  useEffect(() => {
    const asal = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    tutupRef.current?.focus();
    const bingkai = requestAnimationFrame(() => setMuncul(true));
    return () => {
      cancelAnimationFrame(bingkai);
      document.body.style.overflow = overflow;
      asal?.focus?.();
    };
  }, []);

  // Esc menutup pop up, sama seperti tombol tutup (tidak saat menyimpan).
  useEffect(() => {
    const tekan = (e) => e.key === 'Escape' && !proses && onTutup();
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [onTutup, proses]);

  async function simpanMasukLelang() {
    setProses(true);
    setGalat('');
    try {
      await masukkanLelang(t.kode);
      onMasukLelang();
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  }

  const d = hasil?.d;
  // Baris GET /pemantauan tidak membawa status (selalu gadai aktif); baris tab Lelang membawanya.
  const dilelang = t.status === 'dilelang';
  const terjual = t.status === 'terjual';
  const lelang = dilelang || terjual;
  const r = lelang ? null : ringkasPrediksi(t.prediksi);
  const [labelPenanda, warnaPenanda] = lelang ? STATUS_LELANG[t.status] : teksPenanda(t.penanda);
  const keterangan = dilelang
    ? `masuk lelang ${tanggalPanjang(t.tanggal_masuk_lelang)}`
    : terjual
      ? `terjual ${tanggalPanjang(t.tanggal_lelang)}`
      : keteranganPenanda(t, tanggalPendek(t.jatuh_tempo)).teks;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 transition-opacity duration-200',
        muncul ? 'opacity-100' : 'opacity-0',
      )}
      onMouseDown={(e) => e.target === e.currentTarget && !proses && onTutup()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-detail"
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-[0_24px_48px_-12px_rgba(14,42,26,0.28)] lg:max-w-220',
          'transition-[translate,scale] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
          muncul ? 'translate-y-0 scale-100' : 'translate-y-2 scale-[0.98]',
        )}
      >
        {/* Kepala: tetap di tempat */}
        <header className="flex shrink-0 items-start gap-4 px-6 pt-6 pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-[0.4px] text-[#0b5d2a]">{t.kode}</p>
            <h2
              id="judul-detail"
              className="mt-1 font-heading text-xl leading-7 font-bold text-[#101828]"
            >
              {t.nama_barang}
            </h2>
            <p className="mt-1 text-sm text-[#667085]">
              {t.anggota.nama}, {t.anggota.kode_anggota ?? '-'}
            </p>
            <p className="mt-2 text-sm">
              <span className={cn('font-semibold', warnaPenanda)}>{labelPenanda}</span>
              <span className="text-[#667085]">, {keterangan}</span>
            </p>
          </div>
          <button
            ref={tutupRef}
            type="button"
            onClick={onTutup}
            aria-label="Tutup"
            className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[#667085] hover:bg-[#f5f7f6] hover:text-[#101828] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        {/* Isi: satu-satunya bagian yang bisa digulir */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 [scrollbar-width:thin]">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-5">
            <div className="space-y-4">
              {/* Ringkasan uang: patokan (dilelang), hasil penjualan (terjual), atau biaya tebus */}
              {dilelang ? (
                <PanelDilelang t={t} d={d} gagal={Boolean(hasil?.galat)} />
              ) : terjual ? (
                <PanelLelang t={t} d={d} gagal={Boolean(hasil?.galat)} />
              ) : (
                <PanelAktif t={t} d={d} gagal={Boolean(hasil?.galat)} />
              )}

              {/* Prediksi (tidak berlaku untuk barang yang sudah dilelang) */}
              {!lelang && (
                <section className={cn(KARTU, 'pb-3')}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className={SUBJUDUL}>PREDIKSI</h3>
                    {r && <LencanaRisiko label={t.prediksi.label_risiko} />}
                  </div>
                  {r ? (
                    <>
                      <p className="mt-2 text-[15px] leading-[22px] font-semibold text-[#101828]">
                        {r.kesimpulan}
                      </p>
                      {r.alasan && <p className="mt-0.5 text-sm text-[#667085]">{r.alasan}</p>}
                      {r.aksi && (
                        <button
                          type="button"
                          onClick={onHubungi}
                          className="mt-3 flex min-h-11 w-full items-center gap-2.5 border-t border-[#f2f4f7] pt-1 text-left text-sm font-semibold text-[#0b5d2a] hover:text-[#0e2a1a]"
                        >
                          <Phone className="size-4 shrink-0" aria-hidden />
                          <span className="flex-1">{r.aksi}</span>
                          <ChevronRight className="size-4 shrink-0" aria-hidden />
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="mt-2 pb-1 text-sm text-[#667085]">Belum ada prediksi</p>
                  )}
                </section>
              )}
            </div>

            {/* Proses gadai */}
            <section className={KARTU}>
              <h3 className={cn(SUBJUDUL, 'mb-4')}>PROSES GADAI</h3>
              <Proses hasil={hasil} batas={batas} sisa={t.sisa_hari} />
            </section>
          </div>
        </div>

        {/* Tombol: tetap di tempat */}
        {konfirmasi ? (
          // Masuk lelang tidak bisa dibatalkan: tanya dulu di tempat tombolnya.
          <footer className="shrink-0 space-y-3 border-t border-[#f2f4f7] bg-[#fffbfa] px-6 py-4">
            <div className="flex items-start gap-2.5">
              <TriangleAlert className="mt-0.5 size-4.5 shrink-0 text-[#dc2626]" aria-hidden />
              <p className="text-sm text-[#475467]">
                <span className="font-semibold text-[#101828]">Masukkan {t.kode} ke lelang?</span>{' '}
                Setelah ini barang tidak bisa dibayar atau ditebus lagi, dan tidak bisa dibatalkan.
              </p>
            </div>
            {galat && <Alert variant="error">{galat}</Alert>}
            <div className="flex gap-2 sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setKonfirmasi(false);
                  setGalat('');
                }}
                disabled={proses}
                className={cn(pill, warna.soft, 'px-5 sm:px-6')}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={simpanMasukLelang}
                disabled={proses}
                className={cn(
                  pill,
                  'flex-1 bg-[#dc2626] px-5 text-white hover:bg-[#b42318] sm:flex-none sm:px-6',
                )}
              >
                {proses ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Gavel className="size-4" aria-hidden />
                )}
                Ya, masukkan ke lelang
              </button>
            </div>
          </footer>
        ) : (
          <footer className="flex shrink-0 flex-wrap gap-2 border-t border-[#f2f4f7] px-6 py-4 sm:flex-nowrap sm:justify-end">
            {t.penanda === 'siap_lelang' && !lelang && (
              <button
                type="button"
                onClick={() => setKonfirmasi(true)}
                className={cn(
                  pill,
                  'w-full bg-[#fdecec] px-6 text-[#dc2626] hover:brightness-95 sm:order-last sm:w-auto',
                )}
              >
                <Gavel className="size-4" aria-hidden /> Lelang barang
              </button>
            )}
            <button
              type="button"
              onClick={onTutup}
              className={cn(pill, warna.soft, 'px-5 sm:px-6', terjual && 'flex-1 sm:flex-none')}
            >
              Tutup
            </button>
            {dilelang && (
              <button
                type="button"
                onClick={onTerjual}
                className={cn(pill, warna.lime, 'flex-1 px-5 sm:flex-none sm:px-6')}
              >
                <HandCoins className="size-4" aria-hidden /> Tandai terjual
              </button>
            )}
            {!lelang && (
              <Link
                to={`/pengurus/pembayaran/${t.kode}`}
                className={cn(pill, warna.lime, 'flex-1 px-5 sm:flex-none sm:px-6')}
              >
                Catat pembayaran
              </Link>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
