import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  ExternalLink,
  FileCheck2,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { ambilRingkasanDasbor } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatRupiah } from '@/lib/format';

const DASHBOARD_URL = (import.meta.env.VITE_DASHBOARD_URL ?? '').trim();

export function AnalitikPage() {
  const [statusIframe, setStatusIframe] = useState(DASHBOARD_URL ? 'memuat' : 'kosong');
  const [ringkasan, setRingkasan] = useState(null);
  const [memuatRingkasan, setMemuatRingkasan] = useState(true);

  useEffect(() => {
    let aktif = true;
    ambilRingkasanDasbor()
      .then((res) => {
        if (aktif) setRingkasan(res);
      })
      .catch(() => {
        // Jika gagal memuat ringkasan cadangan, biarkan nilai default 0
      })
      .finally(() => {
        if (aktif) setMemuatRingkasan(false);
      });

    return () => {
      aktif = false;
    };
  }, []);

  // Timeout cadangan 12 detik jika iframe diblokir header X-Frame-Options / CSP
  useEffect(() => {
    if (statusIframe !== 'memuat') return undefined;
    const timer = setTimeout(() => {
      setStatusIframe('gagal');
    }, 12000);
    return () => clearTimeout(timer);
  }, [statusIframe]);

  const kartuCadangan = [
    {
      judul: 'Jumlah Gadai Aktif',
      nilai: memuatRingkasan ? '...' : `${ringkasan?.jumlah_gadai_aktif ?? 0} Transaksi`,
      ikon: FileCheck2,
      warna: 'bg-emerald-100 text-emerald-700',
    },
    {
      judul: 'Total Pinjaman Beredar',
      nilai: memuatRingkasan ? '...' : formatRupiah(ringkasan?.total_pinjaman_beredar ?? 0),
      ikon: Banknote,
      warna: 'bg-sky-100 text-sky-700',
    },
    {
      judul: 'Bunga Diterima Bulan Ini',
      nilai: memuatRingkasan ? '...' : formatRupiah(ringkasan?.bunga_diterima_bulan_ini ?? 0),
      ikon: TrendingUp,
      warna: 'bg-amber-100 text-amber-700',
    },
    {
      judul: 'Jumlah Menunggak',
      nilai: memuatRingkasan ? '...' : `${ringkasan?.jumlah_menunggak ?? 0} Transaksi`,
      ikon: AlertTriangle,
      warna: 'bg-rose-100 text-rose-700',
    },
  ];

  return (
    <section className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analitik Koperasi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Visualisasi analitik lanjutan dari tim Data Science beserta ringkasan kinerja koperasi.
          </p>
        </div>

        {DASHBOARD_URL && (
          <Button asChild variant="outline" size="sm" className="w-fit">
            <a href={DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" />
              Buka di tab baru
            </a>
          </Button>
        )}
      </div>

      {/* Kontainer Iframe Dasbor Streamlit Responsif (aman di layar 360px hingga desktop) */}
      <Card className="overflow-hidden">
        {statusIframe === 'kosong' && (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-600" />
            <div className="max-w-md space-y-1">
              <h2 className="font-semibold">URL Dasbor Analitik Belum Dikonfigurasi</h2>
              <p className="text-xs text-muted-foreground">
                Variabel <code className="rounded bg-muted px-1 py-0.5">VITE_DASHBOARD_URL</code> masih
                kosong. Sementara ini, silakan pantau kartu ringkasan data aplikasi di bawah.
              </p>
            </div>
          </div>
        )}

        {statusIframe === 'gagal' && (
          <div className="flex flex-col items-center justify-center gap-4 px-4 py-12 text-center">
            <Alert variant="destructive" className="max-w-lg text-left">
              Dasbor analitik gagal dimuat di dalam halaman ini (kemungkinan koneksi terputus atau
              penyematan iframe diblokir).
            </Alert>
            {DASHBOARD_URL && (
              <Button asChild>
                <a href={DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Buka di tab baru
                </a>
              </Button>
            )}
          </div>
        )}

        {(statusIframe === 'memuat' || statusIframe === 'siap') && (
          <div className="relative w-full min-h-[520px] sm:min-h-[680px]">
            {statusIframe === 'memuat' && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/90 text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span>Memuat dasbor...</span>
              </div>
            )}

            <iframe
              src={DASHBOARD_URL}
              title="Dasbor Analitik KSP Cempaka"
              className="block h-[72vh] min-h-[520px] w-full border-0 sm:min-h-[680px]"
              loading="lazy"
              allowFullScreen
              onLoad={() => setStatusIframe('siap')}
              onError={() => setStatusIframe('gagal')}
            />
          </div>
        )}
      </Card>

      {/* Kartu Ringkasan Data Aplikasi sebagai Cadangan */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Ringkasan Data Aplikasi (Cadangan)</h2>
          <p className="text-xs text-muted-foreground">
            Data langsung dari basis data transaksi KSP Cempaka.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kartuCadangan.map((item) => {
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