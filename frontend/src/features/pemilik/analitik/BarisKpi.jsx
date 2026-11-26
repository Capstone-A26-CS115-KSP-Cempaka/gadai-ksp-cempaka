import { Line, LineChart, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import { angka, bulanPendek, juta, miliar, persen } from './format';
import { WARNA } from './grafik/gaya';

/** Tren ringkas 6 bulan terakhir. Titik terakhir menandai bulan terbaru. */
function Sparkline({ nilai }) {
  const data = nilai.slice(-6).map((v) => ({ v }));
  const titik = ({ cx, cy, index }) =>
    index === data.length - 1 ? (
      <circle key={index} cx={cx} cy={cy} r={3} fill={WARNA.gelap} />
    ) : (
      <g key={index} />
    );
  return (
    <LineChart width={64} height={28} data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
      <YAxis hide domain={['dataMin', 'dataMax']} />
      <Line
        dataKey="v"
        stroke={WARNA.abu}
        strokeWidth={1.5}
        dot={titik}
        isAnimationActive={false}
      />
    </LineChart>
  );
}

/** Selisih dengan bulan lalu. Hijau kalau membaik, merah kalau memburuk. */
function Perubahan({ selisih, satuan, dari, turunBaik }) {
  if (Math.abs(selisih) < 0.05) return <span>Sama dengan {dari}</span>;
  const baik = turunBaik ? selisih < 0 : selisih > 0;
  return (
    <span style={{ color: baik ? WARNA.baik : WARNA.jelek }}>
      {selisih < 0 ? '↓' : '↑'} {angka(Math.abs(selisih), 1)}
      {satuan} dari {dari}
    </span>
  );
}

function Kotak({ judul, nilai, keterangan, spark, gagal }) {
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
          <Sparkline nilai={spark} />
        </div>
      )}
    </div>
  );
}

/** Empat angka utama di atas grafik. Datanya diambil dari hasil grafik yang sudah dimuat. */
export function BarisKpi({ tunggakan, jenisBarang, pendapatan, penyelesaian }) {
  const tb = tunggakan.data?.per_bulan ?? [];
  const pb = pendapatan.data?.per_bulan ?? [];
  const [t1, t0] = [tb.at(-1), tb.at(-2)];
  const [p1, p0] = [pb.at(-1), pb.at(-2)];
  const jb = jenisBarang.data;
  const ps = penyelesaian.data;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kotak
        judul="Menunggak"
        nilai={t1 && persen(t1.persen)}
        keterangan={
          t1?.persen == null
            ? t1 && 'Belum ada gadai aktif'
            : t0?.persen != null && (
                <Perubahan
                  selisih={t1.persen - t0.persen}
                  satuan=" poin"
                  dari={bulanPendek(t0.bulan)}
                  turunBaik
                />
              )
        }
        spark={tb.length > 1 ? tb.map((b) => b.persen) : null}
        gagal={!!tunggakan.galat}
      />
      <Kotak
        judul="Gadai aktif"
        nilai={jb && angka(jb.total_gadai_aktif)}
        keterangan={jb && `Pinjaman beredar ${miliar(jb.total_pinjaman)}`}
        gagal={!!jenisBarang.galat}
      />
      <Kotak
        judul="Bunga"
        nilai={p1 && juta(p1.total, 1)}
        keterangan={
          p0 &&
          p1.pertumbuhan_persen != null && (
            <Perubahan selisih={p1.pertumbuhan_persen} satuan="%" dari={bulanPendek(p0.bulan)} />
          )
        }
        spark={pb.length > 1 ? pb.map((b) => b.total) : null}
        gagal={!!pendapatan.galat}
      />
      <Kotak
        judul="Berakhir lelang"
        nilai={ps && persen(ps.persen_dilelang)}
        keterangan={ps && `${ps.dilelang} dari ${ps.selesai} gadai selesai`}
        gagal={!!penyelesaian.galat}
      />
    </div>
  );
}
