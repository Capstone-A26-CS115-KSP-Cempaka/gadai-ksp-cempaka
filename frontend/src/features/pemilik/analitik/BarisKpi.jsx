import { memo, useMemo } from 'react';
import { Line, LineChart, Tooltip, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import {
  angka,
  bulanPendek,
  juta,
  namaBulan,
  nominal,
  persen,
  rentangBulan,
  rupiah,
  tanggalTanpaTahun,
} from './format';
import { opsiAnimasi } from './grafik/animasi.js';
import { TooltipGrafik } from './grafik/TooltipGrafik';
import { useAnimasiMasuk } from './grafik/useAnimasiMasuk';
import { useKurangiGerak } from './grafik/useKurangiGerak';
import { WARNA } from './grafik/gaya';
import { useKunciTampil } from './useAnalitik';

/**
 * Tren ringkas (maks. 6 bulan terakhir).
 * Disorot → tooltip bulan + angka persis (`format`).
 * @param {{ baris: Array<{ bulan: string, v: number }>, format: (v: number) => string,
 *   warna?: string, kunci?: string }} props
 *   kunci = data periode yang tampil (useKunciTampil): periode baru → animasi diputar lagi.
 *   memo + props stabil: render ulang di tengah animasi membuat Recharts mengulang animasinya.
 */
const Sparkline = memo(function Sparkline({ baris, format, warna = WARNA.baik, kunci }) {
  const kurangiGerak = useKurangiGerak();
  const data = baris.slice(-6).map((b) => ({ ...b, judulTooltip: namaBulan(b.bulan) }));
  const { selesai, tandaiSelesai } = useAnimasiMasuk(`${kunci}|${data.length}`);
  return (
    <LineChart width={64} height={28} data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
      <YAxis hide domain={['dataMin', 'dataMax']} />
      <Tooltip
        content={<TooltipGrafik seri={[{ kunci: 'v', judul: 'Nilai', format }]} />}
        cursor={false}
        isAnimationActive={false}
        wrapperStyle={{ zIndex: 10 }}
      />
      <Line
        dataKey="v"
        stroke={warna}
        strokeWidth={1.5}
        dot={false}
        {...opsiAnimasi(kurangiGerak, selesai)}
        onAnimationEnd={tandaiSelesai}
      />
    </LineChart>
  );
});

export function Kotak({
  judul,
  nilai,
  keterangan,
  spark,
  formatSpark,
  warnaSpark,
  kunciSpark,
  gagal,
  nada,
}) {
  const sorot = nada === 'sorot';
  return (
    <div className={cn('min-w-0 rounded-2xl p-4', sorot ? 'bg-secondary' : 'bg-white')}>
      <p className={cn('text-xs font-medium', sorot ? 'text-[#F2FFE0]' : 'text-muted-foreground')}>
        {judul}
      </p>
      <div className="mt-1 flex items-center gap-2">
        {gagal ? (
          <p className="font-heading text-2xl font-bold text-muted-foreground">–</p>
        ) : nilai == null ? (
          <div className="my-1 h-7 w-24 animate-pulse rounded-full bg-muted" />
        ) : (
          <p
            className={cn(
              'min-w-0 flex-1 font-heading text-xl font-bold tracking-[-0.4px] whitespace-nowrap sm:text-2xl',
              sorot && 'text-[#99FF00]',
              nada === 'waspada' && 'text-warning',
              nada === 'jelek' && 'text-destructive',
              nada === 'baik' && 'text-success',
            )}
          >
            {nilai}
            {nada === 'waspada' && <span className="sr-only"> (waspada)</span>}
            {nada === 'jelek' && <span className="sr-only"> (tinggi)</span>}
          </p>
        )}
        {/* Grafik garis kecil disembunyikan di hp karena kotaknya sempit. */}
        {spark && (
          <div className="hidden shrink-0 sm:block">
            <Sparkline baris={spark} format={formatSpark} warna={warnaSpark} kunci={kunciSpark} />
          </div>
        )}
      </div>
      <p
        className={cn(
          'mt-1 text-xs font-medium',
          sorot ? 'text-[#F2FFE0]' : 'text-muted-foreground',
          !keterangan && 'invisible',
        )}
      >
        {keterangan ?? '-'}
      </p>
    </div>
  );
}

const formatSparkTunggakan = (v) => persen(v, 2);

const dengan = (judul, waktu) => (waktu ? `${judul}, ${waktu}` : judul);

/** Selisih bunga bulan terpilih dengan bulan sebelumnya, mis. "Naik Rp4,2 jt dari Okt". */
function selisihBunga(baris) {
  if (baris?.length !== 2) return undefined;
  const [lalu, ini] = baris;
  const selisih = ini.total - lalu.total;
  const bulan = bulanPendek(lalu.bulan);
  // Di bawah Rp50 rb tampil "Rp0,0 jt", jadi dianggap sama.
  if (Math.abs(selisih) < 5e4) return `Sama dengan ${bulan}`;
  return `${selisih > 0 ? 'Naik' : 'Turun'} ${juta(Math.abs(selisih), 1)} dari ${bulan}`;
}

// Angka Menunggak & Berakhir lelang: di bawah 10% hitam, 10–25% amber, di atas 25% merah.
const nadaPersen = (p) => (p == null || p < 10 ? undefined : p <= 25 ? 'waspada' : 'jelek');

/**
 * Empat angka utama di atas grafik, mengikuti periode terpilih.
 * Menunggak & Gadai aktif = per akhir periode (per hari ini bila berjalan); Bunga = total periode;
 * Berakhir lelang = selama periode. Garis kecil (tren tunggakan BQ-01 & bunga) hanya bila
 * periode > 1 bulan; tunggakan abu karena naik bukan berarti baik.
 * Keterangan Bunga: satu bulan → selisih dari bulan sebelumnya; lebih → rata-rata per bulan.
 */
export function BarisKpi({ tunggakan, jenisBarang, pendapatan, pendapatanBanding, penyelesaian }) {
  const tb = tunggakan.data?.per_bulan ?? [];
  const pd = pendapatan.data;
  const pb = pd?.per_bulan ?? [];
  const t1 = tb.at(-1);
  const jb = jenisBarang.data;
  const ps = penyelesaian.data;
  const batasTunggakan = tunggakan.data && tanggalTanpaTahun(tunggakan.data.periode.batas);
  const kunciTunggakan = useKunciTampil(tunggakan);
  const kunciBunga = useKunciTampil(pendapatan);

  const rentangLelang = ps && rentangBulan(ps.periode.dari, ps.periode.sampai);
  // useMemo: baris garis kecil tetap sama selama datanya sama (lihat Sparkline). Garis kecil
  // bunga tanpa bulan berjalan yang belum lengkap.
  const tbData = tunggakan.data;
  const sparkTunggakan = useMemo(() => {
    const baris = tbData?.per_bulan ?? [];
    return baris.length > 1 ? baris.map((b) => ({ bulan: b.bulan, v: b.persen })) : null;
  }, [tbData]);
  const sparkBunga = useMemo(() => {
    const baris = pd ? (pd.periode.sementara ? pd.per_bulan.slice(0, -1) : pd.per_bulan) : [];
    return baris.length > 1 ? baris.map((b) => ({ bulan: b.bulan, v: b.total })) : null;
  }, [pd]);

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Kotak
        judul={dengan('Menunggak', batasTunggakan)}
        nilai={t1 && persen(t1.persen)}
        keterangan={
          t1 &&
          (t1.persen == null
            ? 'Belum ada gadai aktif'
            : `${angka(t1.menunggak)} dari ${angka(t1.gadai_aktif)} gadai aktif`)
        }
        nada={nadaPersen(t1?.persen)}
        spark={sparkTunggakan}
        formatSpark={formatSparkTunggakan}
        warnaSpark={WARNA.abuTua}
        kunciSpark={kunciTunggakan}
        gagal={!!tunggakan.galat}
      />
      <Kotak
        judul={dengan('Gadai aktif', jb && tanggalTanpaTahun(jb.periode.batas))}
        nilai={jb && angka(jb.total_gadai_aktif)}
        keterangan={jb && `Pinjaman beredar ${nominal(jb.total_pinjaman, 1)}`}
        nada="sorot"
        gagal={!!jenisBarang.galat}
      />
      <Kotak
        judul={dengan('Bunga', pd && rentangBulan(pd.periode.dari, pd.periode.sampai))}
        nilai={pd && juta(pd.total, 1)}
        keterangan={
          pd &&
          (pd.periode.sementara && pb.length === 1
            ? `s.d. ${tanggalTanpaTahun(pd.periode.batas)}`
            : pb.length === 1
              ? selisihBunga(pendapatanBanding?.data?.per_bulan)
              : pd.rata_rata != null && `Rata-rata ${juta(pd.rata_rata, 1)} / bulan`)
        }
        spark={sparkBunga}
        formatSpark={rupiah}
        kunciSpark={kunciBunga}
        gagal={!!pendapatan.galat}
      />
      <Kotak
        judul={dengan('Berakhir lelang', rentangLelang)}
        nilai={ps && persen(ps.persen_dilelang)}
        keterangan={
          ps &&
          (ps.selesai
            ? `${angka(ps.dilelang)} dari ${angka(ps.selesai)} gadai selesai`
            : 'Belum ada gadai selesai')
        }
        nada={nadaPersen(ps?.persen_dilelang)}
        gagal={!!penyelesaian.galat}
      />
    </div>
  );
}
