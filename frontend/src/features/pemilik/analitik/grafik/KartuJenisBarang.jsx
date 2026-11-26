import { KartuAnalitik } from '../KartuAnalitik';
import { angka, juta, persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/** BQ-04: lima jenis barang dengan gadai aktif terbanyak, sisanya jadi Lainnya. */
export function KartuJenisBarang({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Barang yang Sedang Tersimpan"
      saran={(d) => {
        const top = d.per_jenis[0];
        if (!top) return 'Belum ada gadai aktif';
        return `Prioritaskan ruang gudang ${top.jenis_barang.toLowerCase()} — pinjamannya ${juta(top.pinjaman)}`;
      }}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const lima = d.per_jenis.filter((j) => j.teratas);
        const lain = d.per_jenis.filter((j) => !j.teratas);
        const data = lima.map((j, i) => ({
          nama: j.jenis_barang,
          nilai: j.gadai_aktif,
          persen: j.persen,
          i,
        }));
        if (lain.length)
          data.push({
            nama: 'Lainnya',
            nilai: lain.reduce((n, j) => n + j.gadai_aktif, 0),
            persen: lain.reduce((n, j) => n + j.persen, 0),
            lainnya: true,
            redup: true,
          });
        const warna = (b) => (b.lainnya ? WARNA.muda : b.i < 2 ? WARNA.gelap : WARNA.abu);
        return (
          <BatangH
            data={data}
            tinggiBaris={26}
            kanan={84}
            seri={[
              {
                kunci: 'nilai',
                warna,
                label: (b) => `${angka(b.nilai)} · ${persen(b.persen)}`,
                tebal: (b) => b.i < 2,
              },
            ]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
