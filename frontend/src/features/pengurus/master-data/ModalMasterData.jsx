import { useEffect, useState } from 'react';
import { History, Loader2, Trash2, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';
import { hapus, riwayatHarga, simpan } from './api';

export const STATUS = {
  diterima: ['Diterima', 'bg-[#e7f6ec] text-[#059638]'],
  perlu_dicek: ['Perlu dicek', 'bg-[#fef4e2] text-[#d97706]'],
  tidak_diterima: ['Tidak diterima', 'bg-[#f5f7f6] text-[#667085]'],
};

const kolom =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3 text-base text-[#101828] outline-none focus:border-[#059638] disabled:bg-[#f5f7f6] sm:text-sm';

/** Kerangka modal: lembar bawah di ponsel, kartu di tengah pada layar lebar. */
function Lembar({ judul, sub, onTutup, children }) {
  useEffect(() => {
    const tutup = (e) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', tutup);
    return () => window.removeEventListener('keydown', tutup);
  }, [onTutup]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-md"
        className="max-h-dvh w-full max-w-110 space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-6 shadow-[0_24px_48px_-8px_rgba(15,26,20,0.18)] sm:rounded-3xl"
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2
              id="judul-md"
              className="font-heading text-xl font-bold tracking-tight text-[#101828]"
            >
              {judul}
            </h2>
            {sub && <p className="truncate text-xs font-medium text-[#667085]">{sub}</p>}
          </div>
          <button
            onClick={onTutup}
            aria-label="Tutup"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#f5f7f6]"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Isian({ label, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-semibold text-[#101828]">{label}</span>
      {children}
    </label>
  );
}

/**
 * Tambah/ubah merek, model, atau baris tahun & harga dalam satu formulir.
 * Alasan muncul dan wajib hanya bila harga lama diubah (FR-04a).
 * @param {{ entitas: 'merek'|'model'|'nilai-acuan', data?: object, induk: object, onTutup, onSelesai }} p
 *   `data` kosong = tambah baru; `induk` = { jenis_barang_id } | { merek_id } | { model_id }
 */
export function ModalForm({ entitas, data, induk, sub, onTutup, onSelesai }) {
  const baru = !data;
  const [isi, setIsi] = useState({
    nama: data?.nama ?? '',
    tahun: data?.tahun ?? new Date().getFullYear(),
    nilai_acuan: data?.nilai_acuan ?? '',
    status_terima: data?.status_terima ?? 'diterima',
    sumber_harga: data?.sumber_harga ?? '',
    alasan: '',
    aktif: data?.aktif ?? true,
  });
  const [proses, setProses] = useState(null); // 'simpan' | 'hapus'
  const [yakinHapus, setYakinHapus] = useState(false); // hapus tidak bisa dibatalkan: dua langkah
  const [galat, setGalat] = useState('');
  const ubah = (k) => (e) =>
    setIsi((s) => ({
      ...s,
      [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }));

  const punyaHarga = entitas !== 'model';
  const hargaBerubah = !baru && punyaHarga && Number(isi.nilai_acuan) !== data.nilai_acuan;
  const judul = { merek: 'merek', model: 'model', 'nilai-acuan': 'tahun & harga' }[entitas];

  function body() {
    const b = {};
    if (entitas !== 'nilai-acuan') b.nama = isi.nama.trim();
    if (punyaHarga) b.nilai_acuan = Number(isi.nilai_acuan);
    if (entitas === 'nilai-acuan') {
      if (baru) b.tahun = Number(isi.tahun);
      b.status_terima = isi.status_terima;
      b.sumber_harga = isi.sumber_harga.trim() || null;
    }
    if (baru) return { ...b, ...induk };
    b.aktif = isi.aktif;
    if (hargaBerubah) b.alasan = isi.alasan.trim();
    return b;
  }

  async function jalankan(aksi) {
    setProses(aksi);
    setGalat('');
    try {
      if (aksi === 'hapus') await hapus(entitas, data.id);
      else await simpan(entitas, data?.id, body());
      onSelesai(
        aksi === 'hapus'
          ? `Data ${judul} dihapus.`
          : `Data ${judul} ${baru ? 'ditambahkan' : 'disimpan'}.`,
      );
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
      setProses(null);
    }
  }

  const valid =
    (entitas === 'nilai-acuan' || isi.nama.trim()) &&
    (!punyaHarga || Number(isi.nilai_acuan) > 0) &&
    (!hargaBerubah || isi.alasan.trim().length >= 5);

  return (
    <Lembar judul={`${baru ? 'Tambah' : 'Ubah'} ${judul}`} sub={sub} onTutup={onTutup}>
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          jalankan('simpan');
        }}
      >
        {entitas !== 'nilai-acuan' && (
          <Isian label="Nama">
            <input
              className={kolom}
              value={isi.nama}
              onChange={ubah('nama')}
              maxLength={entitas === 'merek' ? 50 : 60}
              required
            />
          </Isian>
        )}
        {entitas === 'nilai-acuan' && (
          <Isian label="Tahun">
            <input
              type="number"
              className={kolom}
              value={isi.tahun}
              onChange={ubah('tahun')}
              min={1990}
              max={2100}
              disabled={!baru}
              required
            />
          </Isian>
        )}
        {punyaHarga && (
          <Isian label={entitas === 'merek' ? 'Nilai merek (cadangan), Rp' : 'Harga acuan, Rp'}>
            <input
              type="number"
              inputMode="numeric"
              className={kolom}
              value={isi.nilai_acuan}
              onChange={ubah('nilai_acuan')}
              min={1}
              required
            />
            {Number(isi.nilai_acuan) > 0 && (
              <span className="block text-xs text-[#667085]">{formatRupiah(isi.nilai_acuan)}</span>
            )}
          </Isian>
        )}
        {entitas === 'nilai-acuan' && (
          <>
            <Isian label="Status penerimaan">
              <select className={kolom} value={isi.status_terima} onChange={ubah('status_terima')}>
                {Object.entries(STATUS).map(([k, [l]]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Isian>
            <Isian label="Sumber harga (opsional)">
              <input
                className={kolom}
                value={isi.sumber_harga}
                onChange={ubah('sumber_harga')}
                maxLength={150}
                placeholder="Contoh: harga pasar bekas Nov 2026"
              />
            </Isian>
          </>
        )}
        {hargaBerubah && (
          <Isian label="Alasan perubahan harga (wajib)">
            <textarea
              rows={2}
              className={cn(kolom, 'py-2.5')}
              value={isi.alasan}
              onChange={ubah('alasan')}
              maxLength={200}
              placeholder="Contoh: harga pasar turun setelah model baru rilis"
            />
            <span className="block text-xs text-[#667085]">
              {formatRupiah(data.nilai_acuan)} → {formatRupiah(isi.nilai_acuan)} · tercatat di
              riwayat
            </span>
          </Isian>
        )}
        {!baru && (
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#101828]">
            <input
              type="checkbox"
              checked={isi.aktif}
              onChange={ubah('aktif')}
              className="size-5 accent-[#0e2a1a]"
            />
            Aktif (tampil untuk pengajuan baru)
          </label>
        )}

        {galat && <Alert variant="error">{galat}</Alert>}

        <div className="flex gap-2.5">
          {!baru && (
            <button
              type="button"
              onClick={() => (yakinHapus ? jalankan('hapus') : setYakinHapus(true))}
              disabled={!!proses}
              aria-label={yakinHapus ? 'Yakin hapus' : 'Hapus'}
              className={cn(
                pill,
                'px-4',
                yakinHapus ? warna.danger : 'bg-[#fdecec] text-[#dc2626]',
              )}
            >
              {proses === 'hapus' ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-4" aria-hidden />
              )}
              {yakinHapus && 'Yakin?'}
            </button>
          )}
          <button type="button" onClick={onTutup} className={cn(pill, warna.soft, 'flex-1 px-3')}>
            Batal
          </button>
          <button
            type="submit"
            disabled={!valid || !!proses}
            className={cn(pill, warna.lime, 'flex-1 px-3')}
          >
            {proses === 'simpan' && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan
          </button>
        </div>
      </form>
    </Lembar>
  );
}

/**
 * Riwayat perubahan harga (FR-04b). `sumber` = [{ entitas, id, label }]:
 * satu merek, atau semua baris tahun milik satu model.
 */
export function ModalRiwayat({ judul, sumber, onTutup }) {
  const [baris, setBaris] = useState(null);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    Promise.all(
      sumber.map((s) =>
        riwayatHarga(s.entitas, s.id).then((r) => r.map((x) => ({ ...x, label: s.label }))),
      ),
    ).then(
      (semua) => setBaris(semua.flat().sort((a, b) => b.diubah_pada.localeCompare(a.diubah_pada))),
      (e) => setGalat(e.message),
    );
  }, [sumber]);

  return (
    <Lembar judul="Riwayat harga" sub={judul} onTutup={onTutup}>
      {galat && <Alert variant="error">{galat}</Alert>}
      {!baris && !galat && (
        <p className="flex items-center gap-2 text-sm text-[#667085]">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat riwayat…
        </p>
      )}
      {baris?.length === 0 && (
        <p className="flex items-center gap-2 rounded-2xl bg-[#f5f7f6] p-4 text-sm text-[#667085]">
          <History className="size-4" aria-hidden /> Harga belum pernah diubah.
        </p>
      )}
      {baris?.length > 0 && (
        <ul className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec]">
          {baris.map((r) => (
            <li key={`${r.label}-${r.id}`} className="space-y-0.5 px-4 py-3 text-sm">
              <p className="font-semibold text-[#101828]">
                {r.label && <span className="text-[#667085]">{r.label} · </span>}
                {formatRupiah(r.nilai_lama)} → {formatRupiah(r.nilai_baru)}
              </p>
              <p className="text-[#101828]">{r.alasan}</p>
              <p className="text-xs text-[#667085]">
                {formatTanggalJam(r.diubah_pada)} · {r.diubah_oleh}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Lembar>
  );
}
