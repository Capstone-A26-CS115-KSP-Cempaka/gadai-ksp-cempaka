import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Info, MessageSquareText, Search } from 'lucide-react';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatPersen, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { InfoLipat } from '@/components/ui/info-lipat';
import { Stepper, StripLangkah, kelasAbu, kelasUtama } from './Alur';
import { BannerHalaman, IkonGaris, ikonJenis } from './Ilustrasi';
import { useJudul } from './useJudul';

/**
 * Cek Barang & Estimasi (Figma SA-12..SA-14, FR-51): barang apa saja yang diterima koperasi dan
 * kisaran pinjamannya, sebelum anggota mengisi pengajuan. Tiga langkah: jenis, merek & model, perkiraan.
 * Modul: anggota · Penanggung jawab: Hafizh
 *
 * Semua angka dari server: daftar dari GET /katalog/jenis-barang, perkiraan dari GET /katalog/estimasi
 * supaya sama dengan formulir pengajuan.
 * Barang di luar daftar harga tidak ditampilkan (keputusan tim E.1), jadi tidak ada "Model lain".
 */

const LANGKAH = ['Jenis barang', 'Merek & model', 'Perkiraan'];

/** Nama model tanpa mengulang merek, mis. merek Apple + "iPhone 13". */
const namaLengkap = (merek, model) =>
  !model
    ? merek.nama
    : model.nama.toLowerCase().startsWith(`${merek.nama.toLowerCase()} `)
      ? model.nama
      : `${merek.nama} ${model.nama}`;

/** Satu baris daftar: model (bila merek punya model) atau merek (emas, sepeda). */
function barisBarang(jenis) {
  return jenis.merek.flatMap((merek) =>
    merek.model.length
      ? merek.model.map((model) => ({
          id: `d${model.id}`,
          jenis,
          merek,
          model,
          diterima: model.kisaran != null,
          kisaran: model.kisaran,
        }))
      : [{ id: `m${merek.id}`, jenis, merek, model: null, diterima: true, kisaran: merek.kisaran }],
  );
}

/** Lencana diterima / belum bisa diterima. */
function Status({ diterima, batasUmur }) {
  return diterima ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-success">
      <span className="size-1.5 rounded-full bg-current" aria-hidden /> Diterima
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
      <span className="size-1.5 rounded-full bg-current" aria-hidden /> Belum bisa diterima
      {batasUmur ? `, umur > ${batasUmur} tahun` : ''}
    </span>
  );
}

/** Langkah 3: perkiraan pinjaman untuk satu barang. */
function PanelBarang({ barang, ketentuan }) {
  const { jenis, merek, model } = barang;
  const gram = jenis.satuan === 'gram';
  const pakaiTahun = jenis.pakai_tahun && !!model;
  const [tahun, setTahun] = useState(model?.tahun_diterima[0] ?? null);
  const [berat, setBerat] = useState('1');
  // Jawaban disimpan bersama kuncinya; jawaban untuk isian lama tidak ditampilkan.
  const [jawaban, setJawaban] = useState({ kunci: null });
  const beratValid = /^\d+([.,]\d)?$/.test(berat) && Number(berat.replace(',', '.')) > 0;
  const jumlah = gram ? Number(berat.replace(',', '.')) : 1;
  const siap = barang.diterima && (!gram || beratValid);
  const kunci = `${tahun}|${jumlah}`;
  const { hasil, galat } = jawaban.kunci === kunci ? jawaban : {};

  useEffect(() => {
    if (!siap) return undefined;
    const ctrl = new AbortController();
    const jeda = setTimeout(() => {
      ambilEstimasi(
        { merek_id: merek.id, model_id: model?.id, tahun: pakaiTahun ? tahun : undefined, jumlah },
        ctrl.signal,
      )
        .then((h) => setJawaban({ kunci, hasil: h }))
        .catch((err) => !ctrl.signal.aborted && setJawaban({ kunci, galat: err.message }));
    }, 300);
    return () => {
      clearTimeout(jeda);
      ctrl.abort();
    };
  }, [siap, merek, model, pakaiTahun, tahun, jumlah, kunci]);

  const ajukan = new URLSearchParams({
    jenis: jenis.id,
    merek: merek.id,
    ...(model && { model: model.id }),
    ...(pakaiTahun && tahun && { tahun }),
    jumlah: gram ? berat.replace(',', '.') : '1',
  });

  return (
    <section
      className="mx-auto flex max-w-180 flex-col gap-4 rounded-3xl bg-background p-5 max-sm:gap-3.5 max-sm:px-4 max-sm:py-6 sm:p-6"
      aria-labelledby="judul-barang"
    >
      <div className="flex flex-wrap items-center gap-3">
        <IkonGaris ikon={ikonJenis(jenis.nama)} />
        <div className="min-w-0 flex-1 basis-40">
          <h2
            id="judul-barang"
            className="text-lg font-bold wrap-break-word max-sm:text-base max-sm:leading-5.5"
          >
            {namaLengkap(merek, model)}
          </h2>
          <p className="text-xs text-muted-foreground">
            {jenis.nama}, pinjaman maks. {formatPersen(jenis.persen_pinjaman_maks)} dari taksiran
          </p>
        </div>
        <Status diterima={barang.diterima} batasUmur={jenis.batas_umur_tahun} />
      </div>

      {!barang.diterima ? (
        <Alert>
          Model ini belum bisa diterima koperasi
          {jenis.batas_umur_tahun
            ? ` karena semua tahunnya sudah lebih dari ${jenis.batas_umur_tahun} tahun.`
            : '.'}
        </Alert>
      ) : (
        <>
          {pakaiTahun && (
            <div className="space-y-1.5">
              <Label htmlFor="tahun">Tahun pembelian (sesuai nota/dus)</Label>
              <select
                id="tahun"
                value={tahun ?? ''}
                onChange={(e) => setTahun(Number(e.target.value))}
                className="min-h-12 w-full rounded-xl border border-border bg-background px-4 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {model.tahun_diterima.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!pakaiTahun && jenis.batas_umur_tahun && (
            <p className="text-sm text-muted-foreground">
              Diterima bila umur barang paling lama {jenis.batas_umur_tahun} tahun.
            </p>
          )}
          {gram && (
            <div className="space-y-1.5">
              <Label htmlFor="berat">Berat (gram)</Label>
              <Input
                id="berat"
                inputMode="decimal"
                value={berat}
                onChange={(e) => setBerat(e.target.value)}
                invalid={!beratValid}
                aria-describedby={beratValid ? undefined : 'berat-galat'}
                className="max-w-40"
              />
              {!beratValid && (
                <p id="berat-galat" className="text-sm text-destructive">
                  Isi berat dalam gram, paling banyak 1 angka di belakang koma.
                </p>
              )}
            </div>
          )}

          <div
            className="rounded-2xl bg-secondary p-5 text-white max-sm:rounded-[18px]"
            aria-live="polite"
          >
            <p className="text-xs text-white/80">Perkiraan pinjaman yang bisa Anda ajukan</p>
            {hasil ? (
              <>
                <p className="mt-1 font-heading text-2xl font-bold wrap-break-word text-primary max-sm:text-[22px] max-sm:leading-7 max-sm:text-[#99ff00] sm:text-[28px]">
                  {formatRupiah(hasil.pinjaman_min)} – {formatRupiah(hasil.pinjaman_maks)}
                </p>
                <dl className="mt-1.5 text-xs font-medium sm:hidden">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt>Bunga per bulan</dt>
                    <dd className="text-sm font-semibold">
                      ± {formatRupiah(hasil.estimasi_bunga)} ({formatPersen(ketentuan.bunga_persen)}
                      )
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-white/15 py-2">
                    <dt>Masa gadai</dt>
                    <dd className="text-sm font-semibold">{ketentuan.masa_gadai_bulan} bulan</dd>
                  </div>
                </dl>
                <p className="mt-1 text-xs text-white/80 max-sm:hidden">
                  Bunga sekitar {formatRupiah(hasil.estimasi_bunga)} per bulan (
                  {formatPersen(ketentuan.bunga_persen)}), masa gadai {ketentuan.masa_gadai_bulan}{' '}
                  bulan
                </p>
                {hasil.sumber_acuan && hasil.sumber_acuan !== 'tepat' && (
                  <p className="mt-2 text-xs text-white/80">
                    Harga acuan{' '}
                    {hasil.sumber_acuan === 'merek' ? 'memakai nilai merek' : 'dari tahun terdekat'}
                    ; Pengurus akan mengecek ulang.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-sm">{galat ?? (siap ? 'Menghitung…' : '-')}</p>
            )}
          </div>
        </>
      )}

      <div className="rounded-2xl bg-muted p-4 max-sm:rounded-2xl">
        <p className="text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
          Yang perlu dibawa
        </p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {[`${jenis.nama} yang akan digadaikan`, jenis.dokumen_wajib, 'KTP asli']
            .filter(Boolean)
            .map((x) => (
              <li key={x} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                {x}
              </li>
            ))}
        </ul>
      </div>

      <p className="flex gap-3 rounded-2xl bg-[#e8f0fe] p-4 text-sm max-sm:hidden">
        <Info className="mt-0.5 size-4 shrink-0 text-[#2563eb]" aria-hidden />
        {TEKS_PERKIRAAN}
      </p>
      <InfoLipat>{TEKS_PERKIRAAN}</InfoLipat>
      <div className="flex flex-wrap justify-end gap-3 max-sm:flex-col max-sm:gap-2.5">
        <Link to="/anggota/asisten" className={kelasAbu}>
          <MessageSquareText className="size-4" aria-hidden /> Tanya asisten
        </Link>
        {barang.diterima ? (
          <Link to={`/anggota/ajukan?${ajukan}`} className={kelasUtama}>
            Ajukan barang ini <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <button type="button" disabled className={kelasUtama}>
            Ajukan barang ini
          </button>
        )}
      </div>
    </section>
  );
}

const TEKS_PERKIRAAN =
  'Ini perkiraan, bukan janji pinjaman. Nilai akhir ditentukan setelah barang diperiksa di kantor.';

const kelasKembali =
  'inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70';

export function CekBarangPage() {
  const [katalog, setKatalog] = useState(null);
  const [galat, setGalat] = useState(null);
  const [langkah, setLangkah] = useState(1);
  const [cari, setCari] = useState('');
  const [jenisId, setJenisId] = useState(null);
  const [merekId, setMerekId] = useState(null);
  const [pilihId, setPilihId] = useState(null);

  useEffect(() => {
    ambilJenisBarang().then(setKatalog, (err) => setGalat(err.message));
  }, []);

  const semua = useMemo(
    () => katalog?.jenis_barang.flatMap((j) => barisBarang(j)) ?? [],
    [katalog],
  );
  const jenis = katalog?.jenis_barang.find((j) => j.id === jenisId);
  const merek = jenis?.merek.find((m) => m.id === merekId) ?? jenis?.merek[0];
  const pilih = semua.find((b) => b.id === pilihId);
  const kata = cari.trim().toLowerCase();
  // Saat mencari, semua jenis ikut dicari; tanpa kata kunci, daftar mengikuti merek terpilih.
  const daftar = kata
    ? semua.filter((b) => namaLengkap(b.merek, b.model).toLowerCase().includes(kata))
    : semua.filter((b) => b.jenis.id === jenisId && b.merek.id === merek?.id);
  const tanpaModel = jenis && jenis.merek.every((m) => !m.model.length);

  useJudul(
    'Cek Barang & Estimasi',
    langkah === 1
      ? 'Lihat barang yang diterima dan kisaran pinjamannya'
      : langkah === 2
        ? jenis?.nama
        : pilih && `${pilih.jenis.nama}, ${namaLengkap(pilih.merek, pilih.model)}`,
  );

  const ke = (n) => {
    setLangkah(n);
    window.scrollTo({ top: 0 });
  };

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!katalog) return <p className="text-sm text-muted-foreground">Memuat daftar barang…</p>;

  const kepala = (
    <div className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
      {langkah > 1 ? (
        <button type="button" onClick={() => ke(langkah - 1)} className={kelasKembali}>
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </button>
      ) : (
        <span />
      )}
      <Stepper langkah={LANGKAH} aktif={langkah} />
    </div>
  );

  const strip = (
    <StripLangkah
      langkah={LANGKAH}
      aktif={langkah}
      kembali={langkah > 1 ? () => ke(langkah - 1) : undefined}
    />
  );

  if (langkah === 1) {
    return (
      <div className="space-y-5">
        {kepala}
        {strip}
        <BannerHalaman
          label="Cek barang"
          judul="Tahu kisaran pinjaman sebelum ke kantor"
          deskripsi="Pilih jenis barang, sistem menghitung perkiraan dari harga pasar."
          diorama="banner-cek-barang"
          tombol={{ label: 'Lihat syarat barang', to: '/anggota/profil?panduan=0' }}
        />
        <ul
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
          aria-label="Jenis barang"
        >
          {katalog.jenis_barang.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                aria-pressed={j.id === jenisId}
                onClick={() => {
                  setJenisId(j.id);
                  setMerekId(null);
                  setPilihId(null);
                }}
                className={cn(
                  'flex h-full min-h-31 w-full flex-col items-start justify-between gap-4 rounded-3xl border-2 p-5 text-left font-semibold max-sm:min-h-0 max-sm:justify-start max-sm:gap-3.5 max-sm:rounded-[20px] max-sm:text-sm',
                  j.id === jenisId
                    ? 'border-success bg-[#e7f6ec]'
                    : 'border-transparent bg-background hover:bg-background/70',
                )}
              >
                <IkonGaris ikon={ikonJenis(j.nama)} className="max-sm:size-12" />
                {j.nama}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Barang lain?{' '}
            <Link to="/anggota/asisten" className="font-semibold text-[#0b5d2a] underline">
              Tanya asisten
            </Link>
            .
          </p>
          <button type="button" disabled={!jenis} onClick={() => ke(2)} className={kelasUtama}>
            Lanjut <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (langkah === 2) {
    return (
      <div className="space-y-5">
        {kepala}
        {strip}
        <Input
          type="search"
          ikon={Search}
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder='Cari merek atau model, mis. "Asus VivoBook"'
          aria-label="Cari merek atau model"
          className="max-w-105 rounded-full border-transparent max-sm:max-w-none"
        />
        <div
          className={cn(
            'grid items-start gap-4',
            !kata && !tanpaModel && 'lg:grid-cols-[16rem_minmax(0,1fr)]',
          )}
        >
          {!kata && !tanpaModel && (
            <ul className="space-y-1 rounded-3xl bg-background p-3" aria-label="Merek">
              {jenis.merek.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-pressed={m.id === merek?.id}
                    onClick={() => {
                      setMerekId(m.id);
                      setPilihId(null);
                    }}
                    className={cn(
                      'flex min-h-11 w-full items-center justify-between rounded-2xl px-3.5 text-sm font-semibold',
                      m.id === merek?.id ? 'bg-secondary text-white' : 'hover:bg-muted',
                    )}
                  >
                    {m.nama}
                    <ChevronRight
                      className={cn(
                        'size-4',
                        m.id === merek?.id ? 'text-primary' : 'text-muted-foreground',
                      )}
                      aria-hidden
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <section
            className="rounded-3xl bg-background p-5 max-sm:px-5 max-sm:py-4"
            aria-labelledby="judul-model"
          >
            <h2
              id="judul-model"
              className="font-sans text-base font-semibold max-sm:font-heading max-sm:leading-5.5 max-sm:font-bold"
            >
              {kata
                ? 'Hasil pencarian'
                : tanpaModel
                  ? `Merek ${jenis.nama}`
                  : `Model ${merek?.nama}`}
            </h2>
            <ul className="mt-3 space-y-2">
              {(kata || !tanpaModel ? daftar : semua.filter((b) => b.jenis.id === jenisId)).map(
                (b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      aria-pressed={b.id === pilihId}
                      onClick={() => setPilihId(b.id)}
                      className={cn(
                        'flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border px-3.5 py-2 text-left text-sm font-semibold max-sm:min-h-11',
                        b.id === pilihId
                          ? 'border-success bg-[#e7f6ec]'
                          : 'border-transparent bg-muted hover:bg-border/60',
                      )}
                    >
                      <span className="min-w-0 wrap-break-word">
                        {b.model ? namaLengkap(b.merek, b.model) : b.merek.nama}
                        {kata && (
                          <span className="font-normal text-muted-foreground">
                            , {b.jenis.nama}
                          </span>
                        )}
                      </span>
                      <Status diterima={b.diterima} batasUmur={b.jenis.batas_umur_tahun} />
                    </button>
                  </li>
                ),
              )}
            </ul>
            {kata && !daftar.length && (
              <p className="mt-3 text-sm text-muted-foreground">
                Barang tidak ditemukan. Hanya barang di daftar harga koperasi yang bisa diajukan.
              </p>
            )}
          </section>
        </div>
        <div className="flex justify-end">
          <button type="button" disabled={!pilih} onClick={() => ke(3)} className={kelasUtama}>
            Lanjut <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {kepala}
      {strip}
      {pilih && <PanelBarang key={pilih.id} barang={pilih} ketentuan={katalog.ketentuan} />}
    </div>
  );
}
