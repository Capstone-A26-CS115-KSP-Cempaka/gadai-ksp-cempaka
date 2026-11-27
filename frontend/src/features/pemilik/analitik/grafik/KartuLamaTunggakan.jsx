import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, waktuBatas } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

const WARNA_TELAT = [WARNA.abu, WARNA.waspada, WARNA.jelek]; // 1–30, 31–60, > 60 hari

/** Sebaran lama keterlambatan gadai yang menunggak. Datanya mengikuti API binning. */
export function KartuLamaTunggakan({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Lama Tunggakan"
      keterangan={(d) => `${d.total_menunggak} gadai menunggak per ${waktuBatas(d.periode)}`}
      saran={catatan.lamaTunggakan}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = d.lama_telat.map((k, i) => ({
          nama: k.kelompok,
          nilai: k.gadai,
          i,
          redup: i === 0,
        }));
        return (
          <BatangV
            data={data}
            tinggi={230}
            lebarBatang={52}
            seri={[
              {
                kunci: 'nilai',
                judul: 'Gadai menunggak',
                format: (v) => angka(v),
                warna: (b) => WARNA_TELAT[b.i],
                label: (b) => String(b.nilai),
              },
            ]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
