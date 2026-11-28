import { CalendarDays, RefreshCw } from 'lucide-react';
import { Select } from '@/components/ui/select';
import { Pilihan } from './KartuAnalitik';
import { namaBulan } from './format';
import { PILIHAN_RENTANG, keteranganPeriode, opsiPeriode } from './pilihanPeriode.js';

const OPSI_RENTANG = PILIHAN_RENTANG.map((n) => [n, `${n} bln`]);

/**
 * Pilihan periode halaman Analitik, tiga cara (hanya satu aktif, lihat pilihanPeriode.js):
 * tombol 3/6/12 bln terakhir, atau dropdown satu bulan tahun berjalan / satu tahun penuh.
 * Hanya untuk tab Ringkasan (tab Segmen & wilayah selalu per hari ini, tanpa pilihan periode).
 * @param {{ info: object|null, infoGagal?: boolean, onCobaLagiInfo?: () => void,
 *   periode: ReturnType<import('./usePeriode').usePeriode> }} props
 *   infoGagal: daftar periode gagal dimuat → tombol coba lagi di samping pilihan.
 */
export function PilihPeriode({ info, infoGagal, onCobaLagiInfo, periode }) {
  const { mode, bulan, tahun, rentang, bulanBerjalan, ubah } = periode;
  const terpilih = mode === 'tahun' ? String(tahun) : mode === 'bulan' ? bulan : '';
  const pertama = { nilai: '', label: 'Pilih bulan / tahun' };
  // Sebelum info datang, dropdown hanya berisi periode yang sedang dipakai (dan dinonaktifkan).
  const opsi = info
    ? [pertama, ...opsiPeriode({ bulanBerjalan, bulanPertama: info.bulan_pertama })]
    : [
        pertama,
        ...(terpilih
          ? [{ nilai: terpilih, label: mode === 'tahun' ? `Tahun ${tahun}` : namaBulan(bulan) }]
          : []),
      ];
  const keterangan = keteranganPeriode(periode);

  const pilih = (nilai) => nilai && ubah({ periode: nilai });

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
          <span className="sr-only">Periode</span>
          <Select
            value={terpilih}
            disabled={!info}
            onChange={(e) => pilih(e.target.value)}
            className="min-w-44 bg-white font-semibold sm:min-h-9"
          >
            {opsi.map((o) => (
              <option key={o.nilai} value={o.nilai}>
                {o.label}
              </option>
            ))}
          </Select>
        </label>
        {infoGagal && (
          <button
            type="button"
            onClick={onCobaLagiInfo}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-destructive hover:bg-muted sm:min-h-9"
          >
            <RefreshCw className="size-3.5" aria-hidden /> Daftar periode gagal dimuat, coba lagi
          </button>
        )}
        <Pilihan
          nilai={rentang}
          opsi={OPSI_RENTANG}
          onUbah={(n) => ubah({ rentang: n })}
          label="Rentang bulan terakhir"
        />
      </div>
      {keterangan && <p className="text-xs text-muted-foreground">{keterangan}</p>}
    </div>
  );
}
