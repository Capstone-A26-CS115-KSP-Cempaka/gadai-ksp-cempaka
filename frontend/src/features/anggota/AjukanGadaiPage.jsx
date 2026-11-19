import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Check, CircleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Halaman Ajukan Gadai: pilih barang dan lihat estimasi pinjaman (FR-07, FR-08, BR-01).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Acuan tampilan: Figma "A06 Ajukan Gadai — Data Barang" dan kotak kiri
 * "A07 Ajukan Gadai — Nominal & Kirim". Semua angka (persen, nilai acuan, bunga) dari back-end.
 *
 * TODO(Task D): langkah 2 "Dokumen & foto" (A06b), ringkasan + persetujuan, dan tombol
 * Kirim Pengajuan (POST /pengajuan) ditambahkan di task Ajukan Gadai.
 */

const LANGKAH = ['Data barang', 'Dokumen & foto', 'Nominal & kirim'];
const URUTAN = [1, 3]; // TODO(Task D): sisipkan langkah 2
const TAHUN_INI = new Date().getFullYear();
const DAFTAR_TAHUN = Array.from({ length: TAHUN_INI - 1989 }, (_, i) => TAHUN_INI - i); // BR-21
const MODEL_LAIN = 'lainnya';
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
        const selesai = no < langkah && URUTAN.includes(no);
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
    jenis && ['Pinjaman maks.', `Maks. ${jenis.persen_pinjaman_maks}% dari taksiran`],
    ['Bunga', `${ketentuan.bunga_persen}% per bulan`],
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

export function AjukanGadaiPage() {
  const navigate = useNavigate();
  const [katalog, setKatalog] = useState(null);
  const [galatMuat, setGalatMuat] = useState(null);
  const [estimasi, setEstimasi] = useState(null);
  const [galatEstimasi, setGalatEstimasi] = useState(null);
  const [langkah, setLangkah] = useState(1);

  const {
    register,
    watch,
    setValue,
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
  const model = merek?.model.find((m) => String(m.id) === modelId);
  const gram = jenis?.satuan === 'gram';
  const jumlahValid = gram ? /^\d+([.,]\d)?$/.test(jumlah) : /^\d+$/.test(jumlah);
  const jumlahAngka = Number(String(jumlah).replace(',', '.'));

  useEffect(() => {
    ambilJenisBarang()
      .then(setKatalog)
      .catch((err) => setGalatMuat(err.message));
  }, []);

  // Estimasi dihitung back-end setiap isian barang berubah (jeda 300 ms agar tidak membanjiri server).
  const siapHitung =
    merek && jumlahValid && jumlahAngka > 0 && (!jenis.pakai_tahun || tahun) && modelId;
  useEffect(() => {
    setEstimasi(null);
    setGalatEstimasi(null);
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
  }, [siapHitung, merek, model, jenis, tahun, jumlahAngka]);

  const lanjut = async () => {
    const ok = await trigger(['jenis_id', 'merek_id', 'model_id', 'tahun', 'jumlah', 'deskripsi']);
    if (!ok || !estimasi) return;
    if (!nominalTeks) setValue('nominal', estimasi.pinjaman_maks.toLocaleString('id-ID'));
    setLangkah(URUTAN[URUTAN.indexOf(langkah) + 1]);
  };

  if (galatMuat) return <Alert variant="error">{galatMuat}</Alert>;
  if (!katalog) return <p className="text-muted-foreground">Memuat katalog barang…</p>;

  const langkahBerikut = URUTAN[URUTAN.indexOf(langkah) + 1];
  const nominal = angka(nominalTeks);
  const { bunga_persen: bunga, masa_gadai_bulan: masa } = katalog.ketentuan;

  return (
    <section className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Ajukan Gadai</h1>
        <p className="text-sm text-muted-foreground">
          Langkah {langkah} dari 3 · {LANGKAH[langkah - 1].toLowerCase()}
        </p>
      </header>
      <Penanda langkah={langkah} />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <form noValidate className="space-y-5 rounded-2xl bg-background p-5">
          {/* Langkah 1 tetap terpasang (hanya disembunyikan) supaya isian tidak hilang. */}
          <div className={cn('space-y-5', langkah !== 1 && 'hidden')}>
            <h2 className="font-bold">Jenis barang</h2>
            <Kolom id="jenis_id" label="Jenis barang *" galat={errors.jenis_id}>
              <Select
                id="jenis_id"
                invalid={!!errors.jenis_id}
                {...register('jenis_id', {
                  required: 'Pilih jenis barang.',
                  onChange: () => {
                    setValue('merek_id', '');
                    setValue('model_id', '');
                  },
                })}
              >
                <option value="">Pilih jenis barang</option>
                {katalog.jenis_barang.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama} · maks {j.persen_pinjaman_maks}%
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
                    onChange: () => setValue('model_id', ''),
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
              <Kolom
                id="deskripsi"
                label="Deskripsi * (min. 10 karakter)"
                galat={errors.deskripsi}
                className="sm:row-span-2"
              >
                <textarea
                  id="deskripsi"
                  rows={4}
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
                label="Model *"
                galat={errors.model_id}
                petunjuk={merek && !merek.model.length ? 'Model belum terdaftar.' : undefined}
              >
                <Select
                  id="model_id"
                  disabled={!merek}
                  invalid={!!errors.model_id}
                  {...register('model_id', { required: 'Pilih model.' })}
                >
                  <option value="">Pilih model</option>
                  {merek?.model.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                  <option value={MODEL_LAIN}>Lainnya / tidak ada di daftar</option>
                </Select>
              </Kolom>
              {jenis?.pakai_tahun !== false ? (
                <Kolom id="tahun" label="Tahun pembelian *" galat={errors.tahun}>
                  <Select
                    id="tahun"
                    invalid={!!errors.tahun}
                    {...register('tahun', {
                      validate: (v) => !jenis?.pakai_tahun || !!v || 'Pilih tahun pembelian.',
                    })}
                  >
                    <option value="">Pilih tahun</option>
                    {DAFTAR_TAHUN.map((t) => (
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
                className="sm:col-start-3"
                petunjuk={
                  estimasi?.sumber_acuan === 'merek' ? 'Memakai nilai acuan merek.' : undefined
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
                    Acuan {merek.nama}
                    {model ? ` ${model.nama}` : ''}
                    {jenis.pakai_tahun ? ` · ${tahun}` : ''} · {formatRupiah(estimasi.nilai_acuan)}
                    {gram ? ` / gram × ${jumlah} gram` : ''}
                  </p>
                </div>
                <div className="rounded-xl bg-secondary p-4 text-white">
                  <p className="text-xs text-white/70">
                    Pinjaman maks. ({jenis.persen_pinjaman_maks}%)
                  </p>
                  <p className="mt-1 font-heading text-2xl font-bold text-primary">
                    {formatRupiah(estimasi.pinjaman_maks)}
                  </p>
                  <p className="mt-1 text-xs text-white/70">
                    min {formatRupiah(estimasi.pinjaman_min)} · perkiraan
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
                  <dt className="text-muted-foreground">Bunga per bulan ({bunga}%)</dt>
                  <dd className="font-semibold">
                    {formatRupiah(Math.round((nominal * bunga) / 100))}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">
                    Total bunga {masa} bulan ({bunga * masa}%)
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
                onClick={() => setLangkah(URUTAN[URUTAN.indexOf(langkah) - 1])}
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

        <PanelKetentuan jenis={jenis} ketentuan={katalog.ketentuan} />
      </div>
    </section>
  );
}
