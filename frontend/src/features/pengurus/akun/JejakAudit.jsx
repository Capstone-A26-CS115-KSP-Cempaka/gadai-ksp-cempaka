import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatTanggalJam } from '@/lib/format';
import { PilihanBulat } from '../PilihanBulat';
import { kartu } from '../verifikasi/gaya';

/**
 * Jejak audit (FR-31) untuk pengurus & pemilik: siapa, kapan, aksi, objek, nilai lama → baru.
 * Filter pengguna, aksi, dan periode (WIB); 20 baris per halaman (GET /jejak-audit).
 */

const PERIODE = [
  ['', 'Semua waktu'],
  ['0', 'Hari ini'],
  ['6', '7 hari terakhir'],
  ['29', '30 hari terakhir'],
];

const LABEL_AKSI = {
  login: 'Masuk ke aplikasi',
  akses_berkas: 'Membuka berkas',
  review_terima: 'Menerima pengajuan',
  review_tolak: 'Menolak pengajuan',
  peninjauan_tolak: 'Menolak saat peninjauan',
  tambah: 'Menambah / membuat transaksi',
  ubah: 'Mengubah',
  ubah_status: 'Mengubah status anggota',
  simpan: 'Menyimpan pembayaran / tebus',
  batal: 'Membatalkan pembayaran / tebus',
  koreksi: 'Koreksi data transaksi',
  terima: 'Menerima bukti transfer',
  tolak: 'Menolak bukti transfer',
  masuk_lelang: 'Memasukkan barang ke lelang',
  lelang: 'Menandai barang lelang terjual',
  pinjaman_di_atas_maks: 'Pinjaman di atas maksimal',
  hapus: 'Menghapus',
};

/** Tanggal WIB (YYYY-MM-DD) n hari sebelum hari ini. */
const tanggalWib = (mundurHari) =>
  new Date(Date.now() + 7 * 3600_000 - mundurHari * 86_400_000).toISOString().slice(0, 10);

const teksNilai = (v) =>
  v === null || v === undefined ? '-' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/** Daftar "kolom: lama → baru" dari dua objek JSON jejak audit. */
function Perubahan({ lama, baru }) {
  const objek = (v) => (v && typeof v === 'object' ? v : v == null ? {} : { nilai: v });
  const a = objek(lama);
  const b = objek(baru);
  const kunci = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  if (!kunci.length) return <p className="text-xs text-muted-foreground">Tanpa rincian nilai.</p>;
  return (
    <dl className="space-y-1 text-xs">
      {kunci.map((k) => (
        <div key={k} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{k.replaceAll('_', ' ')}:</dt>
          <dd className="min-w-0 wrap-break-word text-[#101828]">
            {k in a && <span className="text-[#b42318] line-through">{teksNilai(a[k])}</span>}
            {k in a && k in b && ' → '}
            {k in b && <span className="font-medium text-[#0b5d2a]">{teksNilai(b[k])}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function JejakAudit() {
  const [filter, setFilter] = useState({ pelaku_id: '', aksi: '', periode: '' });
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [opsi, setOpsi] = useState({ pengguna: [], aksi: [] });

  useEffect(() => {
    let batal = false;
    const params = { halaman };
    if (filter.pelaku_id) params.pelaku_id = filter.pelaku_id;
    if (filter.aksi) params.aksi = filter.aksi;
    if (filter.periode) params.dari = tanggalWib(Number(filter.periode));
    api.get('/jejak-audit', { params }).then(
      (r) => {
        if (batal) return;
        setGalat(null);
        setData(r.data.data);
        setOpsi({ pengguna: r.data.data.pengguna ?? [], aksi: r.data.data.aksi_tersedia ?? [] });
      },
      (err) => !batal && setGalat(err.message),
    );
    return () => {
      batal = true;
    };
  }, [filter, halaman]);

  const ubah = (k) => (v) => {
    setFilter((f) => ({ ...f, [k]: v }));
    setHalaman(1);
  };
  const jumlahHalaman = data ? Math.max(1, Math.ceil(data.total / data.per_halaman)) : 1;

  return (
    <section className={`${kartu} space-y-3`} aria-labelledby="judul-audit">
      <div>
        <h2 id="judul-audit" className="font-heading font-bold text-[#101828]">
          Jejak audit
        </h2>
        <p className="text-xs font-medium text-muted-foreground">
          Semua aksi penting pengurus dan pemilik, termasuk login dan akses berkas
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1 text-xs font-semibold text-muted-foreground">
          <p>Pengguna</p>
          <PilihanBulat
            label="Pengguna"
            penuh
            value={filter.pelaku_id}
            onChange={ubah('pelaku_id')}
            pilihan={[
              { nilai: '', label: 'Semua pengguna' },
              ...opsi.pengguna.map((p) => ({
                nilai: String(p.id),
                label: `${p.username} (${p.peran})`,
              })),
            ]}
          />
        </div>
        <div className="space-y-1 text-xs font-semibold text-muted-foreground">
          <p>Aksi</p>
          <PilihanBulat
            label="Aksi"
            penuh
            value={filter.aksi}
            onChange={ubah('aksi')}
            pilihan={[
              { nilai: '', label: 'Semua aksi' },
              ...opsi.aksi.map((k) => ({
                nilai: k,
                label: LABEL_AKSI[k] ?? k.replaceAll('_', ' '),
              })),
            ]}
          />
        </div>
        <div className="space-y-1 text-xs font-semibold text-muted-foreground">
          <p>Periode</p>
          <PilihanBulat
            label="Periode"
            penuh
            value={filter.periode}
            onChange={ubah('periode')}
            pilihan={PERIODE.map(([nilai, label]) => ({ nilai, label }))}
          />
        </div>
      </div>

      {galat && <Alert variant="error">{galat}</Alert>}
      {!data && !galat && <p className="text-sm text-muted-foreground">Memuat aktivitas…</p>}
      {data?.aktivitas.length === 0 && (
        <p className="text-sm text-muted-foreground">Belum ada aktivitas tercatat.</p>
      )}
      {data?.aktivitas.length > 0 && (
        <ul className="overflow-hidden rounded-2xl border border-border">
          {data.aktivitas.map((a) => (
            <li key={a.id} className="border-b border-border last:border-0">
              <details className="group px-4 py-3 text-sm">
                <summary className="grid min-h-11 cursor-pointer list-none gap-x-3 gap-y-0.5 sm:grid-cols-[150px_110px_1fr_140px] sm:items-center">
                  <span className="text-muted-foreground">{formatTanggalJam(a.waktu)}</span>
                  <span className="font-medium wrap-break-word text-[#101828]">
                    {a.pelaku?.username ?? 'Sistem'}
                  </span>
                  <span className="font-medium text-[#101828]">{a.aksi}</span>
                  <span className="font-semibold wrap-break-word text-[#0b5d2a]">
                    {a.objek ?? '-'}
                  </span>
                </summary>
                <div className="mt-2 rounded-xl bg-muted p-3">
                  <Perubahan lama={a.nilai_lama} baru={a.nilai_baru} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.per_halaman && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <button
            type="button"
            disabled={halaman <= 1}
            onClick={() => setHalaman((h) => h - 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:opacity-50"
          >
            Sebelumnya
          </button>
          <span className="text-muted-foreground">
            Halaman {halaman} dari {jumlahHalaman}
          </span>
          <button
            type="button"
            disabled={halaman >= jumlahHalaman}
            onClick={() => setHalaman((h) => h + 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:opacity-50"
          >
            Berikutnya
          </button>
        </div>
      )}
    </section>
  );
}
