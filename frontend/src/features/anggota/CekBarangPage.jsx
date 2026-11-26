import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, ChevronRight, Info, Search } from 'lucide-react';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatPersen, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useJudul } from './useJudul';

/**
 * Cek Barang & Estimasi (Figma A16, FR-51): barang apa saja yang diterima koperasi dan kisaran
 * pinjamannya, sebelum anggota mengisi pengajuan.
 * Modul: anggota · Penanggung jawab: Hafizh
 *
 * Kisaran di daftar dihitung di peramban dari nilai acuan (perkiraan kasar); angka di panel kanan
 * selalu dari GET /katalog/estimasi supaya sama dengan formulir pengajuan.
 * Barang di luar daftar harga tidak ditampilkan (keputusan tim E.1), jadi tidak ada "Model lain".
 */

const jt = (n) =>
  `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: n >= 1e7 ? 1 : 2 })} jt`;
const rp = (n) => (n >= 1e6 ? jt(n) : formatRupiah(n).replace(/^Rp\s?/, ''));

/** Nama model tanpa mengulang merek, mis. merek Apple + "iPhone 13". */
const namaLengkap = (merek, model) =>
  !model
    ? merek.nama
    : model.nama.toLowerCase().startsWith(`${merek.nama.toLowerCase()} `)
      ? model.nama
      : `${merek.nama} ${model.nama}`;

/**
 * Satu baris daftar: model (bila merek punya model) atau merek (emas, sepeda).
 * Kisaran = pinjaman minimal tahun termurah sampai pinjaman maksimal tahun termahal yang diterima.
 */
function barisBarang(jenis, ketentuan) {
  const pinjaman = (nilai) => {
    const maks = Math.floor((nilai * jenis.persen_pinjaman_maks) / 100);
    return [Math.ceil(maks * ketentuan.faktor_pinjaman_min), maks];
  };
  return jenis.merek.flatMap((merek) => {
    if (!merek.model.length) {
      return [
        {
          id: `m${merek.id}`,
          jenis,
          merek,
          model: null,
          diterima: true,
          kisaran: pinjaman(merek.nilai_acuan),
        },
      ];
    }
    return merek.model.map((model) => {
      // Nilai tiap tahun diterima = baris tahun itu atau tahun terdekat sebelumnya (sama dengan server).
      const nilai = model.tahun_diterima
        .map((t) => model.nilai_acuan.find((b) => b.tahun <= t)?.nilai_acuan)
        .filter(Boolean);
      const diterima = nilai.length > 0;
      return {
        id: `d${model.id}`,
        jenis,
        merek,
        model,
        diterima,
        kisaran: diterima
          ? [pinjaman(Math.min(...nilai))[0], pinjaman(Math.max(...nilai))[1]]
          : null,
      };
    });
  });
}

function Chip({ aktif, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktif}
      className={cn(
        'min-h-9 rounded-full px-3 text-sm font-medium',
        aktif ? 'bg-secondary text-white' : 'bg-muted hover:bg-muted/70',
      )}
    >
      {children}
    </button>
  );
}

function Status({ diterima, batasUmur }) {
  return diterima ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
      <span className="size-1.5 rounded-full bg-current" aria-hidden /> Diterima
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
      <span className="size-1.5 rounded-full bg-current" aria-hidden /> Belum bisa diterima
      {batasUmur ? ` · umur > ${batasUmur} tahun` : ''}
    </span>
  );
}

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
      className="flex flex-col gap-4 rounded-2xl bg-background p-5"
      aria-labelledby="judul-barang"
    >
      <div>
        <h2 id="judul-barang" className="font-heading text-xl font-bold wrap-break-word">
          {namaLengkap(merek, model)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {jenis.nama} · pinjaman maks. {formatPersen(jenis.persen_pinjaman_maks)} dari taksiran
        </p>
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
            <fieldset>
              <legend className="text-sm font-semibold">Tahun pembelian (sesuai nota/dus)</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {model.tahun_diterima.map((t) => (
                  <Chip key={t} aktif={t === tahun} onClick={() => setTahun(t)}>
                    {t}
                  </Chip>
                ))}
              </div>
            </fieldset>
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

          <div className="rounded-xl bg-secondary p-4 text-white" aria-live="polite">
            <p className="text-sm text-white/80">Perkiraan pinjaman yang bisa Anda ajukan</p>
            {hasil ? (
              <>
                <p className="mt-1 font-heading text-2xl font-bold wrap-break-word text-primary">
                  {formatRupiah(hasil.pinjaman_min)} – {formatRupiah(hasil.pinjaman_maks)}
                </p>
                <p className="text-sm text-white/80">
                  Bunga sekitar {formatRupiah(hasil.estimasi_bunga)} / bulan (
                  {formatPersen(ketentuan.bunga_persen)})
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm">{galat ?? (siap ? 'Menghitung…' : '-')}</p>
            )}
          </div>
        </>
      )}

      <div>
        <p className="text-sm font-semibold">Yang perlu dibawa</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {[`${jenis.nama} yang akan digadaikan`, jenis.dokumen_wajib, 'KTP asli']
            .filter(Boolean)
            .map((x) => (
              <li key={x} className="flex gap-2">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                {x}
              </li>
            ))}
        </ul>
      </div>

      <p className="mt-auto flex gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
        <Info className="size-4 shrink-0" aria-hidden />
        Ini perkiraan, bukan janji pinjaman. Nilai akhir ditentukan setelah barang diperiksa di
        kantor.
      </p>
      <div className="grid gap-2">
        {barang.diterima ? (
          <Link
            to={`/anggota/ajukan?${ajukan}`}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-95"
          >
            Ajukan barang ini
          </Link>
        ) : (
          <Button disabled className="rounded-full">
            Ajukan barang ini
          </Button>
        )}
        <Link
          to="/anggota/asisten"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-muted px-4 text-sm font-semibold hover:bg-muted/70"
        >
          Tanya asisten
        </Link>
      </div>
    </section>
  );
}

export function CekBarangPage() {
  useJudul('Cek Barang & Estimasi', 'Lihat barang yang diterima dan kisaran pinjamannya');
  const [katalog, setKatalog] = useState(null);
  const [galat, setGalat] = useState(null);
  const [cari, setCari] = useState('');
  const [jenisId, setJenisId] = useState(null);
  const [merekId, setMerekId] = useState(null);
  const [pilihId, setPilihId] = useState(null);
  const panel = useRef(null);

  useEffect(() => {
    ambilJenisBarang().then(
      (d) => {
        setKatalog(d);
        setJenisId(d.jenis_barang[0]?.id ?? null);
      },
      (err) => setGalat(err.message),
    );
  }, []);

  const semua = useMemo(
    () => katalog?.jenis_barang.flatMap((j) => barisBarang(j, katalog.ketentuan)) ?? [],
    [katalog],
  );
  const jenis = katalog?.jenis_barang.find((j) => j.id === jenisId);
  const kata = cari.trim().toLowerCase();
  // Saat mencari, semua jenis ikut dicari; tanpa kata kunci, daftar mengikuti chip jenis & merek.
  const daftar = kata
    ? semua.filter((b) => namaLengkap(b.merek, b.model).toLowerCase().includes(kata))
    : semua.filter((b) => b.jenis.id === jenisId && (!merekId || b.merek.id === merekId));
  const pilih = daftar.find((b) => b.id === pilihId) ?? daftar[0];

  const pilihBarang = (id) => {
    setPilihId(id);
    // Di ponsel panel ada di bawah daftar, jadi digulir ke sana, tepat di bawah topbar yang menempel
    // (tinggi topbar berubah bila judulnya turun ke baris kedua).
    if (window.matchMedia('(max-width: 1023px)').matches)
      requestAnimationFrame(() => {
        const atas = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
        const y = panel.current.getBoundingClientRect().top + window.scrollY - atas - 8;
        window.scrollTo({ top: y, behavior: 'smooth' });
      });
  };

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!katalog) return <p className="text-sm text-muted-foreground">Memuat daftar barang…</p>;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <section
        className="@container min-w-0 rounded-2xl bg-background p-5"
        aria-label="Daftar barang"
      >
        <Input
          type="search"
          ikon={Search}
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder='Cari merek atau model, mis. "Asus VivoBook"'
          aria-label="Cari merek atau model"
          className="rounded-full bg-muted"
        />
        {!kata && (
          <>
            <p className="mt-4 text-sm font-semibold">Jenis barang</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {katalog.jenis_barang.map((j) => (
                <Chip
                  key={j.id}
                  aktif={j.id === jenisId}
                  onClick={() => {
                    setJenisId(j.id);
                    setMerekId(null);
                    setPilihId(null);
                  }}
                >
                  {j.nama}
                </Chip>
              ))}
            </div>
            {jenis?.merek.length > 0 && (
              <>
                <p className="mt-4 text-sm font-semibold">Merek</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Chip aktif={!merekId} onClick={() => setMerekId(null)}>
                    Semua
                  </Chip>
                  {jenis.merek.map((m) => (
                    <Chip
                      key={m.id}
                      aktif={m.id === merekId}
                      onClick={() => {
                        setMerekId(m.id);
                        setPilihId(null);
                      }}
                    >
                      {m.nama}
                    </Chip>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <ul className="mt-4 space-y-2">
          {daftar.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => pilihBarang(b.id)}
                aria-current={b.id === pilih?.id || undefined}
                className={cn(
                  'flex min-h-16 w-full items-center gap-3 rounded-xl border p-3 text-left',
                  b.id === pilih?.id
                    ? 'border-success bg-success/10'
                    : 'border-border hover:bg-muted',
                  !b.diterima && 'text-muted-foreground',
                )}
              >
                {/* Daftar sempit (ponsel, atau laptop kecil dengan panel di samping): kisaran turun ke bawah nama. */}
                <span className="flex min-w-0 flex-1 flex-col gap-2 @md:flex-row @md:items-center">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold wrap-break-word">
                      {b.model ? namaLengkap(b.merek, b.model) : b.merek.nama}
                      {kata && (
                        <span className="font-normal text-muted-foreground"> · {b.jenis.nama}</span>
                      )}
                    </span>
                    <span className="mt-1 block">
                      <Status diterima={b.diterima} batasUmur={b.jenis.batas_umur_tahun} />
                    </span>
                  </span>
                  {b.kisaran && (
                    <span className="shrink-0 @md:text-right">
                      <span className="block text-xs text-muted-foreground">
                        Kisaran pinjaman{b.jenis.satuan === 'gram' ? ' /gram' : ''}
                      </span>
                      <span className="block text-sm font-bold whitespace-nowrap text-foreground">
                        Rp{rp(b.kisaran[0])} – {rp(b.kisaran[1])}
                      </span>
                    </span>
                  )}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {!daftar.length && (
          <p className="mt-4 text-sm text-muted-foreground">
            Barang tidak ditemukan. Hanya barang di daftar harga koperasi yang bisa diajukan.
          </p>
        )}
      </section>

      <div ref={panel} className="lg:sticky lg:top-4">
        {pilih && <PanelBarang key={pilih.id} barang={pilih} ketentuan={katalog.ketentuan} />}
      </div>
    </div>
  );
}
