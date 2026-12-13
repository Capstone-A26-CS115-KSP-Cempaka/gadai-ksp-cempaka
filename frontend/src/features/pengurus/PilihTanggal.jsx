import { hariIniWib } from '@/lib/format';
import { PilihanBulat } from './PilihanBulat';
import { daftarTanggal } from './waktu';

/**
 * Pilihan tanggal berbahasa Indonesia sebagai ganti <input type="date">, yang kalendernya
 * mengikuti bahasa peramban (bisa tampil "December 2026, Su Mo"). Nilai tetap "YYYY-MM-DD".
 * shortcut: hanya `hari` hari terakhir (WIB) sampai hari ini; perluas bila perlu tanggal lebih lama.
 */

const LABEL = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** @param {{ id?: string, value: string, onChange: (tgl: string) => void, hari?: number, label?: string }} p */
export function PilihTanggal({ id, value, onChange, hari = 60, label = 'Tanggal' }) {
  const hariIni = hariIniWib();
  const pilihan = daftarTanggal(hariIni, hari);
  return (
    <PilihanBulat
      id={id}
      label={label}
      penuh
      saringan={false}
      value={value}
      onChange={onChange}
      pilihan={[
        ...(pilihan.includes(value) ? [] : [{ nilai: '', label: 'Pilih tanggal' }]),
        ...pilihan.map((t, i) => ({
          nilai: t,
          label: `${i === 0 ? 'Hari ini, ' : i === 1 ? 'Kemarin, ' : ''}${LABEL.format(new Date(`${t}T00:00:00Z`))}`,
        })),
      ]}
    />
  );
}
