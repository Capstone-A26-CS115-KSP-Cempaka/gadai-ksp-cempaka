import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Loader2, ReceiptText, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { TombolDokumen } from '@/features/anggota/TombolDokumen';
import { useJudul } from '@/features/anggota/useJudul';
import { formatPersen, formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import {
  ambilBukti,
  ambilTagihanTebus,
  ambilTransaksi,
  catatPembayaran,
  tebusTransaksi,
} from './api';
import { barisBayar, barisTebus } from './kuitansi';
import { PratinjauKuitansi } from './KuitansiDokumen';
import { TabBukti } from './TabBukti';
import { KoreksiTransaksi } from './KoreksiTransaksi';
import { RincianLelang } from '../pemantauan/Lelang';
import { BatalPembayaran } from './BatalPembayaran';

/**
 * FR-13, FR-14, FR-15, FR-48: cari transaksi GD, catat bunga / tebus tunai, lihat riwayat, cetak
 * kuitansi; verifikasi bukti transfer di tab terpisah (Bukti menunggu).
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

function FormBayar({ t, onTercatat, onGagal }) {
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
      onGagal();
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

/** FR-15: rincian biaya tebus per tanggal (dari back-end) → konfirmasi → Ditebus. */
function FormTebus({ t, onDitebus, onGagal }) {
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [metode, setMetode] = useState('tunai');
  const [hasil, setHasil] = useState(null);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    if (!tanggal) return;
    let usang = false;
    ambilTagihanTebus(t.kode, tanggal).then(
      (d) => !usang && setHasil({ tanggal, d }),
      (e) => !usang && setHasil({ tanggal, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [t.kode, tanggal]);
  // Rincian tanggal lama diabaikan sampai rincian tanggal baru datang.
  const r = hasil?.tanggal === tanggal ? hasil : null;

  const tebus = async () => {
    setProses(true);
    setGalat('');
    try {
      onDitebus(await tebusTransaksi(t.kode, { tanggal_tebus: tanggal, metode }));
    } catch (err) {
      setGalat(err.message);
      setProses(false);
      onGagal();
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="tanggal-tebus" className="block text-xs font-semibold text-[#101828]">
            Tanggal tebus
          </label>
          <input
            id="tanggal-tebus"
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
          <label htmlFor="metode-tebus" className="block text-xs font-semibold text-[#101828]">
            Metode
          </label>
          <select
            id="metode-tebus"
            value={metode}
            onChange={(e) => setMetode(e.target.value)}
            className={masukan}
          >
            <option value="tunai">Tunai</option>
            <option value="transfer">Transfer</option>
          </select>
        </div>
      </div>

      {!r && tanggal && <div className="py-3">{muat}</div>}
      {r?.galat && <Alert variant="error">{r.galat}</Alert>}
      {r?.d && (
        <dl className="space-y-2 rounded-2xl bg-[#f5f7f6] px-4 py-3 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-[#667085]">Pokok pinjaman</dt>
            <dd className="font-medium text-[#101828]">{formatRupiah(r.d.pokok)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[#667085]">
              Bunga belum dibayar ({r.d.bulan_belum_dibayar} × {formatRupiah(r.d.bunga_per_bulan)})
            </dt>
            <dd className="font-medium text-[#101828]">{formatRupiah(r.d.bunga)}</dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-[#e4e7ec] pt-2">
            <dt className="font-semibold text-[#101828]">Biaya tebus</dt>
            <dd className="text-base font-bold text-[#101828]">{formatRupiah(r.d.biaya_tebus)}</dd>
          </div>
          <p className="text-xs text-[#667085]">Tanpa denda atau biaya admin (BR-05).</p>
        </dl>
      )}
      <button
        type="button"
        disabled={!r?.d}
        onClick={() => setKonfirmasi(true)}
        className={cn(pill, warna.lime, 'w-full')}
      >
        Tebus barang
      </button>

      {konfirmasi && r?.d && (
        <Modal judul="Tebus barang ini?" onTutup={proses ? undefined : () => setKonfirmasi(false)}>
          <p className="mt-2 text-sm text-[#667085]">
            {t.nama_barang} diserahkan ke {t.anggota.nama} setelah membayar{' '}
            <strong className="text-[#101828]">{formatRupiah(r.d.biaya_tebus)}</strong> (
            {metode === 'tunai' ? 'tunai' : 'transfer'}). Transaksi menjadi Ditebus dan tidak bisa
            dibayar lagi.
          </p>
          {galat && (
            <Alert variant="error" className="mt-3 text-left">
              {galat}
            </Alert>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={proses}
              onClick={() => setKonfirmasi(false)}
              className={cn(pill, warna.soft)}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={proses}
              onClick={tebus}
              className={cn(pill, warna.lime)}
            >
              {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Ya, tebus
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function PembayaranPage() {
  useJudul('Pembayaran & Tebus', 'Catat pembayaran bunga, penebusan, dan kuitansinya');
  const { kode } = useParams();
  const [data, setData] = useState(null);
  const [galatMuat, setGalatMuat] = useState(null);
  const [cari] = useSearchParams();
  // ?tab=bukti dari Aksi Cepat di Beranda langsung membuka Bukti menunggu.
  const [tab, setTab] = useState(() => (cari.get('tab') === 'bukti' ? 'bukti' : 'catat'));
  const [terakhir, setTerakhir] = useState(null);
  const [pilih, setPilih] = useState(null);
  const [hasilTebus, setHasilTebus] = useState(null);
  const [segar, setSegar] = useState(0);
  const [menunggu, setMenunggu] = useState(null);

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
  // Gagal simpan (mis. 409 karena bukti baru masuk): muat ulang detail & angka tab Bukti menunggu.
  const segarkan = () => {
    muatDetail();
    setSegar((s) => s + 1);
  };

  // Daftar bukti Menunggu untuk tab Bukti menunggu (dan angkanya); `segar` berubah → muat ulang.
  useEffect(() => {
    let usang = false;
    ambilBukti('menunggu').then(
      (d) => !usang && setMenunggu({ d }),
      (e) => !usang && setMenunggu({ galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [segar]);

  // Hasil milik kode lain diabaikan. Tanpa :kode selalu false: `undefined === undefined`
  // pernah membuat halaman crash dua kali, jadi semua pencocokan kode lewat sini.
  const untukKodeIni = (x) => Boolean(kode) && x?.kode === kode;
  const t = untukKodeIni(data) ? data : null;
  const galat = untukKodeIni(galatMuat) ? galatMuat.pesan : '';

  const dipilih = t?.pembayaran.find((p) => p.kuitansi === pilih) ?? t?.pembayaran[0];
  // Kuitansi pembayaran yang baru dicatat, tampil di tab yang sama setelah detail dimuat ulang.
  const kuitansiBaru = untukKodeIni(terakhir)
    ? t?.pembayaran.find((p) => p.kuitansi === terakhir.kuitansi)
    : null;
  // Respons tebus memuat rincian bulan; setelah dimuat ulang cukup rincian tersimpan di detail.
  const rincianTebus = untukKodeIni(hasilTebus) ? hasilTebus : t?.tebus;
  const aktif = t?.status === 'gadai_aktif';
  // Selama ada bukti transfer Menunggu, back-end menolak pencatatan tunai (409): arahkan ke tabnya.
  const bukti = t?.bukti_menunggu;
  const pesanBukti = aktif && bukti && (
    <div className="space-y-2">
      <Alert variant="info">
        Ada bukti transfer {bukti.kode} ({bukti.jenis === 'tebus' ? 'penebusan' : 'bunga'}) yang
        menunggu verifikasi. Terima atau tolak dulu sebelum mencatat tunai.
      </Alert>
      <button type="button" onClick={() => setTab('bukti')} className={cn(pill, warna.lime)}>
        Buka Bukti menunggu
      </button>
    </div>
  );
  // Angka di tab: bukti GD yang dibuka saja, atau semua bila belum ada GD dipilih.
  const jumlahBukti = (menunggu?.d ?? []).filter((x) => !kode || x.transaksi.kode === kode).length;
  const [label, gayaStatus] = STATUS[t?.status] ?? [t?.status, ''];

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <div
        role="tablist"
        className="grid grid-cols-2 gap-1 rounded-3xl bg-white p-1 sm:flex sm:rounded-full"
      >
        {[
          ['catat', 'Catat bayar bunga'],
          ['tebus', 'Penebusan'],
          ['riwayat', t ? `Riwayat (${t.pembayaran.length})` : 'Riwayat'],
          ['bukti', `Bukti menunggu${menunggu?.d ? ` (${jumlahBukti})` : ''}`],
        ].map(([nilai, teks]) => (
          <button
            key={nilai}
            role="tab"
            aria-selected={tab === nilai}
            onClick={() => setTab(nilai)}
            className={cn(
              'min-h-11 flex-1 rounded-full px-2 text-sm font-semibold whitespace-nowrap sm:px-4',
              tab === nilai ? warna.gelap : 'text-[#667085]',
            )}
          >
            {teks}
          </button>
        ))}
      </div>

      {tab === 'bukti' && (
        <TabBukti
          key={kode}
          kode={kode}
          menunggu={menunggu}
          onBerubah={() => {
            setSegar((n) => n + 1);
            muatDetail();
          }}
        />
      )}
      {tab !== 'bukti' && <CariTransaksi key={kode} awal={kode} />}

      {tab !== 'bukti' && kode && !t && !galat && <div className={kartu}>{muat}</div>}
      {tab !== 'bukti' && galat && <Alert variant="error">{galat}</Alert>}

      {tab !== 'bukti' && t && (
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
            <TombolDokumen
              kode={t.kode}
              jenis="surat-gadai"
              className={cn(pill, warna.soft, 'px-4')}
            >
              Cetak / Unduh surat gadai
            </TombolDokumen>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
              {[
                ['Pinjaman', formatRupiah(t.pinjaman)],
                [`Bunga ${formatPersen(t.bunga_persen)}/bulan`, formatRupiah(t.bunga_per_bulan)],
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
                  <dd className="font-medium wrap-break-word text-[#101828]">{v}</dd>
                </div>
              ))}
            </dl>
            {t.ringkasan.bulan_tertunggak > 0 && (
              <Alert variant="error">Menunggak {t.ringkasan.bulan_tertunggak} bulan.</Alert>
            )}
            {aktif && <KoreksiTransaksi t={t} onDikoreksi={muatDetail} />}
            {t.lelang && <RincianLelang r={t.lelang} />}
          </section>

          {tab === 'catat' && (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
              <section className={cn(kartu, 'space-y-3', kuitansiBaru && 'lg:w-105 lg:shrink-0')}>
                {untukKodeIni(terakhir) && (
                  <Alert variant="success">
                    Pembayaran tercatat: {formatRupiah(terakhir.nominal)}, kuitansi{' '}
                    {terakhir.kuitansi}. Jatuh tempo berikutnya{' '}
                    {formatTanggal(terakhir.jatuh_tempo)}.
                  </Alert>
                )}
                {pesanBukti ||
                  (aktif ? (
                    <FormBayar
                      t={t}
                      onGagal={segarkan}
                      onTercatat={(k) => {
                        setTerakhir(k);
                        muatDetail();
                      }}
                    />
                  ) : (
                    <p className="text-sm text-[#667085]">
                      Transaksi berstatus {label}, pembayaran bunga tidak bisa dicatat lagi.
                    </p>
                  ))}
              </section>
              {/* Ponsel: kuitansi di atas formulir supaya langsung terlihat setelah menyimpan. */}
              {kuitansiBaru && (
                <div className="order-first flex lg:order-none lg:flex-1">
                  <PratinjauKuitansi isi={barisBayar(t, kuitansiBaru)} />
                </div>
              )}
            </div>
          )}

          {tab === 'tebus' &&
            (aktif ? (
              <section className={cn(kartu, 'space-y-3')}>
                {pesanBukti || (
                  <FormTebus
                    t={t}
                    onGagal={segarkan}
                    onDitebus={(h) => {
                      setHasilTebus(h);
                      muatDetail();
                    }}
                  />
                )}
              </section>
            ) : rincianTebus && t.status === 'ditebus' ? (
              <div className="space-y-3">
                <Alert variant="success">
                  Barang sudah ditebus {formatTanggalJam(rincianTebus.tanggal_tebus)} sebesar{' '}
                  {formatRupiah(rincianTebus.biaya_tebus)}.
                </Alert>
                <PratinjauKuitansi isi={barisTebus(t, rincianTebus)} />
              </div>
            ) : (
              <p className={cn(kartu, 'text-sm text-[#667085]')}>
                Transaksi berstatus {label}, tidak bisa ditebus.
              </p>
            ))}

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
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <BatalPembayaran
                    key={dipilih.kuitansi}
                    t={t}
                    p={dipilih}
                    onDibatalkan={muatDetail}
                  />
                  <PratinjauKuitansi isi={barisBayar(t, dipilih)} />
                </div>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
