import { KartuAnalitik } from '../KartuAnalitik';
import { angka } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

/** BQ-02: rata-rata transaksi per hari, hanya dihitung dari hari loket buka. */
export function KartuTransaksiHarian({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Rata-rata Transaksi per Hari Loket Buka"
      saran={(d) =>
        d.tersibuk ? `Tambah petugas loket pada hari ${d.tersibuk}` : 'Belum ada transaksi'
      }
      hasil={hasil}
      className={className}
    >
      {(d) => {
        // Kalau rata-rata semua hari sama, tidak ada yang disorot hijau atau merah.
        const sorot = d.tersibuk !== d.tersepi;
        const warna = (b) =>
          !sorot
            ? WARNA.abu
            : b.hari === d.tersibuk
              ? WARNA.baik
              : b.hari === d.tersepi
                ? WARNA.jelek
                : WARNA.abu;
        const data = d.per_hari.map((h) => ({
          nama: h.hari.slice(0, 3),
          hari: h.hari,
          nilai: h.total,
        }));
        data.forEach((b) => (b.redup = warna(b) === WARNA.abu));
        return (
          <BatangV
            data={data}
            lebarBatang={32}
            seri={[{ kunci: 'nilai', warna, label: (b) => !b.redup && angka(b.nilai, 1) }]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
