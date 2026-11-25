import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, Printer, ReceiptText, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { ambilTransaksi, catatPembayaran } from './api';
import { cetakElemen } from './kuitansi';
import { KuitansiDokumen } from './KuitansiDokumen';

/**
 * FR-13 & FR-14: cari transaksi GD, catat pembayaran bunga, lihat riwayat, cetak kuitansi KW.
 * Penanggung jawab: Daniel.
 */

const STATUS = {
  gadai_aktif: ['Gadai Aktif', 'bg-[#e7f6ec] text-[#067647]'],
  ditebus: ['Ditebus', 'bg-[#eff4ff] text-[#1849a9]'],
  dilelang: ['Dilelang', 'bg-[#fef3f2] text-[#b42318]'],
};
const POLA_KODE = /^GD-\d{4}-\d{4}$/;
const masukan =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm';
const hariIniWib = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const teksBulan = (p) =>
  p.bulan_dari === p.bulan_sampai ? `${p.bulan_dari}` : `${p.bulan_dari}–${p.bulan_sampai}`;
const muat = <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />;

function CariTransaksi({ awal }) {
  const navigate = useNavigate();
  const [kode, setKode] = useState(awal ?? '');
  const [galat, setGalat] = useState('');
  const kirim = (e) => {
    e.preventDefault();
    const k = kode.trim().toUpperCase();
    if (!POLA_KODE.test(k)) return setGalat('Format kode transaksi: GD-YYMM-NNNN.');
    setGalat('');
    navigate(`/pengurus/pembayaran/${k}`);
  };
  return (
    <form onSubmit={kirim} className={cn(kartu, 'space-y-2')}>
      <label htmlFor="kode-gd" className="block text-sm font-semibold text-[#101828]">
        Kode transaksi
      </label>
      <div className="flex gap-2">
        <input
          id="kode-gd"
          value={kode}
          onChange={(e) => setKode(e.target.value)}
          placeholder="GD-2611-0001"
          autoComplete="off"
          className={masukan}
        />
        <button type="submit" className={cn(pill, warna.gelap, 'px-4')}>
          <Search className="size-4" aria-hidden /> Cari
        </button>
      </div>
      {galat && <p className="text-sm text-destructive">{galat}</p>}
    </form>
  );
}

function FormBayar({ t, onTercatat }) {
  const [bulan, setBulan] = useState(1);
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [metode, setMetode] = useState('tunai');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  const kirim = async (e) => {
    e.preventDefault();
    setProses(true);
    setGalat('');
    try {
      onTercatat(
        await catatPembayaran(t.kode, { jumlah_bulan: bulan, tanggal_bayar: tanggal, metode }),
      );
      setBulan(1);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses(false);
    }
  };

  return (
    <form onSubmit={kirim} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="jumlah-bulan" className="block text-xs font-semibold text-[#101828]">
            Jumlah bulan dibayar
          </label>
          <select
            id="jumlah-bulan"
            value={bulan}
            onChange={(e) => setBulan(Number(e.target.value))}
            className={masukan}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1} bulan (ke-{t.ringkasan.bulan_terbayar + 1}
                {i ? `–${t.ringkasan.bulan_terbayar + i + 1}` : ''})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tanggal-bayar" className="block text-xs font-semibold text-[#101828]">
            Tanggal bayar
          </label>
          <input
            id="tanggal-bayar"
            type="date"
            required
            value={tanggal}
            min={t.tanggal_gadai}
            max={hariIniWib()}
            onChange={(e) => setTanggal(e.target.value)}
            className={masukan}
          />
        </div>
        <div>
          <label htmlFor="metode" className="block text-xs font-semibold text-[#101828]">
            Metode
          </label>
          <select
            id="metode"
            value={metode}
            onChange={(e) => setMetode(e.target.value)}
            className={masukan}
          >
            <option value="tunai">Tunai</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>
      </div>
      <div className="flex items-center justify-between rounded-2xl bg-[#f5f7f6] px-4 py-3 text-sm">
        <span className="text-[#667085]">
          {formatRupiah(t.bunga_per_bulan)} × {bulan} bulan
        </span>
        <span className="text-base font-bold text-[#101828]">
          {formatRupiah(t.bunga_per_bulan * bulan)}
        </span>
      </div>
      {galat && <Alert variant="error">{galat}</Alert>}
      <button type="submit" disabled={proses} className={cn(pill, warna.lime, 'w-full')}>
        {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Catat pembayaran
      </button>
    </form>
  );
}

export function PembayaranPage() {
  useJudul('Pembayaran', 'Catat pembayaran bunga dan lihat riwayatnya');
  const { kode } = useParams();
  const [data, setData] = useState(null);
  const [galatMuat, setGalatMuat] = useState(null);
  const [tab, setTab] = useState('catat');
  const [terakhir, setTerakhir] = useState(null);
  const [galatCetak, setGalatCetak] = useState('');
  const [pilih, setPilih] = useState(null);
  const dokumen = useRef(null);

  const muatDetail = useCallback(() => {
    if (!kode) return;
    ambilTransaksi(kode).then(
      (d) => {
        setGalatMuat(null);
        setData(d);
      },
      (e) => setGalatMuat({ kode, pesan: e.message }),
    );
  }, [kode]);
  useEffect(muatDetail, [muatDetail]);

  // Hasil kode sebelumnya diabaikan sampai data kode baru datang.
  // Tanpa :kode, `undefined === undefined` jangan sampai dianggap cocok.
  const t = kode && data?.kode === kode ? data : null;
  const galat = kode && galatMuat?.kode === kode ? galatMuat.pesan : '';

  const dipilih = t?.pembayaran.find((p) => p.kuitansi === pilih) ?? t?.pembayaran[0];
  const lihatKuitansi = (kuitansi) => {
    setPilih(kuitansi);
    setTab('riwayat');
  };
  const cetak = () =>
    setGalatCetak(
      cetakElemen(dokumen.current, 'Kuitansi ' + dipilih.kuitansi)
        ? ''
        : 'Izinkan pop-up untuk mencetak kuitansi.',
    );
  const aktif = t?.status === 'gadai_aktif';
  const [label, gayaStatus] = STATUS[t?.status] ?? [t?.status, ''];

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <CariTransaksi key={kode} awal={kode} />

      {kode && !t && !galat && <div className={kartu}>{muat}</div>}
      {galat && <Alert variant="error">{galat}</Alert>}

      {t && (
        <>
          <section className={cn(kartu, 'space-y-4')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-heading text-lg font-bold text-[#101828]">{t.nama_barang}</h2>
                <p className="text-xs text-[#667085]">
                  {t.kode} · {t.anggota.nama} ({t.anggota.kode_anggota ?? '-'})
                </p>
              </div>
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap',
                  gayaStatus,
                )}
              >
                {label}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
              {[
                ['Pinjaman', formatRupiah(t.pinjaman)],
                [`Bunga ${t.bunga_persen}%/bulan`, formatRupiah(t.bunga_per_bulan)],
                ['Tanggal gadai', formatTanggal(t.tanggal_gadai)],
                [
                  aktif ? 'Jatuh tempo' : 'Tanggal tebus',
                  formatTanggal(aktif ? t.jatuh_tempo : t.tanggal_tebus),
                ],
                ['Bulan terbayar', `${t.ringkasan.bulan_terbayar} bulan`],
                ['Total bunga terbayar', formatRupiah(t.ringkasan.total_bunga_terbayar)],
              ].map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs text-[#667085]">{k}</dt>
                  <dd className="font-medium break-words text-[#101828]">{v}</dd>
                </div>
              ))}
            </dl>
            {t.ringkasan.bulan_tertunggak > 0 && (
              <Alert variant="error">Menunggak {t.ringkasan.bulan_tertunggak} bulan.</Alert>
            )}
          </section>

          <div role="tablist" className="flex gap-1 rounded-full bg-white p-1">
            {[
              ['catat', 'Catat pembayaran'],
              ['riwayat', `Riwayat (${t.pembayaran.length})`],
            ].map(([nilai, teks]) => (
              <button
                key={nilai}
                role="tab"
                aria-selected={tab === nilai}
                onClick={() => setTab(nilai)}
                className={cn(
                  'min-h-11 flex-1 rounded-full px-4 text-sm font-semibold',
                  tab === nilai ? warna.gelap : 'text-[#667085]',
                )}
              >
                {teks}
              </button>
            ))}
          </div>

          {galatCetak && <Alert variant="error">{galatCetak}</Alert>}

          {tab === 'catat' && (
            <section className={cn(kartu, 'space-y-3')}>
              {terakhir?.kode === kode && (
                <Alert variant="success">
                  <p>
                    Pembayaran tercatat: {formatRupiah(terakhir.nominal)}, kuitansi{' '}
                    {terakhir.kuitansi}. Jatuh tempo berikutnya{' '}
                    {formatTanggal(terakhir.jatuh_tempo)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => lihatKuitansi(terakhir.kuitansi)}
                    className={cn(pill, warna.gelap, 'mt-2 h-11')}
                  >
                    <ReceiptText className="size-4" aria-hidden /> Lihat & cetak kuitansi
                  </button>
                </Alert>
              )}
              {aktif ? (
                <FormBayar
                  t={t}
                  onTercatat={(k) => {
                    setTerakhir(k);
                    muatDetail();
                  }}
                />
              ) : (
                <p className="text-sm text-[#667085]">
                  Transaksi berstatus {label}, pembayaran bunga tidak bisa dicatat lagi.
                </p>
              )}
            </section>
          )}

          {tab === 'riwayat' &&
            (t.pembayaran.length === 0 ? (
              <p className={cn(kartu, 'text-center text-sm text-[#667085]')}>
                Belum ada pembayaran.
              </p>
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
                <ul
                  className={cn(kartu, 'space-y-2.5 lg:w-90 lg:shrink-0')}
                  aria-label="Daftar kuitansi"
                >
                  {t.pembayaran.map((p) => {
                    const aktifKu = p.kuitansi === dipilih.kuitansi;
                    return (
                      <li key={p.kuitansi}>
                        <button
                          type="button"
                          onClick={() => setPilih(p.kuitansi)}
                          aria-current={aktifKu}
                          className={cn(
                            'flex min-h-11 w-full items-center gap-2.5 rounded-2xl border-[1.5px] p-2.5 text-left text-xs leading-4',
                            aktifKu
                              ? 'border-[#059638] bg-[#e7f6ec]'
                              : 'border-transparent bg-[#f5f7f6] hover:bg-[#eceeed]',
                          )}
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white">
                            <ReceiptText className="size-4 text-[#059638]" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-[#101828]">{p.kuitansi}</span>
                            <span className="block truncate font-medium text-[#667085]">
                              Bunga bulan {teksBulan(p)} · {formatTanggalJam(p.tanggal_bayar)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-semibold text-[#101828]">
                              {formatRupiah(p.nominal)}
                            </span>
                            <span
                              className={cn(
                                'block font-medium',
                                p.status === 'batal' ? 'text-[#dc2626]' : 'text-[#2563eb]',
                              )}
                            >
                              {p.status === 'batal' ? 'Batal' : 'Bayar'}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <section
                  aria-label="Pratinjau kuitansi"
                  className="flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl bg-[#e9edeb] px-3 py-4 sm:px-6"
                >
                  <KuitansiDokumen ref={dokumen} t={t} k={dipilih} />
                  <button type="button" onClick={cetak} className={cn(pill, warna.lime)}>
                    <Printer className="size-4" aria-hidden /> Cetak
                  </button>
                </section>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
