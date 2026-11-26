import { KartuAnalitik } from '../KartuAnalitik';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

const WARNA_TELAT = [WARNA.abu, WARNA.waspada, WARNA.jelek]; // 1–30, 31–60, > 60 hari

/** Sebaran lama keterlambatan gadai yang menunggak. Datanya mengikuti API binning. */
export function KartuLamaTunggakan({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Lama Tunggakan"
      saran={(d) => {
        if (!d.total_menunggak) return 'Belum ada gadai yang menunggak';
        const lewat30 = d.lama_telat.slice(1).reduce((n, k) => n + k.gadai, 0);
        return `${lewat30} dari ${d.total_menunggak} gadai telat > 30 hari — prioritaskan penagihan`;
      }}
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
              { kunci: 'nilai', warna: (b) => WARNA_TELAT[b.i], label: (b) => String(b.nilai) },
            ]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
