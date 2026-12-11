import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, CircleAlert, CircleCheck, FileText, ImagePlus, Plus, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { ambilPengajuanSaya, kirimPengajuan } from '@/api/pengajuan';
import { formatPersen, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { GambarBerkas } from './Gambar';
import { useJudul } from './useJudul';

/**
 * Halaman Ajukan Gadai 3 langkah: data barang, dokumen & foto, nominal & kirim
 * (FR-34, FR-07, FR-08, BR-01, BR-12, BR-15).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Acuan tampilan: Figma A06, A06b, A07 dan "A Modal — Pengajuan Terkirim".
 * Semua angka (persen, nilai acuan, bunga) dari back-end.
 * Query ?jenis&merek&model&tahun&jumlah mengisi awal formulir (tombol "Ajukan ulang").
 */

const LANGKAH = ['Data barang', 'Dokumen & foto', 'Nominal & kirim'];
const MAKS_BERKAS = 2 * 1024 * 1024; // 2 MB, sama dengan back-end
const TIPE_FOTO = ['image/jpeg', 'image/png'];
const TIPE_DOKUMEN = [...TIPE_FOTO, 'application/pdf'];
const MAKS_DOKUMEN = 5;
/** Merek + model tanpa mengulang merek, mis. merek "iPhone" + model "iPhone 11" → "iPhone 11". */
const namaBarang = (merek, model) =>
  !model
    ? merek.nama
    : model.nama.toLowerCase().startsWith(`${merek.nama.toLowerCase()} `)
      ? model.nama
      : `${merek.nama} ${model.nama}`;

const TAHUN_INI = new Date().getFullYear();
const DAFTAR_TAHUN = Array.from({ length: TAHUN_INI - 1989 }, (_, i) => TAHUN_INI - i); // BR-21
const angka = (teks = '') => Number(String(teks).replace(/\D/g, '')) || 0;

/** Label + kolom + pesan galat di bawahnya. */
function Kolom({ id, label, galat, petunjuk, className, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="text-xs font-semibold">
        {label}
      </Label>
      {children}
      {galat ? (
        <p className="text-sm text-destructive">{galat.message}</p>
      ) : (
        petunjuk && <p className="text-xs text-muted-foreground">{petunjuk}</p>
      )}
    </div>
  );
}

/** Penanda langkah 1–3 di bawah judul halaman. */
function Penanda({ langkah }) {
  return (
    <ol className="grid grid-cols-3 gap-2 rounded-2xl bg-background p-2 text-xs font-semibold sm:text-sm">
      {LANGKAH.map((label, i) => {
        const no = i + 1;
        const aktif = no === langkah;
        const selesai = no < langkah;
        return (
          <li
            key={label}
            aria-current={aktif ? 'step' : undefined}
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-full px-3',
              aktif && 'bg-success/10',
              !aktif && !selesai && 'text-muted-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
                aktif && 'bg-secondary text-white',
                selesai && 'bg-success text-white',
                !aktif && !selesai && 'bg-muted',
              )}
            >
              {selesai ? <Check className="size-3.5" aria-hidden /> : no}
            </span>
            <span className="hidden sm:inline">
              {no}. {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Kotak kanan "Ketentuan {jenis}" (A06). */
function PanelKetentuan({ jenis, ketentuan }) {
  const baris = [
    jenis && ['Pinjaman maks.', `Maks. ${formatPersen(jenis.persen_pinjaman_maks)} dari taksiran`],
    ['Bunga', `${formatPersen(ketentuan.bunga_persen)} per bulan`],
    ['Masa gadai', `${ketentuan.masa_gadai_bulan} bulan`],
    ['Denda / biaya admin', 'Tidak ada'], // BR-05
  ].filter(Boolean);
  return (
    <aside className="h-fit rounded-2xl bg-background p-5">
      <h2 className="font-bold">Ketentuan {jenis?.nama ?? 'gadai'}</h2>
      <dl className="mt-3 space-y-3 text-sm">
        {baris.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

/**
 * Cek berkas di peramban sebelum diunggah (back-end tetap mengecek isinya).
 * @returns {string|null} pesan galat, atau null bila boleh
 */
function cekBerkas(berkas, tipe) {
  if (!tipe.includes(berkas.type)) {
    return tipe.includes('application/pdf')
      ? 'Dokumen harus JPG, PNG, atau PDF.'
      : 'Foto harus JPG atau PNG.';
  }
  if (berkas.size > MAKS_BERKAS) return 'Ukuran berkas maksimal 2 MB.';
  return null;
}

/**
 * Satu kotak foto: kosong = tombol pilih, terisi = pratinjau + tombol hapus.
 * @param {{ no: number, isi: File | null }} props
 */
function SlotFoto({ no, isi, onPilih, onHapus }) {
  if (isi) {
    return (
      <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
        <GambarBerkas berkas={isi} alt={`Foto ${no}`} className="size-full" />
        <button
          type="button"
          onClick={onHapus}
          aria-label={`Hapus foto ${no}`}
          className="absolute top-1 right-1 inline-flex size-9 items-center justify-center rounded-full bg-background/90"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-sm text-muted-foreground hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
      <ImagePlus className="size-6 text-success" aria-hidden />
      Foto {no}
      <input
        type="file"
        accept={TIPE_FOTO.join(',')}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files[0]) onPilih(e.target.files[0]);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/** Kotak kanan langkah 3 "Ringkasan & persetujuan" (A07). */
function PanelRingkasan({ baris, setuju, onSetuju, galat, bisaKirim, proses, onKirim }) {
  return (
    <aside className="h-fit space-y-4 rounded-2xl bg-background p-5">
      <h2 className="font-bold">Ringkasan & persetujuan</h2>
      <dl className="space-y-3 text-sm">
        {baris.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {/* BR-12: estimasi bukan janji. */}
      <label className="flex gap-3 rounded-xl bg-muted p-3 text-sm">
        <input
          type="checkbox"
          checked={setuju}
          onChange={(e) => onSetuju(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-success"
        />
        Saya paham estimasi ini bukan janji. Nilai pinjaman final ditentukan Pengurus setelah barang
        diperiksa.
      </label>
      {galat && <Alert variant="error">{galat}</Alert>}
      <Button
        className="w-full rounded-full"
        disabled={!bisaKirim}
        loading={proses}
        onClick={onKirim}
      >
        Kirim pengajuan
      </Button>
    </aside>
  );
}

export function AjukanGadaiPage() {
  const navigate = useNavigate();
  const [katalog, setKatalog] = useState(null);
  const [galatMuat, setGalatMuat] = useState(null);
  const [estimasi, setEstimasi] = useState(null);
  const [galatEstimasi, setGalatEstimasi] = useState(null);
  const [langkah, setLangkah] = useState(1);
  const [params] = useSearchParams();
  const [foto, setFoto] = useState([null, null, null]);
  const [dokumen, setDokumen] = useState([]);
  const [galatBerkas, setGalatBerkas] = useState(null);
  const [setuju, setSetuju] = useState(false);
  const [proses, setProses] = useState(false);
  const [galatKirim, setGalatKirim] = useState(null);
  const [terkirim, setTerkirim] = useState(null);
  const [kuota, setKuota] = useState(null);
  useJudul('Ajukan Gadai', `Langkah ${langkah} dari 3: ${LANGKAH[langkah - 1].toLowerCase()}`);

  const {
    register,
    watch,
    setValue,
    getValues,
    clearErrors,
    trigger,
    formState: { errors },
  } = useForm({
    mode: 'onTouched',
    defaultValues: { jenis_id: '', merek_id: '', model_id: '', tahun: '', jumlah: '1' },
  });
  const [jenisId, merekId, modelId, tahun, jumlah, nominalTeks] = watch([
    'jenis_id',
    'merek_id',
    'model_id',
    'tahun',
    'jumlah',
    'nominal',
  ]);

  const jenis = katalog?.jenis_barang.find((j) => String(j.id) === jenisId);
  const merek = jenis?.merek.find((m) => String(m.id) === merekId);
  // Barang di luar daftar harga ditolak (keputusan tim): model yang tidak bisa digadai disembunyikan,
  // dan tahun mengikuti tahun_diterima dari server. Merek tanpa model (emas, sepeda) memakai nilai merek.
  const punyaModel = !!merek?.model.length;
  const daftarModel = (merek?.model ?? []).filter(
    (m) => !jenis.pakai_tahun || m.tahun_diterima.length,
  );
  const model = daftarModel.find((m) => String(m.id) === modelId);
  const batasUmur = jenis?.batas_umur_tahun;
  const daftarTahun = punyaModel
    ? (model?.tahun_diterima ?? [])
    : DAFTAR_TAHUN.filter((t) => !batasUmur || t >= TAHUN_INI - batasUmur);
  const tahunSah = daftarTahun.some((t) => String(t) === tahun);
  const gram = jenis?.satuan === 'gram';
  const jumlahValid = gram ? /^\d+([.,]\d)?$/.test(jumlah) : /^\d+$/.test(jumlah);
  const jumlahAngka = Number(String(jumlah).replace(',', '.'));

  useEffect(() => {
    ambilJenisBarang()
      .then((data) => {
        setKatalog(data);
        // "Ajukan ulang": isi awal dari query; isian tetap bisa diubah.
        if (params.get('jenis')) {
          setValue('jenis_id', params.get('jenis'));
          setValue('merek_id', params.get('merek') ?? '');
          setValue('model_id', params.get('model') ?? '');
          setValue('tahun', params.get('tahun') ?? '');
          setValue('jumlah', (params.get('jumlah') ?? '1').replace('.', ','));
        }
      })
      .catch((err) => setGalatMuat(err.message));
  }, [params, setValue]);

  // Kuota dicek di awal supaya anggota tidak mengisi formulir yang pasti ditolak (BR-13).
  // Gagal memuat kuota tidak menghalangi formulir; back-end tetap menolak dengan 409.
  useEffect(() => {
    ambilPengajuanSaya()
      .then((d) => {
        const berjalan = d.pengajuan.filter((p) => ['diajukan', 'diterima'].includes(p.status));
        setKuota({ berjalan: berjalan.length, gadai: d.gadai_aktif ?? 0, maks: d.maks_aktif });
      })
      .catch(() => {});
  }, []);

  // Estimasi dihitung back-end setiap isian barang berubah (jeda 300 ms agar tidak membanjiri server).
  const siapHitung =
    merek &&
    jumlahValid &&
    jumlahAngka > 0 &&
    (!jenis.pakai_tahun || tahunSah) &&
    (!punyaModel || model);
  useEffect(() => {
    setEstimasi(null);
    setGalatEstimasi(null);
    // Barang berubah → nominal lama tidak berlaku; diisi ulang dari pinjaman maks. yang baru.
    setValue('nominal', '');
    if (!siapHitung) return undefined;
    const ctrl = new AbortController();
    const jeda = setTimeout(() => {
      ambilEstimasi(
        {
          merek_id: merek.id,
          model_id: model?.id,
          tahun: jenis.pakai_tahun ? Number(tahun) : undefined,
          jumlah: jumlahAngka,
        },
        ctrl.signal,
      )
        .then(setEstimasi)
        .catch((err) => !ctrl.signal.aborted && setGalatEstimasi(err.message));
    }, 300);
    return () => {
      clearTimeout(jeda);
      ctrl.abort();
    };
  }, [siapHitung, merek, model, jenis, tahun, jumlahAngka, setValue]);

  /** Mengosongkan isian turunan beserta pesan galat lamanya saat induknya diganti. */
  const kosongkan = (...kolom) => {
    kolom.forEach((k) => setValue(k, ''));
    clearErrors(kolom);
  };

  const lanjut = async () => {
    if (langkah === 1) {
      const ok = await trigger([
        'jenis_id',
        'merek_id',
        'model_id',
        'tahun',
        'jumlah',
        'deskripsi',
      ]);
      if (!ok || !estimasi) return;
      if (!nominalTeks) setValue('nominal', estimasi.pinjaman_maks.toLocaleString('id-ID'));
    }
    if (langkah === 2) {
      if (foto.some((f) => !f)) return setGalatBerkas('Unggah tepat 3 foto barang.');
      if (!dokumen.length) return setGalatBerkas('Unggah minimal 1 dokumen.');
    }
    setGalatBerkas(null);
    setLangkah(langkah + 1);
  };

  const gantiFoto = (i, baru) => setFoto((f) => f.map((x, j) => (j === i ? baru : x)));
  const pilihFoto = (i, berkas) => {
    const salah = cekBerkas(berkas, TIPE_FOTO);
    setGalatBerkas(salah);
    if (salah) return;
    gantiFoto(i, berkas);
  };
  const tambahDokumen = (daftar) => {
    const baru = [...daftar];
    const salah = baru.map((b) => cekBerkas(b, TIPE_DOKUMEN)).find(Boolean);
    if (salah) return setGalatBerkas(salah);
    if (dokumen.length + baru.length > MAKS_DOKUMEN) {
      return setGalatBerkas(`Maksimal ${MAKS_DOKUMEN} dokumen.`);
    }
    setGalatBerkas(null);
    setDokumen((d) => [...d, ...baru]);
  };

  const kirim = async () => {
    const ok = await trigger('nominal');
    if (!ok) return;
    const v = getValues();
    const fd = new FormData();
    fd.append('jenis_barang_id', jenis.id);
    fd.append('merek_id', merek.id);
    if (model) fd.append('model_id', model.id);
    if (jenis.pakai_tahun && v.tahun) fd.append('tahun_barang', v.tahun);
    fd.append('jumlah', jumlahAngka);
    fd.append('deskripsi', v.deskripsi.trim());
    fd.append('pinjaman_diminta', angka(v.nominal));
    fd.append('setuju', 'true');
    foto.forEach((f) => fd.append('foto', f));
    dokumen.forEach((d) => fd.append('dokumen', d));
    setProses(true);
    setGalatKirim(null);
    try {
      const hasil = await kirimPengajuan(fd);
      setTerkirim({ ...hasil, pinjaman_diminta: angka(v.nominal) });
    } catch (err) {
      const rinci = err.details?.map((d) => d.message).join(' ');
      setGalatKirim(rinci || err.message);
    } finally {
      setProses(false);
    }
  };

  if (galatMuat) return <Alert variant="error">{galatMuat}</Alert>;
  if (!katalog) return <p className="text-muted-foreground">Memuat katalog barang…</p>;
  if (kuota && !terkirim && kuota.berjalan + kuota.gadai >= kuota.maks) {
    return (
      <section className="space-y-4 rounded-2xl bg-background p-5">
        <Alert variant="error">
          Maksimal {kuota.maks} gadai aktif dan pengajuan berjalan sekaligus. Saat ini Anda punya{' '}
          {kuota.gadai} gadai aktif dan {kuota.berjalan} pengajuan berjalan. Tebus gadai atau tunggu
          pengajuan selesai sebelum mengajukan lagi.
        </Alert>
        <Button variant="outline" onClick={() => navigate('/anggota/pengajuan')}>
          Lihat Pengajuan Saya
        </Button>
      </section>
    );
  }

  const langkahBerikut = langkah < 3 ? langkah + 1 : null;
  const nominal = angka(nominalTeks);
  const nominalValid =
    !!estimasi && nominal >= estimasi.pinjaman_min && nominal <= estimasi.pinjaman_maks;
  const { bunga_persen: bunga, masa_gadai_bulan: masa } = katalog.ketentuan;

  return (
    <section className="space-y-4">
      <Penanda langkah={langkah} />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <form noValidate className="min-w-0 space-y-5 rounded-2xl bg-background p-5">
          {/* Langkah 1 tetap terpasang (hanya disembunyikan) supaya isian tidak hilang. */}
          <div className={cn('space-y-5', langkah !== 1 && 'hidden')}>
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <h2 className="font-bold">Jenis barang</h2>
              <Link
                to="/anggota/ajukan/cek"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-success underline-offset-4 hover:underline"
              >
                Cek barang & estimasi dulu
              </Link>
            </div>
            <Kolom id="jenis_id" label="Jenis barang *" galat={errors.jenis_id}>
              <Select
                id="jenis_id"
                invalid={!!errors.jenis_id}
                {...register('jenis_id', {
                  required: 'Pilih jenis barang.',
                  onChange: () => kosongkan('merek_id', 'model_id', 'tahun'),
                })}
              >
                <option value="">Pilih jenis barang</option>
                {katalog.jenis_barang.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama}, maks {formatPersen(j.persen_pinjaman_maks)}
                  </option>
                ))}
              </Select>
            </Kolom>

            <h2 className="font-bold">Merek, model, tahun & jumlah</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Kolom id="merek_id" label="Merek (sesuai jenis) *" galat={errors.merek_id}>
                <Select
                  id="merek_id"
                  disabled={!jenis}
                  invalid={!!errors.merek_id}
                  {...register('merek_id', {
                    required: 'Pilih merek.',
                    onChange: () => kosongkan('model_id', 'tahun'),
                  })}
                >
                  <option value="">Pilih merek</option>
                  {jenis?.merek.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </Select>
              </Kolom>
              <Kolom id="jumlah" label="Jumlah *" galat={errors.jumlah}>
                <Input
                  id="jumlah"
                  inputMode={gram ? 'decimal' : 'numeric'}
                  akhir={
                    <span className="text-sm text-muted-foreground">{gram ? 'gram' : 'unit'}</span>
                  }
                  invalid={!!errors.jumlah}
                  {...register('jumlah', {
                    validate: (v) =>
                      ((gram ? /^\d+([.,]\d)?$/ : /^\d+$/).test(v) &&
                        Number(v.replace(',', '.')) > 0) ||
                      (gram
                        ? 'Isi berat dalam gram, boleh 1 angka desimal (mis. 2,5).'
                        : 'Jumlah minimal 1 dan berupa bilangan bulat.'),
                  })}
                />
              </Kolom>
              <Kolom id="deskripsi" label="Deskripsi * (min. 10 karakter)" galat={errors.deskripsi}>
                <textarea
                  id="deskripsi"
                  rows={2}
                  maxLength={500}
                  placeholder="Kondisi dan kelengkapan, mis. mulus, charger & dus"
                  aria-invalid={!!errors.deskripsi || undefined}
                  className={cn(
                    'w-full rounded-md border border-border bg-background px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    errors.deskripsi && 'border-destructive',
                  )}
                  {...register('deskripsi', {
                    validate: (v = '') =>
                      (v.trim().length >= 10 && v.trim().length <= 500) ||
                      'Deskripsi 10–500 karakter.', // BR-15
                  })}
                />
              </Kolom>
              <Kolom
                id="model_id"
                label={merek && !punyaModel ? 'Model' : 'Model *'}
                galat={errors.model_id}
                petunjuk={
                  punyaModel && !daftarModel.length
                    ? 'Belum ada model merek ini yang bisa digadai.'
                    : undefined
                }
              >
                <Select
                  id="model_id"
                  disabled={!punyaModel}
                  invalid={!!errors.model_id}
                  {...register('model_id', {
                    validate: (v) =>
                      !punyaModel || daftarModel.some((m) => String(m.id) === v) || 'Pilih model.',
                    onChange: () => kosongkan('tahun'),
                  })}
                >
                  <option value="">
                    {merek && !punyaModel ? 'Tidak perlu model' : 'Pilih model'}
                  </option>
                  {daftarModel.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </Select>
              </Kolom>
              {jenis?.pakai_tahun !== false ? (
                <Kolom id="tahun" label="Tahun pembelian *" galat={errors.tahun}>
                  <Select
                    id="tahun"
                    disabled={!merek || (punyaModel && !model)}
                    invalid={!!errors.tahun}
                    {...register('tahun', {
                      validate: (v) =>
                        !jenis?.pakai_tahun ||
                        daftarTahun.some((t) => String(t) === v) ||
                        'Pilih tahun pembelian.',
                    })}
                  >
                    <option value="">Pilih tahun</option>
                    {daftarTahun.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </Kolom>
              ) : (
                <div className="hidden sm:block" />
              )}
              <Kolom
                id="nilai_acuan"
                label="Nilai acuan (otomatis)"
                petunjuk={
                  estimasi?.sumber_acuan === 'merek'
                    ? 'Memakai nilai acuan merek.'
                    : estimasi?.sumber_acuan === 'tahun_terdekat'
                      ? 'Dari tahun terdekat; Pengurus akan mengecek ulang.'
                      : undefined
                }
              >
                <Input
                  id="nilai_acuan"
                  readOnly
                  tabIndex={-1}
                  className="bg-muted"
                  value={
                    estimasi ? `${formatRupiah(estimasi.nilai_acuan)}${gram ? ' / gram' : ''}` : '–'
                  }
                />
              </Kolom>
            </div>
            {galatEstimasi && <Alert variant="error">{galatEstimasi}</Alert>}
          </div>

          {langkah === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-bold">Foto barang (tepat 3)</h2>
                <p className="text-sm text-muted-foreground">
                  JPG atau PNG, maks. 2 MB per foto. Foto dari beberapa sisi supaya kondisi barang
                  terlihat jelas.
                </p>
              </div>
              <div className="grid max-w-md grid-cols-3 gap-3">
                {foto.map((f, i) => (
                  <SlotFoto
                    key={i}
                    no={i + 1}
                    isi={f}
                    onPilih={(b) => pilihFoto(i, b)}
                    onHapus={() => gantiFoto(i, null)}
                  />
                ))}
              </div>

              <div>
                <h2 className="font-bold">Dokumen pendukung (min. 1)</h2>
                <p className="text-sm text-muted-foreground">
                  {jenis?.dokumen_wajib ? `Wajib: ${jenis.dokumen_wajib}. ` : ''}JPG, PNG, atau PDF,
                  maks. 2 MB per berkas.
                </p>
              </div>
              {dokumen.length > 0 && (
                <ul className="space-y-2">
                  {dokumen.map((d, i) => (
                    <li
                      key={`${d.name}-${i}`}
                      className="flex items-center gap-3 rounded-xl bg-muted px-3 py-2 text-sm"
                    >
                      {d.type === 'application/pdf' ? (
                        <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-success/10">
                          <FileText className="size-5 text-success" aria-hidden />
                        </span>
                      ) : (
                        <GambarBerkas berkas={d} alt={d.name} className="size-16 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      <button
                        type="button"
                        onClick={() => setDokumen((x) => x.filter((_, j) => j !== i))}
                        aria-label={`Hapus ${d.name}`}
                        className="inline-flex size-9 items-center justify-center rounded-full hover:bg-background"
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {dokumen.length < MAKS_DOKUMEN && (
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                  <Plus className="size-4" aria-hidden /> Tambah dokumen
                  <input
                    type="file"
                    multiple
                    accept={TIPE_DOKUMEN.join(',')}
                    className="sr-only"
                    onChange={(e) => {
                      tambahDokumen(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              {galatBerkas && <Alert variant="error">{galatBerkas}</Alert>}
            </div>
          )}

          {langkah === 3 && estimasi && (
            <div className="space-y-5">
              <h2 className="font-bold">Estimasi & nominal yang diminta</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-muted p-4">
                  <p className="text-xs text-muted-foreground">Estimasi taksiran</p>
                  <p className="mt-1 font-heading text-2xl font-bold">
                    {formatRupiah(estimasi.taksiran)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Acuan {namaBarang(merek, model)}
                    {jenis.pakai_tahun ? `, ${tahun}` : ''}, {formatRupiah(estimasi.nilai_acuan)}
                    {gram ? ` / gram × ${jumlah} gram` : ''}
                  </p>
                </div>
                <div className="rounded-xl bg-secondary p-4 text-white">
                  <p className="text-xs text-white/70">
                    Pinjaman maks. ({formatPersen(jenis.persen_pinjaman_maks)})
                  </p>
                  <p className="mt-1 font-heading text-2xl font-bold text-primary">
                    {formatRupiah(estimasi.pinjaman_maks)}
                  </p>
                  <p className="mt-1 text-xs text-white/70">
                    min {formatRupiah(estimasi.pinjaman_min)}, perkiraan
                  </p>
                </div>
              </div>

              <Kolom id="nominal" label="Nominal diminta *" galat={errors.nominal}>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-heading text-lg font-bold">
                    Rp
                  </span>
                  <input
                    id="nominal"
                    inputMode="numeric"
                    aria-invalid={!!errors.nominal || undefined}
                    className={cn(
                      'flex min-h-14 w-full rounded-xl border-2 border-success bg-background pr-36 pl-12 font-heading text-lg font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      errors.nominal && 'border-destructive',
                    )}
                    {...register('nominal', {
                      onChange: (e) => {
                        const n = angka(e.target.value);
                        e.target.value = n ? n.toLocaleString('id-ID') : '';
                      },
                      validate: (v) => {
                        const n = angka(v);
                        if (n < estimasi.pinjaman_min)
                          return `Pinjaman minimal adalah ${formatRupiah(estimasi.pinjaman_min)}`;
                        if (n > estimasi.pinjaman_maks)
                          return `Pinjaman maksimal adalah ${formatRupiah(estimasi.pinjaman_maks)}`;
                        return true;
                      },
                    })}
                  />
                  {nominal >= estimasi.pinjaman_min && nominal <= estimasi.pinjaman_maks && (
                    <span className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                      ● Dalam rentang
                    </span>
                  )}
                </div>
              </Kolom>
              <div>
                <div className="h-2 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-success"
                    style={{
                      width: `${
                        estimasi.pinjaman_maks === estimasi.pinjaman_min
                          ? 100
                          : Math.min(
                              100,
                              Math.max(
                                0,
                                ((nominal - estimasi.pinjaman_min) /
                                  (estimasi.pinjaman_maks - estimasi.pinjaman_min)) *
                                  100,
                              ),
                            )
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                  <span>min {formatRupiah(estimasi.pinjaman_min)}</span>
                  <span>maks {formatRupiah(estimasi.pinjaman_maks)}</span>
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Bunga per bulan ({formatPersen(bunga)})</dt>
                  <dd className="font-semibold">
                    {formatRupiah(Math.round((nominal * bunga) / 100))}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">
                    Total bunga {masa} bulan ({formatPersen(bunga * masa)})
                  </dt>
                  <dd className="font-semibold">
                    {formatRupiah(Math.round((nominal * bunga) / 100) * masa)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Jatuh tempo pertama</dt>
                  <dd className="text-right font-semibold">1 bulan setelah transaksi disimpan</dd>
                </div>
              </dl>

              <p className="flex gap-2 rounded-xl bg-warning/10 p-3 text-sm">
                <CircleAlert className="size-4 shrink-0 text-warning" aria-hidden />
                Nominal harus di antara batas minimal dan maksimal. Pinjaman akhir ditentukan
                Pengurus setelah barang diperiksa.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            {langkah === 1 ? (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => navigate('/anggota')}
              >
                Batal
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => setLangkah(langkah - 1)}
              >
                Kembali
              </Button>
            )}
            {langkahBerikut && (
              <Button type="button" className="rounded-full px-6" onClick={lanjut}>
                Lanjut: {LANGKAH[langkahBerikut - 1]}
              </Button>
            )}
          </div>
        </form>

        {langkah === 3 && estimasi ? (
          <PanelRingkasan
            baris={[
              ['Barang', `${jenis.nama} ${namaBarang(merek, model)}`],
              ['Jumlah', `${jumlah} ${gram ? 'gram' : 'unit'}`],
              ...(jenis.pakai_tahun ? [['Tahun', tahun]] : []),
              ['Foto & dokumen', `${foto.length} foto, ${dokumen.length} dokumen`],
              ['Nominal diminta', formatRupiah(nominal)],
            ]}
            setuju={setuju}
            onSetuju={setSetuju}
            galat={galatKirim}
            bisaKirim={setuju && nominalValid}
            proses={proses}
            onKirim={kirim}
          />
        ) : (
          <PanelKetentuan jenis={jenis} ketentuan={katalog.ketentuan} />
        )}
      </div>

      {terkirim && (
        <Modal
          judul="Pengajuan terkirim"
          ikon={CircleCheck}
          onTutup={() => navigate('/anggota/pengajuan')}
        >
          <p className="mt-2 text-sm text-muted-foreground">
            Pengurus akan mereview pengajuan Anda. Notifikasi dikirim saat Diterima (batas datang 7
            hari) atau Ditolak.
          </p>
          <dl className="mt-4 space-y-2 rounded-2xl bg-muted p-3.5 text-left text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Nomor</dt>
              <dd className="font-semibold text-success">{terkirim.kode}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-semibold text-blue-600">Diajukan</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Pinjaman diminta</dt>
              <dd className="font-semibold">{formatRupiah(terkirim.pinjaman_diminta)}</dd>
            </div>
          </dl>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button variant="outline" className="rounded-full" onClick={() => navigate('/anggota')}>
              Ke Beranda
            </Button>
            <Button
              className="rounded-full"
              onClick={() => navigate(`/anggota/pengajuan/${terkirim.kode}`)}
            >
              Lihat pengajuan
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
