import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, namaBulan, persen, rupiah } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

const singkat = (k) => k.replace(' juta', ' jt');

/** Kelompok besar pinjaman. Kelompok dengan porsi pinjaman terbesar ditandai hijau. */
export function KartuBinning({ hasil, bulanPertama, className }) {
  return (
    <KartuAnalitik
      judul="Kelompok Pinjaman"
      keterangan={() => `Semua gadai sejak ${bulanPertama ? namaBulan(bulanPertama) : 'awal data'}`}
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
          terbesar: k.persen_pinjaman === maks,
        }));
        return (
          <>
            <Legenda
              butir={[
                { label: '% transaksi', warna: WARNA.abu },
                { label: '% total pinjaman', warna: WARNA.gelap },
              ]}
            />
            <BatangV
              data={data}
              detail={(b) => `${angka(b.jumlah)} transaksi · ${rupiah(b.rupiah)}`}
              lebarBatang={36}
              warnaNama={WARNA.ink}
              seri={[
                {
                  kunci: 'transaksi',
                  judul: '% transaksi',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.abu,
                  label: (b) => persen(b.transaksi),
                },
                {
                  kunci: 'pinjaman',
                  judul: '% total pinjaman',
                  format: (v) => persen(v, 2),
                  warna: (b) => (b.terbesar ? WARNA.baik : WARNA.gelap),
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
