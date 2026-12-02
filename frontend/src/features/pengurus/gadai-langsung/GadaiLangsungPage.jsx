import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilEstimasi, ambilJenisBarang } from '@/api/katalog';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { PanelPeninjauan } from '../pengajuan/PanelPeninjauan';

const TAHUN_INI = new Date().getFullYear();
const KOSONG = {
  kode_anggota: '',
  jenis: '',
  merek: '',
  model: '',
  tahun: '',
  jumlah: '1',
  deskripsi: '',
};
const masukan =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm';

function Isian({ label, htmlFor, children }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[#101828]">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * FR-06 · Gadai langsung di kantor tanpa pengajuan online. Isian barang sama dengan formulir
 * pengajuan; estimasi dari back-end; bagian peninjauan memakai PanelPeninjauan.
 * Kuota 3 pengajuan aktif anggota tetap berlaku (dicek back-end).
 */
export function GadaiLangsungPage() {
  useJudul('Gadai Langsung', 'Anggota datang membawa barang tanpa pengajuan online');
  const [katalog, setKatalog] = useState(null);
  const [galatMuat, setGalatMuat] = useState('');
  const [cari] = useSearchParams();
  // ?anggota=AG-… dari tombol "Gadai langsung" di Profil Anggota.
  const [isi, setIsi] = useState(() => ({ ...KOSONG, kode_anggota: cari.get('anggota') ?? '' }));
  const [estimasi, setEstimasi] = useState(null); // { kunci, d } | { kunci, galat }
  const [ulang, setUlang] = useState(0); // naik → panel peninjauan baru
  const [selesai, setSelesai] = useState(false); // GD dibuat: isian dikunci, ringkasan tetap tampil

  useEffect(() => {
    ambilJenisBarang().then(setKatalog, (e) => setGalatMuat(e.message));
  }, []);

  const ubah =
    (k, reset = []) =>
    (e) =>
      setIsi((s) => ({
        ...s,
        ...Object.fromEntries(reset.map((r) => [r, ''])),
        [k]: e.target.value,
      }));

  const jenis = katalog?.jenis_barang.find((j) => String(j.id) === isi.jenis);
  const merek = jenis?.merek.find((m) => String(m.id) === isi.merek);
  // Sama dengan formulir pengajuan: model/tahun di luar daftar harga tidak ditampilkan.
  const punyaModel = !!merek?.model.length;
  const daftarModel = (merek?.model ?? []).filter(
    (m) => !jenis.pakai_tahun || m.tahun_diterima.length,
  );
  const model = daftarModel.find((m) => String(m.id) === isi.model);
  const batasUmur = jenis?.batas_umur_tahun;
  const daftarTahun = punyaModel
    ? (model?.tahun_diterima ?? [])
    : Array.from({ length: 40 }, (_, i) => TAHUN_INI - i).filter(
        (t) => !batasUmur || t >= TAHUN_INI - batasUmur,
      );
  const tahunSah = daftarTahun.some((t) => String(t) === isi.tahun);
  const gram = jenis?.satuan === 'gram';
  const jumlahAngka = Number(isi.jumlah.replace(',', '.'));
  const jumlahValid = (gram ? /^\d+([.,]\d)?$/ : /^\d+$/).test(isi.jumlah) && jumlahAngka > 0;

  const siap = merek && jumlahValid && (!jenis.pakai_tahun || tahunSah) && (!punyaModel || model);
  const q = siap && {
    merek_id: merek.id,
    model_id: model?.id,
    tahun: jenis.pakai_tahun ? Number(isi.tahun) : undefined,
    jumlah: jumlahAngka,
  };
  const kunci = q ? JSON.stringify(q) : '';
  useEffect(() => {
    if (!kunci) return undefined;
    const ctrl = new AbortController();
    const jeda = setTimeout(() => {
      ambilEstimasi(JSON.parse(kunci), ctrl.signal).then(
        (d) => setEstimasi({ kunci, d }),
        (e) => !ctrl.signal.aborted && setEstimasi({ kunci, galat: e.message }),
      );
    }, 300);
    return () => {
      clearTimeout(jeda);
      ctrl.abort();
    };
  }, [kunci]);
  const est = kunci && estimasi?.kunci === kunci ? estimasi : null;

  // Kode anggota → nama & status, supaya gadai tidak masuk ke anggota yang salah ketik.
  const kodeCari = isi.kode_anggota.trim().toUpperCase();
  const [anggota, setAnggota] = useState(null); // { kode, d: anggota|null } | { kode, galat }
  useEffect(() => {
    if (kodeCari.length < 4) return undefined;
    let usang = false;
    const jeda = setTimeout(() => {
      api.get('/anggota', { params: { kode: kodeCari } }).then(
        (r) => !usang && setAnggota({ kode: kodeCari, d: r.data.data[0] ?? null }),
        (e) => !usang && setAnggota({ kode: kodeCari, galat: e.message }),
      );
    }, 400);
    return () => {
      usang = true;
      clearTimeout(jeda);
    };
  }, [kodeCari]);
  const ang = anggota?.kode === kodeCari ? anggota : null;
  const anggotaSah = ang?.d?.status_akun === 'aktif';

  const lengkap = est?.d && anggotaSah && isi.deskripsi.trim().length >= 10;
  const simpan = ({ aksi: _aksi, ...peninjauan }) =>
    api
      .post('/transaksi', {
        kode_anggota: isi.kode_anggota.trim(),
        jenis_barang_id: jenis.id,
        merek_id: merek.id,
        model_id: model?.id,
        tahun_barang: jenis.pakai_tahun ? Number(isi.tahun) : undefined,
        jumlah: jumlahAngka,
        deskripsi: isi.deskripsi.trim(),
        ...peninjauan,
      })
      .then((r) => r.data);

  if (galatMuat) return <Alert variant="error">{galatMuat}</Alert>;
  if (!katalog) {
    return <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />;
  }

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <fieldset disabled={selesai} className={cn(kartu, 'min-w-0 space-y-3 lg:flex-1')}>
          <h2 className="font-heading font-bold text-[#101828]">Anggota & barang</h2>
          <Isian label="Kode anggota" htmlFor="kode-anggota">
            <input
              id="kode-anggota"
              value={isi.kode_anggota}
              onChange={ubah('kode_anggota')}
              placeholder="AG-0001"
              autoComplete="off"
              maxLength={20}
              className={masukan}
            />
            {kodeCari.length >= 4 && !ang && (
              <p className="text-xs text-[#667085]">Mencari anggota…</p>
            )}
            {ang?.galat && <p className="text-xs text-destructive">{ang.galat}</p>}
            {ang && !ang.galat && !ang.d && (
              <p className="text-xs text-destructive">
                Anggota dengan kode {kodeCari} tidak ditemukan.
              </p>
            )}
            {ang?.d && (
              <p
                className={cn(
                  'rounded-xl px-3 py-2 text-sm',
                  anggotaSah ? 'bg-[#e7f6ec] text-[#067647]' : 'bg-[#fdecec] text-[#b42318]',
                )}
              >
                <strong>{ang.d.nama_sesuai_ktp}</strong> · {ang.d.kode_anggota} ·{' '}
                {anggotaSah ? 'Aktif' : `Akun ${ang.d.status_akun}, belum bisa gadai`}
              </p>
            )}
          </Isian>
          <div className="grid gap-3 sm:grid-cols-2">
            <Isian label="Jenis barang" htmlFor="jenis">
              <select
                id="jenis"
                value={isi.jenis}
                onChange={ubah('jenis', ['merek', 'model', 'tahun'])}
                className={masukan}
              >
                <option value="">Pilih jenis</option>
                {katalog.jenis_barang.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama}
                  </option>
                ))}
              </select>
            </Isian>
            <Isian label="Merek" htmlFor="merek">
              <select
                id="merek"
                value={isi.merek}
                onChange={ubah('merek', ['model', 'tahun'])}
                disabled={!jenis}
                className={masukan}
              >
                <option value="">Pilih merek</option>
                {jenis?.merek.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama}
                  </option>
                ))}
              </select>
            </Isian>
            {punyaModel && (
              <Isian label="Model" htmlFor="model">
                <select
                  id="model"
                  value={isi.model}
                  onChange={ubah('model', ['tahun'])}
                  className={masukan}
                >
                  <option value="">Pilih model</option>
                  {daftarModel.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </select>
              </Isian>
            )}
            {jenis?.pakai_tahun && (
              <Isian label="Tahun barang" htmlFor="tahun">
                <select
                  id="tahun"
                  value={isi.tahun}
                  onChange={ubah('tahun')}
                  disabled={punyaModel && !model}
                  className={masukan}
                >
                  <option value="">Pilih tahun</option>
                  {daftarTahun.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Isian>
            )}
            <Isian label={gram ? 'Berat (gram)' : 'Jumlah (unit)'} htmlFor="jumlah">
              <input
                id="jumlah"
                inputMode="decimal"
                value={isi.jumlah}
                onChange={ubah('jumlah')}
                className={masukan}
              />
            </Isian>
          </div>
          <Isian label="Deskripsi & kelengkapan (10–500 karakter)" htmlFor="deskripsi">
            <textarea
              id="deskripsi"
              rows={3}
              maxLength={500}
              value={isi.deskripsi}
              onChange={ubah('deskripsi')}
              placeholder="Contoh: Laptop mulus, charger dan dus lengkap."
              className={masukan}
            />
          </Isian>

          {kunci && !est && (
            <Loader2
              className="size-4 animate-spin text-[#667085]"
              aria-label="Menghitung estimasi"
            />
          )}
          {est?.galat && <Alert variant="error">{est.galat}</Alert>}
          {est?.d && (
            <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f5f7f6] p-3 text-sm">
              <dt className="text-[#667085]">Taksiran</dt>
              <dd className="text-right font-semibold text-[#101828]">
                {formatRupiah(est.d.taksiran)}
              </dd>
              <dt className="text-[#667085]">Rentang pinjaman</dt>
              <dd className="text-right font-semibold text-[#101828]">
                {formatRupiah(est.d.pinjaman_min)} – {formatRupiah(est.d.pinjaman_maks)}
              </dd>
            </dl>
          )}
        </fieldset>

        <section className={cn(kartu, 'space-y-3 lg:w-105 lg:shrink-0')}>
          {lengkap ? (
            <PanelPeninjauan
              key={`${kunci}|${ulang}`}
              pengajuan={{
                pinjaman_diminta: est.d.pinjaman_maks,
                pinjaman_min: est.d.pinjaman_min,
                pinjaman_maks: est.d.pinjaman_maks,
              }}
              simpan={simpan}
              bisaTolak={false}
              onSelesai={(d) => d.transaksi && setSelesai(true)}
            />
          ) : (
            <p className="text-sm text-[#667085]">
              Isi kode anggota (nama harus tampil dan berstatus Aktif), barang, dan deskripsi dulu.
              Setelah estimasi muncul, lanjutkan peninjauan di sini.
            </p>
          )}
          {selesai && (
            <button
              type="button"
              onClick={() => {
                setIsi(KOSONG);
                setSelesai(false);
                setUlang((n) => n + 1);
              }}
              className={cn(pill, warna.soft, 'w-full')}
            >
              Buat gadai baru
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
