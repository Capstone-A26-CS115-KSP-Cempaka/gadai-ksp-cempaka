import { hariIniWib } from '@/lib/format';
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

/** @param {{ id?: string, value: string, onChange: (tgl: string) => void, hari?: number, className?: string }} p */
export function PilihTanggal({ id, value, onChange, hari = 60, className }) {
  const hariIni = hariIniWib();
  const pilihan = daftarTanggal(hariIni, hari);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required
      className={className}
    >
      {!pilihan.includes(value) && <option value="">Pilih tanggal</option>}
      {pilihan.map((t, i) => (
        <option key={t} value={t}>
          {i === 0 ? 'Hari ini, ' : i === 1 ? 'Kemarin, ' : ''}
          {LABEL.format(new Date(`${t}T00:00:00Z`))}
        </option>
      ))}
    </select>
  );
}
