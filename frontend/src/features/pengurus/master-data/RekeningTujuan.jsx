import { useCallback, useEffect, useState } from 'react';
import { Landmark, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { daftarRekening, hapusRekening, simpanRekening } from './api';
import { Isian, Lembar, kolom } from './ModalMasterData';

/** Tambah / ubah / hapus satu rekening. `data` kosong = tambah baru. */
function ModalRekening({ data, onTutup, onSelesai }) {
  const baru = !data;
  const [isi, setIsi] = useState(() => ({
    nama_bank: data?.nama_bank ?? '',
    nomor_rekening: data?.nomor_rekening ?? '',
    atas_nama: data?.atas_nama ?? '',
    aktif: data?.aktif ?? true,
  }));
  const [proses, setProses] = useState(null); // 'simpan' | 'hapus'
  const [yakinHapus, setYakinHapus] = useState(false); // hapus tidak bisa dibatalkan: dua langkah
  const [galat, setGalat] = useState('');
  const ubah = (k) => (e) =>
    setIsi((s) => ({
      ...s,
      [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }));

  async function jalankan(aksi) {
    setProses(aksi);
    setGalat('');
    try {
      if (aksi === 'hapus') await hapusRekening(data.id);
      else
        await simpanRekening(data?.id, {
          nama_bank: isi.nama_bank.trim(),
          nomor_rekening: isi.nomor_rekening.trim(),
          atas_nama: isi.atas_nama.trim(),
          aktif: isi.aktif,
        });
      onSelesai(
        aksi === 'hapus' ? 'Rekening dihapus.' : `Rekening ${baru ? 'ditambahkan' : 'disimpan'}.`,
      );
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
      setYakinHapus(false);
      setProses(null);
    }
  }

  const valid =
    isi.nama_bank.trim().length >= 2 &&
    /^\d{5,20}$/.test(isi.nomor_rekening.trim()) &&
    isi.atas_nama.trim().length >= 2;

  return (
    <Lembar
      judul={`${baru ? 'Tambah' : 'Ubah'} rekening`}
      sub="Rekening tujuan transfer"
      onTutup={onTutup}
    >
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          jalankan('simpan');
        }}
      >
        <Isian label="Nama bank">
          <input
            className={kolom}
            value={isi.nama_bank}
            onChange={ubah('nama_bank')}
            maxLength={50}
            placeholder="Contoh: BRI"
            required
          />
        </Isian>
        <Isian label="Nomor rekening">
          <input
            inputMode="numeric"
            className={kolom}
            value={isi.nomor_rekening}
            onChange={ubah('nomor_rekening')}
            maxLength={20}
            placeholder="Hanya angka, 5–20 digit"
            required
          />
        </Isian>
        <Isian label="Atas nama">
          <input
            className={kolom}
            value={isi.atas_nama}
            onChange={ubah('atas_nama')}
            maxLength={100}
            placeholder="Contoh: KSP Cempaka"
            required
          />
        </Isian>
        <label className="flex min-h-11 items-center gap-3 text-sm text-[#101828]">
          <input
            type="checkbox"
            checked={isi.aktif}
            onChange={ubah('aktif')}
            className="size-5 accent-[#0e2a1a]"
          />
          Aktif (tampil di formulir bukti transfer anggota)
        </label>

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

/** FR-50 · Tab "Rekening tujuan" di Master Data. Rekening nonaktif tidak tampil untuk anggota. */
export function RekeningTujuan() {
  const [rekening, setRekening] = useState(null);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');
  const [modal, setModal] = useState(null); // { data } ; data null = tambah

  const muat = useCallback(() => {
    daftarRekening().then(
      (d) => {
        setGalat('');
        setRekening(d);
      },
      (e) => setGalat(e.message),
    );
  }, []);
  useEffect(muat, [muat]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-[#667085]">
          Rekening aktif tampil di formulir bukti transfer anggota. Rekening yang sudah dipakai
          bukti tidak bisa dihapus, nonaktifkan saja.
        </p>
        <button
          onClick={() => {
            setPesan('');
            setModal({ data: null });
          }}
          className={cn(pill, warna.lime, 'px-4')}
        >
          <Plus className="size-4" aria-hidden /> Tambah rekening
        </button>
      </div>

      {pesan && <Alert variant="success">{pesan}</Alert>}
      {galat && <Alert variant="error">{galat}</Alert>}
      {!rekening && !galat && (
        <Loader2 className="size-5 animate-spin text-[#667085]" aria-label="Memuat" />
      )}
      {rekening?.length === 0 && (
        <p className={cn(kartu, 'text-sm text-[#667085]')}>Belum ada rekening tujuan.</p>
      )}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rekening?.map((r) => (
          <li key={r.id} className={cn(kartu, 'flex items-start gap-3', !r.aktif && 'opacity-70')}>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#f5f7f6]">
              <Landmark className="size-5 text-[#0e2a1a]" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-semibold wrap-break-word text-[#101828]">{r.nama_bank}</p>
              <p className="font-mono text-base tracking-wide break-all text-[#101828]">
                {r.nomor_rekening}
              </p>
              <p className="truncate text-xs text-[#667085]">a.n. {r.atas_nama}</p>
              <span
                className={cn(
                  'mt-1 inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
                  r.aktif ? 'bg-[#e7f6ec] text-[#059638]' : 'bg-[#f5f7f6] text-[#667085]',
                )}
              >
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                {r.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <button
              onClick={() => {
                setPesan('');
                setModal({ data: r });
              }}
              aria-label={`Ubah rekening ${r.nama_bank} ${r.nomor_rekening}`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#f5f7f6] hover:bg-[#eceeed]"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {modal && (
        <ModalRekening
          data={modal.data}
          onTutup={() => setModal(null)}
          onSelesai={(teks) => {
            setModal(null);
            setPesan(teks);
            muat();
          }}
        />
      )}
    </div>
  );
}
