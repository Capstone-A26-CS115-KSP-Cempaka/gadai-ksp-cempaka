import { KartuBinning } from './grafik/KartuBinning';
import { KartuLamaTunggakan } from './grafik/KartuLamaTunggakan';
import { KartuRfm } from './grafik/KartuRfm';
import { KartuWilayah } from './grafik/KartuWilayah';
import { useAnalitik } from './useAnalitik';

/**
 * Tab Segmen & wilayah: kelompok pinjaman, lama tunggakan, segmen RFM, dan kecamatan.
 * Isi grafik meniru gambar notebook. Profil keseluruhan dari data pertama
 * sampai hari ini (api.snapshot = bulan berjalan, lihat paramsSegmen), tidak dipengaruhi pilihan
 * periode di tab Ringkasan.
 */
export function TabSegmen({ api, versi }) {
  const periode = api.snapshot;
  const binning = useAnalitik('binning', periode, versi);
  const rfm = useAnalitik('rfm', periode, versi);
  const wilayah = useAnalitik('wilayah', periode, versi);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-[7fr_5fr]">
        <KartuBinning hasil={binning} />
        <KartuLamaTunggakan hasil={binning} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[5fr_7fr]">
        <KartuRfm hasil={rfm} />
        <KartuWilayah hasil={wilayah} />
      </div>
    </>
  );
}
