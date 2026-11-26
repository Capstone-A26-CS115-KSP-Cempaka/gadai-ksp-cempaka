import { KartuAnalitik } from '../KartuAnalitik';
import { persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/** BQ-05: persentase gadai selesai yang berakhir lelang per jenis barang. */
export function KartuPenyelesaian({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Gadai Selesai Dilelang"
      saran={(d) =>
        d.selesai
          ? 'Taksir lebih hati-hati untuk barang yang ditandai merah'
          : 'Belum ada gadai yang selesai'
      }
      hasil={hasil}
      className={className}
    >
      {(d) => {
        // Maksimal empat teratas di atas rata-rata lelang ditandai merah, yang terendah hijau.
        const akhir = d.per_jenis.length - 1;
        const warna = (b) => {
          if (b.i < 4 && b.nilai > d.persen_dilelang) return WARNA.jelek;
          if (b.i === akhir && b.nilai < d.persen_dilelang) return WARNA.baik;
          return WARNA.abu;
        };
        const data = d.per_jenis.map((j, i) => ({
          nama: j.jenis_barang,
          nilai: j.persen_dilelang,
          i,
        }));
        data.forEach((b) => (b.redup = warna(b) === WARNA.abu));
        return (
          <BatangH
            data={data}
            tinggiBaris={21}
            kanan={44}
            seri={[{ kunci: 'nilai', warna, label: (b) => !b.redup && persen(b.nilai) }]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
