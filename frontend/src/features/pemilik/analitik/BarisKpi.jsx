import { Line, LineChart, Tooltip, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import {
  angka,
  juta,
  miliar,
  namaBulan,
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

/**
 * Tren ringkas (maks. 6 bulan terakhir). Titik terakhir menandai bulan terbaru.
 * Disorot → tooltip bulan + angka persis (`format`).
 * @param {{ baris: Array<{ bulan: string, v: number }>, format: (v: number) => string }} props
 */
function Sparkline({ baris, format }) {
  const kurangiGerak = useKurangiGerak();
  const data = baris.slice(-6).map((b) => ({ ...b, judulTooltip: namaBulan(b.bulan) }));
  const { selesai, tandaiSelesai } = useAnimasiMasuk(data.length);
  const titik = ({ cx, cy, index }) =>
    index === data.length - 1 ? (
      <circle key={index} cx={cx} cy={cy} r={3} fill={WARNA.gelap} />
    ) : (
      <g key={index} />
    );
  return (
    <LineChart width={64} height={28} data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
      <YAxis hide domain={['dataMin', 'dataMax']} />
      <Tooltip
        content={<TooltipGrafik seri={[{ kunci: 'v', judul: 'Nilai', format }]} />}
        cursor={false}
        isAnimationActive={false}
        wrapperStyle={{ zIndex: 10 }}
      />
      <Line
        dataKey="v"
        stroke={WARNA.abu}
        strokeWidth={1.5}
        dot={titik}
        {...opsiAnimasi(kurangiGerak, 0, selesai)}
        onAnimationEnd={tandaiSelesai}
      />
    </LineChart>
  );
}

function Kotak({ judul, nilai, keterangan, spark, formatSpark, gagal }) {
  return (
    <div className="flex min-w-0 items-start gap-2 rounded-2xl bg-white p-4 sm:items-end">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{judul}</p>
        {gagal ? (
          <p className="mt-1 font-heading text-2xl font-bold text-muted-foreground">–</p>
        ) : nilai == null ? (
          <div className="mt-2 h-7 w-24 animate-pulse rounded-full bg-muted" />
        ) : (
          <p className="mt-1 font-heading text-xl font-bold whitespace-nowrap sm:text-2xl">
            {nilai}
          </p>
        )}
        <p className={cn('mt-0.5 text-xs text-muted-foreground', !keterangan && 'invisible')}>
          {keterangan ?? '-'}
        </p>
      </div>
      {/* Grafik garis kecil disembunyikan di hp karena kotaknya sempit. */}
      {spark && (
        <div className="hidden sm:block">
          <Sparkline baris={spark} format={formatSpark} />
        </div>
      )}
    </div>
  );
}

const dengan = (judul, waktu) => (waktu ? `${judul} · ${waktu}` : judul);

/**
 * Empat angka utama di atas grafik, mengikuti periode terpilih (tanpa panah "dari bulan lalu").
 * Menunggak & Gadai aktif = per akhir periode (per hari ini bila berjalan); Bunga = total periode;
 * Berakhir lelang = selama periode. Garis kecil hanya bila periode > 1 bulan.
 */
export function BarisKpi({ tunggakan, jenisBarang, pendapatan, penyelesaian }) {
  const tb = tunggakan.data?.per_bulan ?? [];
  const pd = pendapatan.data;
  const pb = pd?.per_bulan ?? [];
  const t1 = tb.at(-1);
  const jb = jenisBarang.data;
  const ps = penyelesaian.data;
  const batasTunggakan = tunggakan.data && tanggalTanpaTahun(tunggakan.data.periode.batas);
  const rentangLelang = ps && rentangBulan(ps.periode.dari, ps.periode.sampai);
  // Garis kecil bunga tanpa bulan berjalan yang belum lengkap.
  const pbLengkap = pd?.periode.sementara ? pb.slice(0, -1) : pb;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kotak
        judul={dengan('Menunggak', batasTunggakan)}
        nilai={t1 && persen(t1.persen)}
        keterangan={
          t1 &&
          (t1.persen == null
            ? 'Belum ada gadai aktif'
            : `${angka(t1.menunggak)} dari ${angka(t1.gadai_aktif)} gadai aktif`)
        }
        spark={tb.length > 1 ? tb.map((b) => ({ bulan: b.bulan, v: b.persen })) : null}
        formatSpark={(v) => persen(v, 2)}
        gagal={!!tunggakan.galat}
      />
      <Kotak
        judul={dengan('Gadai aktif', jb && tanggalTanpaTahun(jb.periode.batas))}
        nilai={jb && angka(jb.total_gadai_aktif)}
        keterangan={jb && `Pinjaman beredar ${miliar(jb.total_pinjaman)}`}
        gagal={!!jenisBarang.galat}
      />
      <Kotak
        judul={dengan('Bunga', pd && rentangBulan(pd.periode.dari, pd.periode.sampai))}
        nilai={pd && juta(pd.total, 1)}
        keterangan={pd?.periode.sementara && `s.d. ${tanggalTanpaTahun(pd.periode.batas)}`}
        spark={pbLengkap.length > 1 ? pbLengkap.map((b) => ({ bulan: b.bulan, v: b.total })) : null}
        formatSpark={rupiah}
        gagal={!!pendapatan.galat}
      />
      <Kotak
        judul={dengan('Berakhir lelang', rentangLelang)}
        nilai={ps && persen(ps.persen_dilelang)}
        keterangan={ps && `${ps.dilelang} dari ${ps.selesai} gadai selesai`}
        gagal={!!penyelesaian.galat}
      />
    </div>
  );
}
