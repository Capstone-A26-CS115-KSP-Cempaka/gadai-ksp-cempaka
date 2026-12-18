/** Tes rumus rincian pop-up yang tidak tercakup tes endpoint: riwayat "pernah telat". */
import { describe, it, expect } from 'vitest';
import { periode } from '../src/modules/analitik/analitik.hitung.js';
import { pernahTelat } from '../src/modules/analitik/analitik.rincian.js';

const w = (iso) => new Date(`${iso}T09:00:00Z`); // jam WIB
const p = periode('2026-10', 1, new Date('2026-11-24T05:00:00Z'));
const gadai = (kode, anggota, g, akhir = {}) => ({ kode, anggota, gadai: w(g), ...akhir });

describe('pernahTelat', () => {
  const baris = [{ kode: 'B', anggota: 1 }];

  it('gadai lain dilelang → pernah telat', () => {
    const transaksi = [
      gadai('B', 1, '2026-09-01'),
      gadai('A', 1, '2026-01-05', { lelang: w('2026-06-01') }),
    ];
    expect(pernahTelat({ transaksi, pembayaran: [] }, p, baris).has('B')).toBe(true);
  });

  it('ditebus 40 hari setelah jatuh tempo → pernah telat; 10 hari → tidak', () => {
    const tebus = (t) => [
      gadai('B', 1, '2026-09-01'),
      gadai('A', 1, '2026-01-05', { tebus: w(t) }),
    ];
    // jatuh tempo 5 Feb (bunga belum dibayar)
    expect(pernahTelat({ transaksi: tebus('2026-03-17'), pembayaran: [] }, p, baris).size).toBe(1);
    expect(pernahTelat({ transaksi: tebus('2026-02-15'), pembayaran: [] }, p, baris).size).toBe(0);
  });

  it('bayar bunga menggeser jatuh tempo; gadai sendiri dan anggota lain diabaikan', () => {
    const transaksi = [
      gadai('B', 1, '2026-01-05'),
      gadai('A', 1, '2026-01-05', { tebus: w('2026-03-17') }),
      gadai('C', 2, '2026-01-05', { lelang: w('2026-06-01') }),
    ];
    const pembayaran = [{ kode: 'A', bayar: w('2026-02-01'), bulanSampai: 1 }];
    expect(pernahTelat({ transaksi, pembayaran }, p, baris).size).toBe(0);
  });
});
