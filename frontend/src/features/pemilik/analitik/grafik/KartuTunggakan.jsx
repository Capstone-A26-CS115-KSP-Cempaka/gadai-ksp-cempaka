import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { persen, waktuBatas } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';
import { detailTunggakan } from './tooltip.js';

/**
 * BQ-01: persentase gadai aktif yang menunggak per jenis barang. Data API sudah urut dari
 * tertinggi; tiga teratas merah hanya kalau di atas rata-rata, yang terendah hijau.
 * Satu bulan = per akhir bulan itu; rentang/tahun = gabungan semua akhir bulan.
 */
export function KartuTunggakan({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan Gadai Aktif"
      keterangan={(d) =>
        d.periode.dari === d.periode.sampai
          ? `Per ${waktuBatas(d.periode)}`
          : `Rata-rata akhir bulan ${persen(d.rata_rata_persen)}`
      }
      saran={catatan.tunggakan}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const akhir = d.per_jenis.length - 1;
        const warna = (b) => {
          if (b.i < 3 && b.nilai > d.rata_rata_persen) return WARNA.jelek;
          if (b.i === akhir && b.nilai < d.rata_rata_persen) return WARNA.baik;
          return WARNA.abu;
        };
        const data = d.per_jenis.map((j, i) => ({
          nama: j.jenis_barang,
          nilai: j.persen,
          menunggak: j.menunggak,
          gadai_aktif: j.gadai_aktif,
          i,
        }));
        return (
          <BatangH
            data={data}
            seri={[
              {
                kunci: 'nilai',
                judul: 'Menunggak',
                format: (v) => persen(v, 2),
                warna,
                label: (b) => persen(b.nilai),
              },
            ]}
            detail={(b) => detailTunggakan(b, d.per_bulan.length)}
          />
        );
      }}
    </KartuAnalitik>
  );
}
