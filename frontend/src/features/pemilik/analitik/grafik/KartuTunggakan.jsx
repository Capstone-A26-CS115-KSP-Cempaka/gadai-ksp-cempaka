import { KartuAnalitik } from '../KartuAnalitik';
import { persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/** BQ-01: persentase gadai aktif yang menunggak per jenis barang. */
export function KartuTunggakan({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan Gadai Aktif"
      saran={(d) =>
        d.per_jenis.length ? 'Ingatkan lebih awal sebelum jatuh tempo' : 'Belum ada gadai aktif'
      }
      hasil={hasil}
      className={className}
    >
      {(d) => {
        // Data API sudah urut dari tertinggi. Tiga teratas merah hanya kalau di atas rata-rata.
        const akhir = d.per_jenis.length - 1;
        const warna = (b) => {
          if (b.i < 3 && b.nilai > d.rata_rata_persen) return WARNA.jelek;
          if (b.i === akhir && b.nilai < d.rata_rata_persen) return WARNA.baik;
          return WARNA.abu;
        };
        const data = d.per_jenis.map((j, i) => ({ nama: j.jenis_barang, nilai: j.persen, i }));
        data.forEach((b) => (b.redup = warna(b) === WARNA.abu));
        return (
          <BatangH
            data={data}
            tinggiBaris={22}
            kanan={44}
            seri={[{ kunci: 'nilai', warna, label: (b) => !b.redup && persen(b.nilai) }]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
