import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, CircleAlert, Copy, Info, Minus, Plus, Upload } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import {
  ambilBuktiSaya,
  ambilDetailGadai,
  ambilRekening,
  ambilTagihan,
  kirimBukti,
} from '@/api/gadai';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { GambarBerkas } from '../Gambar';
import { useJudul } from '../useJudul';
import { LencanaGadai } from './GadaiSayaPage';
import { RiwayatBukti } from './RiwayatBukti';
import { teksBulan } from './status';

/**
 * A15 Bayar via Transfer: pilih rekening, bunga/tebus, lalu unggah bukti (FR-47, FR-49, BR-22 – BR-27).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Tagihan selalu dari back-end; nominal sengaja tidak diisi otomatis supaya anggota
 * menulis jumlah yang benar-benar diterima koperasi.
 */

const MAKS_GAMBAR = 2 * 1024 * 1024; // 2 MB, sama dengan back-end
const TIPE_GAMBAR = ['image/jpeg', 'image/png'];
const MAKS_BULAN = 12; // sama dengan pembayaran di loket
const angka = (teks = '') => Number(String(teks).replace(/\D/g, '')) || 0;

function Langkah({ no, children }) {
  return (
    <h2 className="flex items-center gap-2 font-bold">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs text-primary">
        {no}
      </span>
      {children}
    </h2>
  );
}

/** Label + kolom + pesan galat di bawahnya. */
function Kolom({ id, label, galat, children }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold">
        {label}
      </Label>
      {children}
      {galat && <p className="text-sm text-destructive">{galat}</p>}
    </div>
  );
}

/** Satu rekening tujuan: pilihan radio + tombol salin nomor. */
function PilihanRekening({ rekening: r, dipilih, onPilih }) {
  const [tersalin, setTersalin] = useState(false);
  const salin = async () => {
    try {
      await navigator.clipboard.writeText(r.nomor_rekening);
      setTersalin(true);
      setTimeout(() => setTersalin(false), 2000);
    } catch {
      setTersalin(false); // nomor tetap terlihat dan bisa disalin manual
    }
  };
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-2xl border p-3',
        dipilih ? 'border-success bg-success/10' : 'border-border bg-muted',
      )}
    >
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="radio"
          name="rekening"
          checked={dipilih}
          onChange={onPilih}
          className="size-4 shrink-0 accent-success"
        />
        <span className="min-w-0 text-sm">
          <span className="block font-semibold break-words">
            {r.nama_bank} · {r.nomor_rekening}
          </span>
          <span className="block text-xs break-words text-muted-foreground">
            a.n. {r.atas_nama}
          </span>
        </span>
      </label>
      <button
        type="button"
        onClick={salin}
        aria-label={`Salin nomor rekening ${r.nama_bank}`}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-background px-3 text-xs font-semibold"
      >
        {tersalin ? (
          <Check className="size-3.5 text-success" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
        {tersalin ? 'Tersalin' : 'Salin'}
      </button>
    </div>
  );
}

/**
 * Formulir bukti; dilepas saat masih ada bukti menunggu.
 * @param {{ g: object, rekening: object[], onTerkirim: (hasil: object) => void, onBatal: () => void }} props
 */
function FormBukti({ g, rekening, onTerkirim, onBatal }) {
  const [rekId, setRekId] = useState(rekening[0].id);
  const [jenis, setJenis] = useState('bunga');
  const [bulan, setBulan] = useState(1);
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [nominal, setNominal] = useState(0);
  const [gambar, setGambar] = useState(null);
  const [catatan, setCatatan] = useState('');
  const [hasilTagihan, setHasilTagihan] = useState(null); // { kunci, tagihan } | { kunci, galat }
  const [galat, setGalat] = useState({});
  const [proses, setProses] = useState(false);

  // Tagihan lama diabaikan begitu pilihan berubah, supaya angka yang tampil selalu milik pilihan ini.
  const kunci = `${jenis}|${bulan}|${tanggal}`;
  const { tagihan, galat: galatTagihan } = hasilTagihan?.kunci === kunci ? hasilTagihan : {};
  useEffect(() => {
    if (!tanggal) return undefined;
    let batal = false;
    ambilTagihan(g.kode, {
      jenis,
      tanggal,
      ...(jenis === 'bunga' && { jumlah_bulan: bulan }),
    }).then(
      (t) => !batal && setHasilTagihan({ kunci, tagihan: t }),
      (err) =>
        !batal && setHasilTagihan({ kunci, galat: err.details?.[0]?.message ?? err.message }),
    );
    return () => {
      batal = true;
    };
  }, [g.kode, jenis, bulan, tanggal, kunci]);

  const hapusGalat = (nama) =>
    setGalat((lama) => ({ ...lama, [nama]: undefined, umum: undefined }));

  const pilihGambar = (berkas) => {
    if (!berkas) return;
    const pesan = !TIPE_GAMBAR.includes(berkas.type)
      ? 'Gambar harus JPG atau PNG.'
      : berkas.size > MAKS_GAMBAR
        ? 'Ukuran gambar maksimal 2 MB.'
        : undefined;
    setGambar(pesan ? null : berkas);
    setGalat((lama) => ({ ...lama, gambar: pesan, umum: undefined }));
  };

  const kirim = async (e) => {
    e.preventDefault();
    if (!tagihan) return;
    const baru = {};
    if (!tanggal) baru.tanggal_transfer = 'Isi tanggal transfer.';
    if (!nominal) baru.nominal_transfer = 'Isi nominal yang diterima koperasi.';
    else if (nominal !== tagihan.nominal) {
      baru.nominal_transfer = `Nominal harus sama dengan tagihan ${formatRupiah(tagihan.nominal)}.`;
    }
    if (!gambar) baru.gambar = 'Unggah gambar bukti transfer.';
    setGalat(baru);
    if (Object.keys(baru).length) return;

    const fd = new FormData();
    fd.append('jenis', jenis);
    if (jenis === 'bunga') fd.append('jumlah_bulan', bulan);
    fd.append('rekening_tujuan_id', rekId);
    fd.append('nominal_transfer', nominal);
    fd.append('tanggal_transfer', tanggal);
    fd.append('catatan', catatan.trim());
    fd.append('gambar', gambar);
    setProses(true);
    try {
      onTerkirim(await kirimBukti(g.kode, fd));
    } catch (err) {
      const rinci = Object.fromEntries((err.details ?? []).map((d) => [d.field, d.message]));
      setGalat({ ...rinci, umum: rinci.nominal_transfer ? undefined : err.message });
    } finally {
      setProses(false);
    }
  };

  return (
    <form noValidate onSubmit={kirim} className="space-y-5 rounded-3xl bg-background p-5">
      <Langkah no={1}>Transfer ke rekening koperasi</Langkah>
      <div className="grid gap-3 xl:grid-cols-2">
        {rekening.map((r) => (
          <PilihanRekening
            key={r.id}
            rekening={r}
            dipilih={rekId === r.id}
            onPilih={() => setRekId(r.id)}
          />
        ))}
      </div>
      {galat.rekening_tujuan_id && (
        <p className="text-sm text-destructive">{galat.rekening_tujuan_id}</p>
      )}

      <Langkah no={2}>Pilih jenis pembayaran</Langkah>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Jenis pembayaran" className="flex flex-wrap gap-2">
          {[
            ['bunga', 'Bunga saja'],
            ['tebus', 'Tebus (pokok + bunga)'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={jenis === k}
              onClick={() => {
                setJenis(k);
                hapusGalat('nominal_transfer');
              }}
              className={cn(
                'min-h-11 rounded-full px-4 text-sm font-semibold',
                jenis === k ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {jenis === 'bunga' && (
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">Jumlah bulan</span>
            <div className="flex items-center rounded-full border border-border">
              <button
                type="button"
                aria-label="Kurangi bulan"
                disabled={bulan <= 1}
                onClick={() => setBulan(bulan - 1)}
                className="inline-flex size-11 items-center justify-center disabled:opacity-40"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <span aria-live="polite" className="w-6 text-center font-semibold">
                {bulan}
              </span>
              <button
                type="button"
                aria-label="Tambah bulan"
                disabled={bulan >= MAKS_BULAN}
                onClick={() => setBulan(bulan + 1)}
                className="inline-flex size-11 items-center justify-center disabled:opacity-40"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>
      <div
        aria-live="polite"
        className="flex flex-wrap items-end justify-between gap-2 rounded-2xl bg-secondary p-4 text-white"
      >
        <div>
          <p className="text-xs text-white/70">
            {jenis === 'tebus'
              ? 'Pokok + bunga yang belum dibayar'
              : tagihan
                ? `Bunga bulan ke-${teksBulan(tagihan)}`
                : 'Bunga'}
          </p>
          <p className="font-heading text-xl font-bold text-primary">
            {tagihan
              ? `Tagihan ${formatRupiah(tagihan.nominal)}`
              : galatTagihan
                ? 'Tagihan belum bisa dihitung'
                : tanggal
                  ? 'Menghitung…'
                  : 'Isi tanggal transfer'}
          </p>
        </div>
        {tagihan && (
          <p className="text-xs text-white/70">
            {tagihan.pokok > 0
              ? `${formatRupiah(tagihan.pokok)} + ${formatRupiah(tagihan.bunga)}`
              : `${formatRupiah(g.bunga_per_bulan)} × ${tagihan.jumlah_bulan} bulan`}{' '}
            · dihitung otomatis
          </p>
        )}
      </div>
      {galatTagihan && <Alert variant="error">{galatTagihan}</Alert>}

      <Langkah no={3}>Isi bukti transfer</Langkah>
      <div className="grid gap-4 sm:grid-cols-2">
        <Kolom id="nominal" label="Nominal diterima koperasi *" galat={galat.nominal_transfer}>
          <Input
            id="nominal"
            inputMode="numeric"
            placeholder="Rp"
            invalid={!!galat.nominal_transfer}
            value={nominal ? formatRupiah(nominal) : ''}
            onChange={(e) => {
              setNominal(angka(e.target.value));
              hapusGalat('nominal_transfer');
            }}
          />
        </Kolom>
        <Kolom id="tanggal" label="Tanggal transfer *" galat={galat.tanggal_transfer}>
          <Input
            id="tanggal"
            type="date"
            min={g.tanggal_gadai}
            max={hariIniWib()}
            invalid={!!galat.tanggal_transfer}
            value={tanggal}
            onChange={(e) => {
              setTanggal(e.target.value);
              hapusGalat('tanggal_transfer');
            }}
          />
        </Kolom>
        <Kolom id="gambar" label="Gambar bukti * (JPG/PNG, maks. 2 MB)" galat={galat.gambar}>
          <label
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm focus-within:ring-2 focus-within:ring-ring',
              gambar && 'border-success bg-success/10',
              galat.gambar && 'border-destructive',
            )}
          >
            <Upload className="size-4 shrink-0 text-success" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              {gambar
                ? `${gambar.name} · ${Math.max(1, Math.round(gambar.size / 1024))} KB`
                : 'Pilih gambar'}
            </span>
            {gambar && <span className="shrink-0 text-xs font-semibold text-success">Ganti</span>}
            <input
              id="gambar"
              type="file"
              accept={TIPE_GAMBAR.join(',')}
              className="sr-only"
              onChange={(e) => {
                pilihGambar(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
          {gambar && (
            <GambarBerkas
              berkas={gambar}
              alt="Pratinjau bukti"
              className="h-56 w-full bg-muted"
              pas
            />
          )}
        </Kolom>
        <Kolom id="catatan" label="Catatan (opsional, maks. 200)" galat={galat.catatan}>
          <Input
            id="catatan"
            maxLength={200}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />
        </Kolom>
      </div>

      <p className="flex gap-2 rounded-xl bg-warning/10 p-3 text-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        Biaya admin bank ditanggung anggota. Dana yang diterima harus sama dengan tagihan, tidak ada
        pembayaran sebagian. Jangan menulis nomor rekening Anda di catatan.
      </p>
      {galat.umum && <Alert variant="error">{galat.umum}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="ghost"
          className="rounded-full bg-muted"
          onClick={onBatal}
          disabled={proses}
        >
          Batal
        </Button>
        <Button type="submit" className="rounded-full" loading={proses} disabled={!tagihan}>
          Kirim Bukti
        </Button>
      </div>
    </form>
  );
}

export function BayarTransferPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [terkirim, setTerkirim] = useState(null);
  const g = data?.g;
  useJudul('Bayar via Transfer', g ? `${g.kode} · ${g.nama_barang}` : kode);

  const muat = useCallback(() => {
    Promise.all([ambilDetailGadai(kode), ambilRekening(), ambilBuktiSaya(kode)]).then(
      ([gadai, rekening, bukti]) => setData({ g: gadai, rekening, bukti }),
      (err) => setGalat(err.message),
    );
  }, [kode]);
  useEffect(muat, [muat]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat…</p>;

  const keDetail = () => navigate(`/anggota/gadai/${kode}`);
  const halangan =
    g.status !== 'gadai_aktif'
      ? 'Gadai ini sudah selesai, pembayaran tidak bisa dikirim lagi.'
      : g.bukti_menunggu
        ? 'Bukti Anda sedang menunggu verifikasi Pengurus. Bukti berikutnya bisa dikirim setelah bukti ini diperiksa.'
        : !data.rekening.length
          ? 'Belum ada rekening koperasi yang aktif. Silakan bayar tunai di kantor koperasi.'
          : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-background p-4">
        <Button variant="outline" className="min-h-9 rounded-full px-3" onClick={keDetail}>
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Button>
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-heading font-bold">{g.nama_barang}</p>
          <p className="text-xs text-muted-foreground">
            {g.kode} · bunga {formatRupiah(g.bunga_per_bulan)}/bulan
            {g.status === 'gadai_aktif' && ` · jatuh tempo ${formatTanggal(g.jatuh_tempo)}`}
          </p>
        </div>
        <LencanaGadai gadai={g} ambang={g.ambang_hari} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
        {halangan ? (
          <Alert>{halangan}</Alert>
        ) : (
          <FormBukti
            g={g}
            rekening={data.rekening}
            onBatal={keDetail}
            onTerkirim={(hasil) => {
              setTerkirim(hasil);
              muat();
            }}
          />
        )}
        <aside className="rounded-3xl bg-background p-5">
          <h2 className="font-bold">Status bukti transfer</h2>
          <RiwayatBukti bukti={data.bukti} />
          <p className="mt-4 flex gap-2 rounded-xl bg-blue-50 p-3 text-xs">
            <Info className="size-4 shrink-0 text-blue-600" aria-hidden />
            Satu gadai hanya boleh punya satu bukti yang menunggu verifikasi. Bunga dihitung dari
            tanggal transfer.
          </p>
        </aside>
      </div>

      {terkirim && (
        <Modal judul="Bukti transfer terkirim" ikon={Check} onTutup={() => setTerkirim(null)}>
          <p className="mt-2 text-sm text-muted-foreground">
            Pengurus akan memeriksa bukti Anda. Pembayaran baru tercatat setelah bukti diterima.
          </p>
          <dl className="mt-4 space-y-2 rounded-xl bg-muted p-4 text-left text-sm">
            {[
              ['Nomor bukti', terkirim.kode],
              ['Status', 'Menunggu verifikasi'],
              ['Nominal', formatRupiah(terkirim.nominal_tagihan)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Link
              to="/anggota/gadai"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold"
            >
              Gadai Saya
            </Link>
            <Button className="rounded-full" onClick={() => setTerkirim(null)}>
              Lihat status
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
