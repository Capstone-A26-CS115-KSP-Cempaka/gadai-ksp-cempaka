import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { PilihanBulat } from '../PilihanBulat';
import { kartu } from '../verifikasi/gaya';

/**
 * Rekap bulanan & ekspor CSV (FR-24) untuk pengurus dan pemilik.
 * Pendapatan bunga dihitung sama dengan kartu dasbor (FR-22).
 */

const namaBulan = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** 12 bulan terakhir (WIB), terbaru dulu: [['2026-12', 'Desember 2026'], …]. */
function daftarBulan() {
  const kini = new Date(Date.now() + 7 * 3600_000);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(kini.getUTCFullYear(), kini.getUTCMonth() - i, 1));
    return [d.toISOString().slice(0, 7), namaBulan.format(d)];
  });
}

export function RekapPage() {
  useJudul('Rekap & Ekspor', 'Rekap bulanan dan unduhan CSV');
  const [pilihan] = useState(daftarBulan);
  const [bulan, setBulan] = useState(pilihan[0][0]);
  // Hasil diikat ke bulannya: saat bulan diganti, data lama tidak tampil selama memuat.
  const [hasil, setHasil] = useState(null); // { bulan, data }
  const data = hasil?.bulan === bulan ? hasil.data : null;
  const [galat, setGalat] = useState('');
  const [unduh, setUnduh] = useState(false);

  useEffect(() => {
    let usang = false;
    api.get('/ringkasan/rekap', { params: { bulan } }).then(
      (r) => {
        if (usang) return;
        setHasil({ bulan, data: r.data.data });
        setGalat('');
      },
      (e) => !usang && setGalat(e.message),
    );
    return () => {
      usang = true;
    };
  }, [bulan]);

  async function ekspor() {
    setUnduh(true);
    setGalat('');
    try {
      const r = await api.get('/ringkasan/rekap/ekspor', {
        params: { bulan },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rekap-${bulan}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setGalat(e.message);
    } finally {
      setUnduh(false);
    }
  }

  const kartuAngka = data && [
    [
      'Pendapatan bunga',
      formatRupiah(data.pendapatan_bunga),
      `${data.jumlah_pembayaran_bunga} pembayaran`,
    ],
    [
      'Bunga dibayar saat tebus',
      formatRupiah(data.bunga_saat_tebus),
      `${data.penebusan.jumlah} penebusan`,
    ],
    [
      'Pinjaman baru',
      formatRupiah(data.pinjaman_baru.nominal),
      `${data.pinjaman_baru.jumlah} transaksi`,
    ],
    ['Penebusan (pokok)', formatRupiah(data.penebusan.pokok), `${data.penebusan.jumlah} transaksi`],
    ['Lelang (pokok)', formatRupiah(data.lelang.pokok), `${data.lelang.jumlah} transaksi`],
    [
      'Pokok beredar akhir bulan',
      formatRupiah(data.pokok_beredar_akhir_bulan.nominal),
      `${data.pokok_beredar_akhir_bulan.jumlah} gadai`,
    ],
  ];

  return (
    <div className="space-y-4">
      <section className={`${kartu} flex flex-wrap items-end gap-3`}>
        <div className="min-w-48 flex-1 space-y-1 text-xs font-semibold text-muted-foreground sm:max-w-64">
          <p>Bulan</p>
          <PilihanBulat
            label="Bulan"
            penuh
            saringan={false}
            value={bulan}
            onChange={setBulan}
            pilihan={pilihan.map(([nilai, label]) => ({ nilai, label }))}
          />
        </div>
        <Button onClick={ekspor} loading={unduh} disabled={!data} className="rounded-full">
          <Download className="size-4" aria-hidden /> Unduh CSV
        </Button>
      </section>

      {galat && <Alert variant="error">{galat}</Alert>}
      {!data && !galat && <p className="text-sm text-muted-foreground">Memuat rekap…</p>}
      {data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kartuAngka.map(([label, nilai, sub]) => (
              <div key={label} className="min-w-0 rounded-3xl bg-white p-4">
                <p className="text-xs font-medium text-[#667085]">{label}</p>
                <p className="font-heading text-xl font-bold wrap-break-word text-[#101828]">
                  {nilai}
                </p>
                <p className="text-xs text-muted-foreground">{sub}</p>
              </div>
            ))}
          </div>
          <section className={`${kartu} space-y-3`} aria-labelledby="judul-baru">
            <h2 id="judul-baru" className="font-heading font-bold text-[#101828]">
              Transaksi gadai baru {data.label}
            </h2>
            {data.transaksi_baru.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada transaksi baru bulan ini.</p>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-border">
                {data.transaksi_baru.map((t) => (
                  <li
                    key={t.kode}
                    className="grid gap-x-3 gap-y-0.5 border-b border-border px-4 py-3 text-sm last:border-0 sm:grid-cols-[120px_120px_1fr_130px] sm:items-center"
                  >
                    <span className="font-semibold text-[#0b5d2a]">{t.kode}</span>
                    <span className="text-muted-foreground">{formatTanggal(t.tanggal_gadai)}</span>
                    <span className="min-w-0 wrap-break-word">
                      {t.nama_barang}
                      <span className="block text-xs text-muted-foreground">{t.kode_anggota}</span>
                    </span>
                    <span className="font-medium">{formatRupiah(t.pinjaman)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
