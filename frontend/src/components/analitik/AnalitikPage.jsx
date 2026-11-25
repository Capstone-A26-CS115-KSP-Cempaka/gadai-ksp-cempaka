import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  FileCheck2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
      .catch(() => {
        // Tetap tampilkan nilai default 0 jika gagal memuat ringkasan
      })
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
      {/* Header Halaman */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analitik Koperasi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Visualisasi analitik kinerja gadai dan arus kas KSP Cempaka.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
          <BarChart3 className="h-3.5 w-3.5" />
          Modul Analitik React
        </span>
      </div>

      {/* Wadah Utama Komponen React Dasbor Analitik (Tim DS: Patrich & Dennis) */}
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Visualisasi Tren Pinjaman & Bunga (6 Bulan)</h2>
            <p className="text-xs text-muted-foreground">
              Area integrasi komponen analitik React tim Data Science.
            </p>
          </div>
        </div>

        <div className="h-72 w-full">
          {memuat ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Memuat visualisasi analitik...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={ringkasan?.grafik_bulanan ?? []}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="periode" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(val) =>
                    val >= 1_000_000 ? `${(val / 1_000_000).toFixed(1)} Jt` : `${val / 1000} rb`
                  }
                />
                <Tooltip formatter={(value) => formatRupiah(value)} />
                <Legend />
                <Bar
                  dataKey="pinjaman_cair"
                  name="Pinjaman Cair"
                  fill="#0284c7"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="bunga_diterima"
                  name="Bunga Diterima"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Kartu Ringkasan Data Aplikasi */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Ringkasan Data Aplikasi</h2>
          <p className="text-xs text-muted-foreground">
            Metrik operasional langsung dari basis data KSP Cempaka.
          </p>
        </div>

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
      </div>
    </section>
  );
}