import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, namaBulan, persen, rupiah, waktuBatas } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

const singkat = (k) => k.replace(' juta', ' jt');

/** Kelompok besar pinjaman. Kelompok dengan porsi pinjaman terbesar ditandai warna gelap. */
export function KartuBinning({ hasil, bulanPertama, className }) {
  return (
    <KartuAnalitik
      judul="Kelompok Pinjaman"
      keterangan={(d) =>
        `Semua gadai sejak ${bulanPertama ? namaBulan(bulanPertama) : 'awal data'} s.d. ${waktuBatas(d.periode)}`
      }
      saran={catatan.binning}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const maks = Math.max(...d.kelompok.map((k) => k.persen_pinjaman ?? 0));
        const data = d.kelompok.map((k) => ({
          nama: singkat(k.kelompok),
          judulTooltip: `Pinjaman ${k.kelompok}`,
          transaksi: k.persen_transaksi,
          pinjaman: k.persen_pinjaman,
          jumlah: k.transaksi,
          rupiah: k.pinjaman,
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
              detail={(b) => `${angka(b.jumlah)} transaksi · ${rupiah(b.rupiah)}`}
              tinggi={210}
              lebarBatang={30}
              seri={[
                {
                  kunci: 'transaksi',
                  judul: '% transaksi',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.pucat,
                  label: (b) => persen(b.transaksi),
                  tebal: () => false,
                },
                {
                  kunci: 'pinjaman',
                  judul: '% total pinjaman',
                  format: (v) => persen(v, 2),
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
