import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { persen } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

const singkat = (k) => k.replace(' juta', ' jt');

/** Kelompok besar pinjaman. Kelompok dengan porsi pinjaman terbesar ditandai warna gelap. */
export function KartuBinning({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Kelompok Pinjaman"
      saran={(d) => {
        const k = d.kelompok.reduce((a, b) => (b.persen_pinjaman > a.persen_pinjaman ? b : a));
        if (k.persen_pinjaman == null) return 'Belum ada gadai aktif';
        return `Pinjaman ${singkat(k.kelompok)} menyerap porsi uang terbesar`;
      }}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const maks = Math.max(...d.kelompok.map((k) => k.persen_pinjaman));
        const data = d.kelompok.map((k) => ({
          nama: singkat(k.kelompok),
          transaksi: k.persen_transaksi,
          pinjaman: k.persen_pinjaman,
          redup: k.persen_pinjaman !== maks,
        }));
        return (
          <>
            <Legenda
              butir={[
                { label: '% transaksi', warna: WARNA.pucat },
                { label: '% total pinjaman', warna: WARNA.abuTua },
              ]}
            />
            <BatangV
              data={data}
              tinggi={210}
              lebarBatang={30}
              seri={[
                {
                  kunci: 'transaksi',
                  warna: () => WARNA.pucat,
                  label: (b) => persen(b.transaksi),
                  tebal: () => false,
                },
                {
                  kunci: 'pinjaman',
                  warna: (b) => (b.redup ? WARNA.abuTua : WARNA.gelap),
                  label: (b) => persen(b.pinjaman),
                },
              ]}
            />
          </>
        );
      }}
    </KartuAnalitik>
  );
}
