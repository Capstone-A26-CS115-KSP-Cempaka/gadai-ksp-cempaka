import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Eye,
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
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { formatRupiah } from '@/lib/format';

export function PemilikBeranda() {
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    let aktif = true;
    ambilRingkasanDasbor()
      .then((res) => {
        if (aktif) setData(res);
      })
      .catch((err) => {
        if (aktif) setGalat(err.message || 'Gagal memuat ringkasan dasbor.');
      })
      .finally(() => {
        if (aktif) setMemuat(false);
      });
    return () => {
      aktif = false;
    };
  }, []);

  const kartuMetrik = [
    {
      judul: 'Jumlah Gadai Aktif',
      nilai: memuat ? '...' : `${data?.jumlah_gadai_aktif ?? 0} Transaksi`,
      keterangan: 'Gadai berjalan & menunggak',
      ikon: FileCheck2,
      warnaIkon: 'bg-emerald-100 text-emerald-700',
    },
    {
      judul: 'Total Pinjaman Beredar',
      nilai: memuat ? '...' : formatRupiah(data?.total_pinjaman_beredar ?? 0),
      keterangan: 'Akumulasi pokok pinjaman aktif',
      ikon: Banknote,
      warnaIkon: 'bg-sky-100 text-sky-700',
    },
    {
      judul: 'Bunga Diterima Bulan Ini',
      nilai: memuat ? '...' : formatRupiah(data?.bunga_diterima_bulan_ini ?? 0),
      keterangan: 'Pendapatan bunga sah bulan berjalan',
      ikon: TrendingUp,
      warnaIkon: 'bg-amber-100 text-amber-700',
    },
    {
      judul: 'Jumlah Menunggak',
      nilai: memuat ? '...' : `${data?.jumlah_menunggak ?? 0} Transaksi`,
      keterangan: 'Melewati tanggal jatuh tempo',
      ikon: AlertTriangle,
      warnaIkon: 'bg-rose-100 text-rose-700',
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dasbor Ringkasan Pemilik</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pantauan kinerja gadai dan arus bunga KSP Cempaka secara waktu nyata.
          </p>
        </div>

        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <Eye className="h-3.5 w-3.5" />
          Mode Baca Saja (Hanya Lihat)
        </span>
      </div>

      {galat && <Alert variant="destructive">{galat}</Alert>}

      {/* 4 Kartu Angka Ringkasan */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kartuMetrik.map((item) => {
          const Ikon = item.ikon;
          return (
            <Card key={item.judul} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{item.judul}</p>
                  <p className="mt-2 text-2xl font-bold tracking-tight">{item.nilai}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.keterangan}</p>
                </div>
                <div className={`rounded-lg p-2.5 ${item.warnaIkon}`}>
                  <Ikon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Grafik Sederhana 6 Bulan Terakhir */}
      <Card className="p-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Tren Pinjaman Cair & Bunga Diterima (6 Bulan)</h2>
          <p className="text-xs text-muted-foreground">
            Perbandingan total pencairan pokok gadai dengan pendapatan bunga bulanan.
          </p>
        </div>

        <div className="h-72 w-full">
          {memuat ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Memuat grafik ringkasan...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.grafik_bulanan ?? []}
                margin={{ top: 10, right: 16, left: 8, bottom: 4 }}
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
    </section>
  );
}