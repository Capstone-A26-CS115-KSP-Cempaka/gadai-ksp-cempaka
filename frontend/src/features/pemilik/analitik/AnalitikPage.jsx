import { useEffect, useState } from 'react';
import { AlertTriangle, Banknote, BarChart3, FileCheck2, TrendingUp } from 'lucide-react';
import { ambilRingkasanDasbor } from '@/api/ringkasan';
import { Card } from '@/components/ui/card';
import { formatRupiah } from '@/lib/format';

export function AnalitikPage() {
  const [ringkasan, setRingkasan] = useState(null);
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    let aktif = true;
    ambilRingkasanDasbor()
      .then((res) => {
        if (aktif) setRingkasan(res);
      })
      .catch(() => {})
      .finally(() => {
        if (aktif) setMemuat(false);
      });

    return () => {
      aktif = false;
    };
  }, []);

  const kartuRingkasan = [
    {
      judul: 'Jumlah Gadai Aktif',
      nilai: memuat ? '...' : `${ringkasan?.jumlah_gadai_aktif ?? 0} Transaksi`,
      ikon: FileCheck2,
      warna: 'bg-emerald-100 text-emerald-700',
    },
    {
      judul: 'Total Pinjaman Beredar',
      nilai: memuat ? '...' : formatRupiah(ringkasan?.total_pinjaman_beredar ?? 0),
      ikon: Banknote,
      warna: 'bg-sky-100 text-sky-700',
    },
    {
      judul: 'Bunga Diterima Bulan Ini',
      nilai: memuat ? '...' : formatRupiah(ringkasan?.bunga_diterima_bulan_ini ?? 0),
      ikon: TrendingUp,
      warna: 'bg-amber-100 text-amber-700',
    },
    {
      judul: 'Jumlah Menunggak',
      nilai: memuat ? '...' : `${ringkasan?.jumlah_menunggak ?? 0} Transaksi`,
      ikon: AlertTriangle,
      warna: 'bg-rose-100 text-rose-700',
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analitik Koperasi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pemantauan analitik bisnis dan kinerja gadai khusus portal Pemilik.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <BarChart3 className="h-3.5 w-3.5" />
          Khusus Pemilik
        </span>
      </div>

      {/* Area Integrasi Grafik Analitik React (/api/v1/analitik/*) dari Dennis & Patrich */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <BarChart3 className="h-8 w-8 text-primary" />
          <h2 className="font-semibold">Wadah Komponen Grafik Analitik (Tim Data Science)</h2>
          <p className="max-w-md text-xs text-muted-foreground">
            Halaman ini sudah terhubung di rute <code>/pemilik/analitik</code> dan terlindungi
            khusus peran Pemilik. Komponen grafik dari <code>/api/v1/analitik/*</code> akan
            tampil di area ini.
          </p>
        </div>
      </Card>

      {/* Metrik Ringkasan Koperasi */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kartuRingkasan.map((item) => {
          const Ikon = item.ikon;
          return (
            <Card key={item.judul} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{item.judul}</p>
                  <p className="mt-1.5 text-xl font-bold tracking-tight">{item.nilai}</p>
                </div>
                <div className={`rounded-lg p-2 ${item.warna}`}>
                  <Ikon className="h-4 w-4" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}