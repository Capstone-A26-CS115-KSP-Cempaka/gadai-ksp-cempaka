import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen, rupiah, waktuBatas } from '../format';
import { BatangH } from './Batang';
import { barisBarang } from './barang.js';
import { WARNA } from './gaya';

/**
 * Jenis barang per kartu (baris disusun barisBarang).
 * jenis="aktif": BQ-04, isi gudang (gadai aktif) per akhir periode, semua jenis.
 * jenis="masuk": gadai baru per jenis selama rentang (endpoint barang-masuk), semua jenis.
 */
export function KartuJenisBarang({ hasil, jenis = 'aktif', className }) {
  const masuk = jenis === 'masuk';
  return (
    <KartuAnalitik
      judul={masuk ? 'Barang Masuk per Jenis' : 'Barang yang Sedang Tersimpan'}
      keterangan={(d) =>
        masuk
          ? `${angka(d.total_gadai_baru)} gadai baru`
          : `${angka(d.total_gadai_aktif)} gadai aktif per ${waktuBatas(d.periode)}`
      }
      saran={masuk ? catatan.barangMasuk : catatan.jenisBarang}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = barisBarang(d.per_jenis, jenis);
        const warna = (b) => (b.i === 0 ? WARNA.baik : WARNA.hijauMuda);
        return (
          <BatangH
            data={data}
            detail={(b) => `${persen(b.persen, 2)} · Pinjaman ${rupiah(b.pinjaman)}`}
            lebarNilai={72}
            seri={[
              {
                kunci: 'nilai',
                judul: masuk ? 'Gadai baru' : 'Gadai aktif',
                format: (v) => angka(v),
                warna,
                label: (b) => `${angka(b.nilai)} · ${persen(b.persen)}`,
              },
            ]}
          />
        );
      }}
    </KartuAnalitik>
  );
}
