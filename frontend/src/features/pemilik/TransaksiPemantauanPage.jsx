import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, ShieldCheck } from 'lucide-react';
import { ambilTransaksiPemantauan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { formatRupiah, formatTanggal } from '@/lib/format';

const LABEL_STATUS = {
  gadai_aktif: { teks: 'Gadai Aktif', kelas: 'bg-emerald-100 text-emerald-800' },
  menunggak: { teks: 'Menunggak', kelas: 'bg-rose-100 text-rose-800' },
  ditebus: { teks: 'Sudah Ditebus', kelas: 'bg-slate-100 text-slate-700' },
  dilelang: { teks: 'Sudah Dilelang', kelas: 'bg-amber-100 text-amber-800' },
};

const TAB_FILTER = [
  { nilai: 'semua', label: 'Semua Status' },
  { nilai: 'gadai_aktif', label: 'Gadai Aktif' },
  { nilai: 'menunggak', label: 'Menunggak' },
  { nilai: 'ditebus', label: 'Sudah Ditebus' },
  { nilai: 'dilelang', label: 'Sudah Dilelang' },
];

export function TransaksiPemantauanPage() {
  const [filterStatus, setFilterStatus] = useState('semua');
  const [halaman, setHalaman] = useState(1);
  const [daftar, setDaftar] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, total_halaman: 1 });
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    let aktif = true;

    async function muatData() {
      setMemuat(true);
      setGalat('');
      try {
        const res = await ambilTransaksiPemantauan({
          status: filterStatus,
          page: halaman,
          limit: 20,
        });
        if (aktif) {
          setDaftar(res.items);
          setMeta(res.meta);
        }
      } catch (err) {
        if (aktif) {
          setGalat(err.message || 'Gagal memuat daftar transaksi & pemantauan.');
        }
      } finally {
        if (aktif) {
          setMemuat(false);
        }
      }
    }

    muatData();
    return () => {
      aktif = false;
    };
  }, [filterStatus, halaman]);

  const gantiFilter = (nilaiBaru) => {
    setFilterStatus(nilaiBaru);
    setHalaman(1);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Transaksi & Pemantauan Gadai</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Daftar transaksi dan status jatuh tempo dalam mode baca saja (tanpa akses ubah data
            maupun dokumen KTP).
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <Eye className="h-3.5 w-3.5" />
          Mode Baca Saja
        </span>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-sky-700" />
        <span>
          Privasi terlindungi: informasi sensitif seperti <strong>NIK</strong> dan{' '}
          <strong>foto KTP</strong> anggota disembunyikan sepenuhnya pada portal Pemilik.
        </span>
      </div>

      {/* Filter Status Pemantauan */}
      <div className="flex flex-wrap gap-2">
        {TAB_FILTER.map((tab) => (
          <button
            key={tab.nilai}
            type="button"
            onClick={() => gantiFilter(tab.nilai)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              filterStatus === tab.nilai
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:bg-muted'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {galat && <Alert variant="destructive">{galat}</Alert>}

      {/* Tabel Daftar Transaksi (Tanpa Kolom Aksi Ubah/Hapus & Tanpa NIK/KTP) */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Kode Gadai</th>
                <th className="px-4 py-3">Anggota</th>
                <th className="px-4 py-3">Barang Jaminan</th>
                <th className="px-4 py-3">Pinjaman</th>
                <th className="px-4 py-3">Bunga / Bulan</th>
                <th className="px-4 py-3">Jatuh Tempo</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {memuat ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Memuat data transaksi dan pemantauan...
                  </td>
                </tr>
              ) : daftar.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Belum ada data transaksi gadai untuk filter ini.
                  </td>
                </tr>
              ) : (
                daftar.map((trx) => {
                  const kunciStatus =
                    trx.penanda_pemantauan === 'menunggak' ? 'menunggak' : trx.status;
                  const badge = LABEL_STATUS[kunciStatus] ?? {
                    teks: trx.status,
                    kelas: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={trx.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">{trx.kode}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{trx.anggota?.nama_sesuai_ktp ?? '-'}</div>
                        <div className="text-xs text-muted-foreground">
                          {trx.anggota?.kode_anggota ?? '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{trx.nama_barang_snap}</div>
                        {(trx.grade_kondisi || trx.lokasi_barang) && (
                          <div className="text-xs text-muted-foreground">
                            {[
                              trx.grade_kondisi ? `Grade ${trx.grade_kondisi}` : null,
                              trx.lokasi_barang,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatRupiah(trx.pinjaman_disetujui)}
                      </td>
                      <td className="px-4 py-3">{formatRupiah(trx.bunga_per_bulan)}</td>
                      <td className="px-4 py-3">{formatTanggal(trx.jatuh_tempo)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.kelas}`}
                        >
                          {badge.teks}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Navigasi Halaman */}
        <div className="flex flex-col items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row">
          <span>
            Menampilkan {daftar.length} dari {meta.total} transaksi (Halaman {meta.page} dari{' '}
            {meta.total_halaman})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={memuat || halaman <= 1}
              onClick={() => setHalaman((h) => Math.max(1, h - 1))}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={memuat || halaman >= meta.total_halaman}
              onClick={() => setHalaman((h) => Math.min(meta.total_halaman, h + 1))}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Card>
    </section>
  );
}
