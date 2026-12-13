import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { opsiAnimasi } from './animasi.js';
import { LAPISAN_TOOLTIP, WARNA, warnaAngka } from './gaya';
import { TooltipGrafik } from './TooltipGrafik';
import { useAnimasiMasuk } from './useAnimasiMasuk';
import { useKurangiGerak } from './useKurangiGerak';

// Grafik batang bersama. Setiap batang diatur lewat seri (kunci, warna, label, judul, format).
// Disorot → tooltip berisi angka persis (seri.judul + seri.format) dan detail(baris) opsional.
// key={data.length}: grafik dibuat ulang bila jumlah batang berubah agar Recharts tidak
// memakai posisi label/sumbu dari data lama (memicu galat saat rentang 6 → 3 bulan).
// Batang tumbuh dari kosong saat grafik pertama kali muncul (opsiAnimasi + useAnimasiMasuk);
// setelah itu tanpa animasi agar label tidak berkedip saat pembaruan latar.

const TEKS = { fontSize: 12, fontWeight: 600 };
const TEBAL_BATANG = 10;
// Jarak antarbaris dalam satu kelompok: baris 16 px dengan batang 10 px di tengahnya, lalu 4 px.
const JARAK_SERI = 20;

let kanvas;
/** Lebar teks label (px) dengan font halaman, untuk ruang angka di kanan batang. */
function lebarTeks(teks) {
  kanvas ??= document.createElement('canvas').getContext('2d');
  kanvas.font = `${TEKS.fontWeight} ${TEKS.fontSize}px ${getComputedStyle(document.body).fontFamily}`;
  return Math.ceil(kanvas.measureText(teks).width);
}

// Label dicari lewat nama batang (LabelList dataKey="nama"), bukan indeks: Recharts melewati
// batang bernilai null sehingga indeksnya bergeser, dan sempat memakai indeks lama saat jumlah
// batang berubah (mis. 6 → 3 bulan).
const cariBatang = (data, nama) => data.find((b) => b.nama === nama);

function labelKanan(data, seri) {
  return function Label({ y, height, value, parentViewBox }) {
    const b = cariBatang(data, value);
    if (!b || !parentViewBox) return null;
    const teks = seri.label?.(b);
    if (!teks) return null;
    return (
      <text
        x={parentViewBox.x + parentViewBox.width}
        y={y + height / 2}
        dominantBaseline="central"
        textAnchor="end"
        fill={warnaAngka(seri.warna(b))}
        {...TEKS}
      >
        {teks}
      </text>
    );
  };
}

function labelAtas(data, seri) {
  return function Label({ x, y, width, value }) {
    const b = cariBatang(data, value);
    if (!b) return null;
    const teks = seri.label?.(b);
    if (!teks) return null;
    return (
      <text
        x={x + width / 2}
        y={y - 6}
        textAnchor="middle"
        fill={warnaAngka(seri.warna(b))}
        {...TEKS}
      >
        {teks}
      </text>
    );
  };
}

/** Nama di kiri batang mendatar. Bila ada lencana (mis. "Fokus"), lencana tampil di bawah nama. */
function tickNama(data, lencana) {
  return function Tick({ y, payload }) {
    const b = data[payload.index];
    const teksLencana = b && lencana?.(b);
    if (!teksLencana)
      return (
        <text
          x={0}
          y={y}
          dominantBaseline="central"
          fontSize={12}
          fontWeight={500}
          fill={WARNA.ink}
        >
          {payload.value}
        </text>
      );
    const lebar = teksLencana.length * 6.5 + 16;
    return (
      <g>
        <text
          x={0}
          y={y - 10}
          dominantBaseline="central"
          fontSize={12}
          fontWeight={500}
          fill={WARNA.ink}
        >
          {payload.value}
        </text>
        <rect x={0} y={y + 2} width={lebar} height={20} rx={10} fill="#99FF00" />
        <text
          x={lebar / 2}
          y={y + 12}
          dominantBaseline="central"
          textAnchor="middle"
          fill={WARNA.gelap}
          {...TEKS}
        >
          {teksLencana}
        </text>
      </g>
    );
  };
}

/**
 * Batang mendatar: nama di kiri, angka rata kanan di ujung grafik.
 * Satu seri: jarak antarbaris 8 px. Dua seri: tiap nama punya dua batang bertumpuk.
 * Ruang angka minimal `lebarNilai`, dilebarkan bila label terpanjang tidak muat.
 */
export function BatangH({ data, seri, detail, lencana, lebarNama = 104, lebarNilai = 44, jarak }) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(data.length);
  const lebarLabel = Math.max(
    lebarNilai,
    ...data.flatMap((b) => seri.map((s) => lebarTeks(s.label?.(b) || ''))),
  );
  const tinggiKelompok = seri.length * JARAK_SERI - 4;
  const tinggiBaris = tinggiKelompok + (jarak ?? (seri.length > 1 ? 12 : 8));
  return (
    <ResponsiveContainer width="100%" height={data.length * tinggiBaris}>
      <BarChart
        key={data.length}
        data={data}
        layout="vertical"
        margin={{ top: 0, right: lebarLabel + 8, bottom: 0, left: 0 }}
        barGap={JARAK_SERI - TEBAL_BATANG}
        barSize={TEBAL_BATANG}
      >
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="nama"
          width={lebarNama + 8}
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={tickNama(data, lencana)}
        />
        <Tooltip
          content={<TooltipGrafik seri={seri} detail={detail} />}
          cursor={{ fill: 'var(--border)', opacity: 0.4 }}
          isAnimationActive={false}
          wrapperStyle={LAPISAN_TOOLTIP}
        />
        {seri.map((s, urutan) => (
          <Bar
            key={s.kunci}
            dataKey={s.kunci}
            radius={TEBAL_BATANG / 2}
            minPointSize={3}
            {...opsiAnimasi(kurangiGerak, urutan, selesai)}
            onAnimationEnd={urutan === seri.length - 1 ? tandaiSelesai : undefined}
          >
            {data.map((b) => (
              <Cell key={b.nama} fill={s.warna(b)} />
            ))}
            <LabelList dataKey="nama" content={labelKanan(data, s)} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Batang tegak dengan angka di atas batang dan nama di bawahnya. */
export function BatangV({
  data,
  seri,
  detail,
  tinggi = 220,
  lebarBatang,
  warnaNama = WARNA.muted,
}) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(data.length);
  return (
    <ResponsiveContainer width="100%" height={tinggi}>
      <BarChart
        key={data.length}
        data={data}
        margin={{ top: 22, right: 0, bottom: 0, left: 0 }}
        barGap={4}
      >
        <XAxis
          dataKey="nama"
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={{ fontSize: 12, fontWeight: 500, fill: warnaNama }}
        />
        <YAxis hide domain={[0, 'dataMax']} />
        <Tooltip
          content={<TooltipGrafik seri={seri} detail={detail} />}
          cursor={{ fill: 'var(--border)', opacity: 0.4 }}
          isAnimationActive={false}
          wrapperStyle={LAPISAN_TOOLTIP}
        />
        {seri.map((s, urutan) => (
          <Bar
            key={s.kunci}
            dataKey={s.kunci}
            radius={[8, 8, 0, 0]}
            barSize={lebarBatang}
            minPointSize={3}
            {...opsiAnimasi(kurangiGerak, urutan, selesai)}
            onAnimationEnd={urutan === seri.length - 1 ? tandaiSelesai : undefined}
          >
            {data.map((b) => (
              <Cell key={b.nama} fill={s.warna(b)} />
            ))}
            <LabelList dataKey="nama" content={labelAtas(data, s)} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
