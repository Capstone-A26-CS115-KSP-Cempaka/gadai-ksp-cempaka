import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  Image as IkonGambar,
  Minus,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { ambilPengajuanSaya, kirimPengajuan } from '@/api/pengajuan';
import { PilihanBulat } from '@/features/pengurus/PilihanBulat';
import { formatPersen, formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  KepalaKonfirmasi,
  KotakSetuju,
  Nota,
  Ringkasan,
  SetelahIni,
  Stepper,
  StripLangkah,
  kelasAbu,
  kelasUtama,
} from './Alur';
import { GambarBerkas } from './Gambar';
import { IkonGaris, ikonJenis, spotJenis } from './Ilustrasi';
import { useJudul } from './useJudul';

/**
 * Halaman Ajukan Gadai 4 langkah: data barang, dokumen & foto, nominal, konfirmasi
 * (FR-34, FR-07, FR-08, BR-01, BR-12, BR-15).
 * Modul: anggota, penanggung jawab: Hafizh.
 * Semua angka (persen, nilai acuan, bunga, tahun) dari back-end.
 * Kondisi barang belum punya kolom sendiri, jadi ditulis di awal deskripsi ("Kondisi: ada lecet.").
 * Query ?jenis&merek&model&tahun&jumlah mengisi awal formulir (tombol "Ajukan ulang").
 */

const LANGKAH = ['Data barang', 'Dokumen & foto', 'Nominal', 'Konfirmasi'];
const MAKS_BERKAS = 2 * 1024 * 1024; // 2 MB, sama dengan back-end
const TIPE_FOTO = ['image/jpeg', 'image/png'];
const TIPE_DOKUMEN = [...TIPE_FOTO, 'application/pdf'];
const MAKS_DOKUMEN = 5;
const KONDISI = ['Mulus', 'Ada lecet', 'Rusak'];
const LABEL_FOTO = ['Tampak depan', 'Tampak samping', 'Detail kondisi'];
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
/** Deskripsi yang dikirim: kondisi + catatan anggota (BR-15: 10–500 karakter). */
const gabungDeskripsi = (kondisi, catatan = '') =>
  `Kondisi: ${kondisi.toLowerCase()}.${catatan.trim() ? ` ${catatan.trim()}` : ''}`;

/** Label + isian + pesan galat di bawahnya. */
function Kolom({ id, label, wajib, galat, petunjuk, className, children }) {
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
        {wajib && <span className="text-destructive"> *</span>}
      </Label>
      {children}
      {galat ? (
        <p className="text-sm text-destructive">{galat.message ?? galat}</p>
      ) : (
        petunjuk && <p className="text-xs text-muted-foreground">{petunjuk}</p>
      )}
    </div>
  );
}

/** Chip pilihan tunggal (tahun, kondisi). */
function Chip({ aktif, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktif}
      className={cn(
        'min-h-11 rounded-full border px-4 text-sm font-medium max-sm:min-h-10 max-sm:px-3.5',
        aktif
          ? 'border-success bg-[#e7f6ec] font-semibold text-[#0b5d2a]'
          : 'border-border hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

/** Panel kanan langkah 1: kisaran pinjaman (gelap bila sudah ada, putih bila belum). */
function PanelKisaran({ estimasi, galat, masa }) {
  if (!estimasi) {
    return (
      <div className="rounded-3xl border border-border bg-background p-6" aria-live="polite">
        <p className="text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
          Kisaran pinjaman
        </p>
        <p className="mt-2 font-heading text-[28px] font-bold text-border">Rp —</p>
        <p className={cn('mt-2 text-xs', galat ? 'text-destructive' : 'text-muted-foreground')}>
          {galat ??
            'Pilih jenis, merek, model, dan tahun beli. Kisaran pinjaman langsung muncul di sini.'}
        </p>
      </div>
    );
  }
  return (
    <div
      className="rounded-3xl bg-secondary p-6 text-white max-sm:px-4 max-sm:py-6"
      aria-live="polite"
    >
      <p className="text-xs font-semibold tracking-[0.6px] text-primary uppercase max-sm:text-[#99ff00]">
        Kisaran pinjaman
      </p>
      <p className="mt-2 font-heading text-2xl font-bold wrap-break-word text-primary max-sm:text-[22px] max-sm:leading-7 max-sm:text-[#99ff00]">
        {formatRupiah(estimasi.pinjaman_min)} – {formatRupiah(estimasi.pinjaman_maks)}
      </p>
      <dl className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-white/75">Bunga per bulan</dt>
          <dd className="font-semibold">± {formatRupiah(estimasi.estimasi_bunga)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-white/75">Masa gadai</dt>
          <dd className="font-semibold">{masa} bulan</dd>
        </div>
      </dl>
      {estimasi.sumber_acuan && estimasi.sumber_acuan !== 'tepat' && (
        <p className="mt-3 text-xs text-white/75">
          Harga acuan{' '}
          {estimasi.sumber_acuan === 'merek' ? 'memakai nilai merek' : 'dari tahun terdekat'};
          Pengurus akan mengecek ulang.
        </p>
      )}
    </div>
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
 * @param {{ label: string, isi: File | null }} props
 */
function SlotFoto({ label, isi, onPilih, onHapus }) {
  if (isi) {
    return (
      <div className="relative h-28 overflow-hidden rounded-2xl bg-muted max-sm:h-21">
        <GambarBerkas berkas={isi} alt={label} className="size-full" />
        <button
          type="button"
          onClick={onHapus}
          aria-label={`Hapus foto ${label.toLowerCase()}`}
          className="absolute top-1 right-1 inline-flex size-9 items-center justify-center rounded-full bg-background/90"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <label className="flex h-28 cursor-pointer flex-col max-sm:h-21 items-center justify-center gap-2 rounded-2xl bg-[#e8f0fe] px-2 text-center text-xs font-semibold text-[#2563eb] focus-within:ring-2 focus-within:ring-ring hover:brightness-97">
      <IkonGambar className="size-5" aria-hidden />
      {label}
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

/** Kartu putih satu langkah. */
function Kartu({ children, className }) {
  return (
    <div className={cn('space-y-5 rounded-3xl bg-background p-5 max-sm:px-4 sm:p-8', className)}>
      {children}
    </div>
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
  const [tahunLain, setTahunLain] = useState(false);
  const [foto, setFoto] = useState([null, null, null]);
  const [dokumen, setDokumen] = useState([]);
  const [galatBerkas, setGalatBerkas] = useState(null);
  const [setuju, setSetuju] = useState(false);
  const [galatSetuju, setGalatSetuju] = useState(null);
  const [proses, setProses] = useState(false);
  const [galatKirim, setGalatKirim] = useState(null);
  const [terkirim, setTerkirim] = useState(null);
  const [kuota, setKuota] = useState(null);
  useJudul(
    'Ajukan Gadai',
    `Langkah ${langkah} dari 4: ${LANGKAH[langkah - 1].toLowerCase()}`,
    false,
  );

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
    defaultValues: {
      jenis_id: '',
      merek_id: '',
      model_id: '',
      tahun: '',
      jumlah: '1',
      kondisi: '',
      deskripsi: '',
      nominal: '',
    },
  });
  const [jenisId, merekId, modelId, tahun, jumlah, kondisi, nominalTeks] = watch([
    'jenis_id',
    'merek_id',
    'model_id',
    'tahun',
    'jumlah',
    'kondisi',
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
    !!merek &&
    jumlahValid &&
    jumlahAngka > 0 &&
    (!jenis.pakai_tahun || tahunSah) &&
    (!punyaModel || !!model);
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
  const pilihJenis = (id) => {
    setValue('jenis_id', String(id), { shouldValidate: true });
    setValue('jumlah', '1');
    setTahunLain(false);
    kosongkan('merek_id', 'model_id', 'tahun');
  };
  const pilihTahun = (t) => setValue('tahun', String(t), { shouldValidate: true });
  const ubahJumlah = (d) =>
    setValue('jumlah', String(Math.max(1, (Number(jumlah) || 1) + d)), { shouldValidate: true });

  const ke = (n) => {
    setLangkah(n);
    window.scrollTo({ top: 0 });
  };
  const lanjut = async () => {
    if (langkah === 1) {
      const ok = await trigger([
        'jenis_id',
        'merek_id',
        'model_id',
        'tahun',
        'jumlah',
        'kondisi',
        'deskripsi',
      ]);
      if (!ok || !estimasi) return;
      if (!nominalTeks) setValue('nominal', estimasi.pinjaman_maks.toLocaleString('id-ID'));
    }
    if (langkah === 2) {
      if (!dokumen.length) return setGalatBerkas('Unggah minimal 1 dokumen.');
      if (foto.some((f) => !f)) return setGalatBerkas('Unggah tepat 3 foto barang.');
    }
    if (langkah === 3 && !(await trigger('nominal'))) return;
    setGalatBerkas(null);
    ke(langkah + 1);
  };

  const gantiFoto = (i, baru) => setFoto((f) => f.map((x, j) => (j === i ? baru : x)));
  const pilihFoto = (i, berkas) => {
    const salah = cekBerkas(berkas, TIPE_FOTO);
    setGalatBerkas(salah);
    if (!salah) gantiFoto(i, berkas);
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
    if (!setuju) return setGalatSetuju('Centang pernyataan di atas sebelum mengirim.');
    const v = getValues();
    const fd = new FormData();
    fd.append('jenis_barang_id', jenis.id);
    fd.append('merek_id', merek.id);
    if (model) fd.append('model_id', model.id);
    if (jenis.pakai_tahun && v.tahun) fd.append('tahun_barang', v.tahun);
    fd.append('jumlah', jumlahAngka);
    fd.append('deskripsi', gabungDeskripsi(v.kondisi, v.deskripsi));
    fd.append('pinjaman_diminta', angka(v.nominal));
    fd.append('setuju', 'true');
    foto.forEach((f) => fd.append('foto', f));
    dokumen.forEach((d) => fd.append('dokumen', d));
    setProses(true);
    setGalatKirim(null);
    try {
      const hasil = await kirimPengajuan(fd);
      setTerkirim({ ...hasil, pinjaman_diminta: angka(v.nominal), dikirim: new Date() });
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
      <section className="space-y-4 rounded-3xl bg-background p-5 sm:p-8">
        <Alert variant="error">
          Maksimal {kuota.maks} gadai aktif dan pengajuan berjalan sekaligus. Saat ini Anda punya{' '}
          {kuota.gadai} gadai aktif dan {kuota.berjalan} pengajuan berjalan. Tebus gadai atau tunggu
          pengajuan selesai sebelum mengajukan lagi.
        </Alert>
        <Link to="/anggota/pengajuan" className={kelasAbu}>
          Lihat Pengajuan Saya
        </Link>
      </section>
    );
  }

  const nominal = angka(nominalTeks);
  const nominalValid =
    !!estimasi && nominal >= estimasi.pinjaman_min && nominal <= estimasi.pinjaman_maks;
  const { bunga_persen: bunga, masa_gadai_bulan: masa } = katalog.ketentuan;
  const bungaBulan = Math.round((nominal * bunga) / 100);
  const nama = merek ? namaBarang(merek, model) : '';
  // Tiga tahun terbaru jadi chip; sisanya lewat "Lebih lama".
  const tahunChip = daftarTahun.slice(0, 3);
  const tahunSisa = daftarTahun.slice(3);
  const tahunDiSisa = tahunSisa.some((t) => String(t) === tahun);
  const isianLengkap = siapHitung && !!kondisi && !!estimasi;

  const tombolKembali = (
    <button type="button" onClick={() => ke(langkah - 1)} className={cn(kelasAbu, 'max-sm:hidden')}>
      Kembali
    </button>
  );
  const tombolLanjut = (
    <button type="button" onClick={lanjut} className={cn(kelasUtama, 'max-sm:w-full')}>
      Lanjut <ChevronRight className="size-4" aria-hidden />
    </button>
  );

  return (
    <section className="space-y-5">
      <StripLangkah
        langkah={LANGKAH}
        aktif={langkah}
        kembali={langkah > 1 ? () => ke(langkah - 1) : undefined}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
        {langkah > 1 ? (
          <button
            type="button"
            onClick={() => ke(langkah - 1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
          >
            <ChevronLeft className="size-4" aria-hidden /> Kembali
          </button>
        ) : (
          <Link
            to="/anggota/ajukan/cek"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0b5d2a] underline-offset-4 hover:underline"
          >
            Cek barang & estimasi dulu
          </Link>
        )}
        <Stepper langkah={LANGKAH} aktif={langkah} />
      </div>

      <form noValidate onSubmit={(e) => e.preventDefault()}>
        {/* Langkah 1 tetap terpasang (hanya disembunyikan) supaya isian tidak hilang. */}
        <div
          className={cn(
            'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]',
            langkah !== 1 && 'hidden',
          )}
        >
          <Kartu>
            <h2 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">
              Barang apa yang mau digadaikan?
            </h2>
            <Kolom label="Jenis barang" wajib galat={errors.jenis_id}>
              <input type="hidden" {...register('jenis_id', { required: 'Pilih jenis barang.' })} />
              <div className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-3 sm:grid-cols-5">
                {katalog.jenis_barang.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    aria-pressed={String(j.id) === jenisId}
                    onClick={() => pilihJenis(j.id)}
                    className={cn(
                      'flex min-h-23 flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-center text-sm font-medium',
                      String(j.id) === jenisId
                        ? 'border-success bg-[#e7f6ec] font-semibold ring-1 ring-success max-sm:text-[#0b5d2a]'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    <IkonGaris ikon={ikonJenis(j.nama)} />
                    {j.nama}
                  </button>
                ))}
              </div>
            </Kolom>

            <div className="grid gap-5 sm:grid-cols-2">
              <Kolom id="merek_id" label="Merek" wajib galat={errors.merek_id}>
                {/* Nilai disimpan di input tersembunyi (validasi react-hook-form), dipilih lewat dropdown bulat. */}
                <input type="hidden" {...register('merek_id', { required: 'Pilih merek.' })} />
                <PilihanBulat
                  id="merek_id"
                  label="Merek"
                  penuh
                  saringan={false}
                  disabled={!jenis}
                  invalid={!!errors.merek_id}
                  value={merekId}
                  onChange={(v) => {
                    setValue('merek_id', v, { shouldValidate: true });
                    kosongkan('model_id', 'tahun');
                  }}
                  pilihan={[
                    { nilai: '', label: 'Pilih merek' },
                    ...(jenis?.merek ?? []).map((m) => ({ nilai: String(m.id), label: m.nama })),
                  ]}
                />
              </Kolom>
              <Kolom
                id="model_id"
                label="Model"
                wajib={!merek || punyaModel}
                galat={errors.model_id}
                petunjuk={
                  punyaModel && !daftarModel.length
                    ? 'Belum ada model merek ini yang bisa digadai.'
                    : undefined
                }
              >
                <input
                  type="hidden"
                  {...register('model_id', {
                    validate: (v) =>
                      !punyaModel || daftarModel.some((m) => String(m.id) === v) || 'Pilih model.',
                  })}
                />
                <PilihanBulat
                  id="model_id"
                  label="Model"
                  penuh
                  saringan={false}
                  disabled={!punyaModel}
                  invalid={!!errors.model_id}
                  value={modelId}
                  onChange={(v) => {
                    setValue('model_id', v, { shouldValidate: true });
                    kosongkan('tahun');
                  }}
                  pilihan={[
                    {
                      nilai: '',
                      label: merek && !punyaModel ? 'Tidak perlu model' : 'Pilih model',
                    },
                    ...daftarModel.map((m) => ({ nilai: String(m.id), label: m.nama })),
                  ]}
                />
              </Kolom>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-5 max-sm:flex-col max-sm:gap-3.5">
              {jenis?.pakai_tahun !== false && (
                <Kolom label="Tahun beli" wajib galat={errors.tahun} className="min-w-0 flex-1">
                  <input
                    type="hidden"
                    {...register('tahun', {
                      validate: (v) =>
                        !jenis?.pakai_tahun ||
                        daftarTahun.some((t) => String(t) === v) ||
                        'Pilih tahun pembelian.',
                    })}
                  />
                  {!daftarTahun.length ? (
                    <p className="text-sm text-muted-foreground">
                      {merek ? 'Pilih model dulu.' : 'Pilih merek dan model dulu.'}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {tahunChip.map((t) => (
                        <Chip key={t} aktif={String(t) === tahun} onClick={() => pilihTahun(t)}>
                          {t}
                        </Chip>
                      ))}
                      {tahunSisa.length > 0 &&
                        (tahunLain || tahunDiSisa ? (
                          <PilihanBulat
                            label="Tahun lebih lama"
                            value={tahunDiSisa ? tahun : ''}
                            onChange={(v) => v && pilihTahun(v)}
                            pilihan={[
                              { nilai: '', label: 'Lebih lama' },
                              ...tahunSisa.map((t) => ({ nilai: String(t), label: String(t) })),
                            ]}
                          />
                        ) : (
                          <Chip aktif={false} onClick={() => setTahunLain(true)}>
                            Lebih lama
                          </Chip>
                        ))}
                    </div>
                  )}
                </Kolom>
              )}
              <Kolom
                id="jumlah"
                label={gram ? 'Berat' : 'Jumlah'}
                wajib
                galat={errors.jumlah}
                className={gram ? 'w-40' : undefined}
              >
                {gram ? (
                  <Input
                    id="jumlah"
                    inputMode="decimal"
                    akhir={<span className="text-sm text-muted-foreground">gram</span>}
                    invalid={!!errors.jumlah}
                    {...register('jumlah', {
                      validate: (v) =>
                        (/^\d+([.,]\d)?$/.test(v) && Number(v.replace(',', '.')) > 0) ||
                        'Isi berat dalam gram, boleh 1 angka desimal (mis. 2,5).',
                    })}
                  />
                ) : (
                  <div className="flex w-fit items-center gap-1 rounded-full bg-muted p-1 max-sm:p-0.5">
                    <button
                      type="button"
                      aria-label="Kurangi jumlah"
                      onClick={() => ubahJumlah(-1)}
                      className="inline-flex size-10 items-center justify-center rounded-full bg-background max-sm:size-9"
                    >
                      <Minus className="size-4" />
                    </button>
                    <input
                      id="jumlah"
                      inputMode="numeric"
                      className="w-10 bg-transparent text-center text-sm font-semibold focus-visible:outline-none"
                      {...register('jumlah', {
                        validate: (v) =>
                          (/^\d+$/.test(v) && Number(v) > 0) ||
                          'Jumlah minimal 1 dan berupa bilangan bulat.',
                      })}
                    />
                    <button
                      type="button"
                      aria-label="Tambah jumlah"
                      onClick={() => ubahJumlah(1)}
                      className="inline-flex size-10 items-center justify-center rounded-full bg-background max-sm:size-9"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                )}
              </Kolom>
            </div>

            <Kolom label="Kondisi" wajib galat={errors.kondisi}>
              <input
                type="hidden"
                {...register('kondisi', { required: 'Pilih kondisi barang.' })}
              />
              <div className="flex flex-wrap gap-2">
                {KONDISI.map((k) => (
                  <Chip
                    key={k}
                    aktif={kondisi === k}
                    onClick={() => setValue('kondisi', k, { shouldValidate: true })}
                  >
                    {k}
                  </Chip>
                ))}
              </div>
            </Kolom>

            <Kolom
              id="deskripsi"
              label={
                <>
                  Deskripsi{' '}
                  <span className="text-xs font-normal text-muted-foreground">(opsional)</span>
                </>
              }
              galat={errors.deskripsi}
            >
              <textarea
                id="deskripsi"
                rows={2}
                maxLength={480}
                placeholder="Kelengkapan atau catatan lain, misal: lengkap dengan charger & dus"
                aria-invalid={!!errors.deskripsi || undefined}
                className={cn(
                  'w-full rounded-xl border border-border bg-background px-4 py-3 text-base placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-sm',
                  errors.deskripsi && 'border-destructive',
                )}
                {...register('deskripsi', {
                  // BR-15: deskripsi yang dikirim (kondisi + catatan) maks. 500 karakter.
                  validate: (v = '') =>
                    gabungDeskripsi(getValues('kondisi') || 'ada lecet', v).length <= 500 ||
                    'Deskripsi terlalu panjang.',
                })}
              />
            </Kolom>
          </Kartu>

          <div className="space-y-3 lg:sticky lg:top-4">
            <PanelKisaran estimasi={estimasi} galat={galatEstimasi} masa={masa} />
            <p className="px-1 text-xs text-muted-foreground">
              {isianLengkap
                ? 'Perkiraan ini dari harga pasar. Nilai akhir ditentukan setelah barang dicek di kantor.'
                : 'Tombol aktif setelah semua isian bertanda * terisi.'}
            </p>
            <button
              type="button"
              onClick={lanjut}
              disabled={!isianLengkap}
              className={cn(
                kelasUtama,
                'w-full max-sm:min-h-13 disabled:cursor-not-allowed disabled:bg-border disabled:text-muted-foreground',
              )}
            >
              Lanjut ke foto barang <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        {langkah === 2 && (
          <Kartu className="mx-auto max-w-180">
            <div>
              <h2 className="font-sans text-base font-semibold max-sm:font-heading max-sm:font-bold">
                Dokumen pendukung<span className="text-destructive"> *</span>
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {jenis?.dokumen_wajib ? `${jenis.nama}: ${jenis.dokumen_wajib}. ` : ''}JPG, PNG,
                atau PDF, maks. 2 MB per berkas, paling banyak {MAKS_DOKUMEN}.
              </p>
              <ul className="mt-3 flex flex-wrap items-center gap-2 max-sm:flex-col max-sm:items-stretch">
                {dokumen.map((d, i) => (
                  <li
                    key={`${d.name}-${i}`}
                    className="flex min-h-10 items-center gap-2 rounded-xl bg-muted pr-1 pl-3 text-sm font-medium max-sm:justify-center"
                  >
                    {d.type === 'application/pdf' ? (
                      <FileText className="size-4 shrink-0 text-success" aria-hidden />
                    ) : (
                      <IkonGambar className="size-4 shrink-0 text-success" aria-hidden />
                    )}
                    <span className="max-w-44 truncate">{d.name}</span>
                    <button
                      type="button"
                      onClick={() => setDokumen((x) => x.filter((_, j) => j !== i))}
                      aria-label={`Hapus ${d.name}`}
                      className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
                {dokumen.length < MAKS_DOKUMEN && (
                  <li>
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring hover:bg-muted max-sm:w-full max-sm:justify-center max-sm:border-transparent">
                      <Plus className="size-4" aria-hidden /> Unggah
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
                  </li>
                )}
              </ul>
            </div>
            <div>
              <h2 className="font-sans text-base font-semibold max-sm:font-heading max-sm:font-bold">
                Foto barang, tepat 3 foto<span className="text-destructive"> *</span>
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                JPG atau PNG, maks. 2 MB per foto.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {foto.map((f, i) => (
                  <SlotFoto
                    key={LABEL_FOTO[i]}
                    label={LABEL_FOTO[i]}
                    isi={f}
                    onPilih={(b) => pilihFoto(i, b)}
                    onHapus={() => gantiFoto(i, null)}
                  />
                ))}
              </div>
            </div>
            <p className="flex gap-3 rounded-2xl bg-[#fef4e2] p-4 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              Foto hanya barang. Jangan sertakan wajah, KTP, atau dokumen lain.
            </p>
            {galatBerkas && <Alert variant="error">{galatBerkas}</Alert>}
            <div className="flex justify-end gap-3 max-sm:flex-col">
              {tombolKembali}
              {tombolLanjut}
            </div>
          </Kartu>
        )}

        {langkah === 3 && estimasi && (
          <Kartu className="mx-auto max-w-180">
            <h2 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">
              Berapa yang ingin Anda pinjam?
            </h2>
            <div className="rounded-2xl border border-success bg-[#e7f6ec] p-4">
              <p className="text-xs text-muted-foreground">Kisaran yang bisa Anda pinjam</p>
              <p className="mt-1 font-heading text-lg font-bold text-[#0b5d2a]">
                {formatRupiah(estimasi.pinjaman_min)} – {formatRupiah(estimasi.pinjaman_maks)}
              </p>
            </div>
            <Kolom
              id="nominal"
              label="Nominal diminta"
              wajib
              galat={errors.nominal}
              petunjuk="Isi nominal di dalam kisaran di atas."
            >
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-heading text-lg font-bold">
                  Rp
                </span>
                <input
                  id="nominal"
                  inputMode="numeric"
                  aria-invalid={!!errors.nominal || undefined}
                  className={cn(
                    'flex min-h-14 w-full rounded-2xl border-2 bg-background pl-12 font-heading text-lg font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    nominalValid ? 'pr-36' : 'pr-4',
                    errors.nominal ? 'border-destructive' : 'border-success',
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
                {nominalValid && (
                  <span className="absolute top-1/2 right-3 inline-flex -translate-y-1/2 items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden /> Dalam kisaran
                  </span>
                )}
              </div>
            </Kolom>
            <dl className="space-y-2 rounded-2xl bg-muted p-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Bunga per bulan ({formatPersen(bunga)})</dt>
                <dd>{formatRupiah(bungaBulan)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Total bunga {masa} bulan</dt>
                <dd>{formatRupiah(bungaBulan * masa)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Jatuh tempo pertama</dt>
                <dd className="text-right">1 bulan setelah gadai dicatat</dd>
              </div>
            </dl>
            <div className="flex justify-end gap-3 max-sm:flex-col">
              {tombolKembali}
              {tombolLanjut}
            </div>
          </Kartu>
        )}

        {langkah === 4 && estimasi && (
          <Kartu className="mx-auto max-w-160">
            <KepalaKonfirmasi
              spot={spotJenis(jenis.nama)}
              judul={`Kirim pengajuan ${nama}?`}
              sub="Cek sekali lagi. Pengajuan akan ditinjau Pengurus."
            />
            <Ringkasan
              baris={[
                ['Jenis', jenis.nama],
                [
                  'Barang',
                  `${nama}${jenis.pakai_tahun ? `, ${tahun}` : ''}, ${jumlah} ${gram ? 'gram' : 'unit'}`,
                ],
                ['Kondisi', kondisi],
                ['Dokumen', dokumen.map((d) => d.name).join(', ')],
                ['Foto', `${foto.filter(Boolean).length} foto`],
                ['Pinjaman diminta', formatRupiah(nominal), 'font-semibold'],
              ]}
            />
            {/* BR-12: estimasi bukan janji. */}
            <KotakSetuju
              checked={setuju}
              galat={galatSetuju}
              onChange={(e) => {
                setSetuju(e.target.checked);
                setGalatSetuju(null);
              }}
            >
              Saya paham estimasi ini bukan janji. Nilai pinjaman final ditentukan Pengurus setelah
              barang diperiksa.
            </KotakSetuju>
            <SetelahIni
              butir={[
                'Pengurus meninjau pengajuan Anda',
                'Jika diterima, bawa barang ke kantor dalam 7 hari',
              ]}
            />
            {galatKirim && <Alert variant="error">{galatKirim}</Alert>}
            <div className="flex flex-wrap justify-between gap-3 max-sm:flex-col max-sm:gap-2.5">
              <button type="button" onClick={() => ke(1)} className={kelasAbu}>
                Kembali periksa
              </button>
              <button
                type="button"
                onClick={kirim}
                disabled={proses || !nominalValid}
                className={kelasUtama}
              >
                <Send className="size-4" aria-hidden />
                {proses ? 'Mengirim…' : 'Kirim pengajuan'}
              </button>
            </div>
          </Kartu>
        )}
      </form>

      {terkirim && (
        <Nota
          hero="hero-nota-pengajuan"
          judul="Pengajuan terkirim"
          sub="Notifikasi dikirim saat pengajuan Diterima (batas datang 7 hari) atau Ditolak."
          baris={[
            ['Nomor', terkirim.kode, 'font-heading font-bold'],
            ['Barang', `${nama}${jenis.pakai_tahun ? `, ${tahun}` : ''}`],
            ['Dikirim', formatTanggalJam(terkirim.dikirim)],
            ['Status', 'Diajukan', 'font-semibold text-[#2563eb]'],
            ['Pinjaman diminta', formatRupiah(terkirim.pinjaman_diminta), 'font-semibold'],
          ]}
          catatan="Pinjaman final ditentukan Pengurus setelah barang diperiksa."
          aksi={
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => navigate('/anggota')}
                className={cn(kelasAbu, 'bg-background')}
              >
                Ke Beranda
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => navigate(`/anggota/pengajuan/${terkirim.kode}`)}
                className={kelasUtama}
              >
                Lihat pengajuan
              </button>
            </div>
          }
        />
      )}
    </section>
  );
}
