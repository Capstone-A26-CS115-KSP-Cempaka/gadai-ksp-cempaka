import { useState } from 'react';
import { DaftarAnggotaRfm } from './DaftarAnggotaRfm';
import { KartuBinning } from './grafik/KartuBinning';
import { KartuLamaTunggakan } from './grafik/KartuLamaTunggakan';
import { KartuRfm } from './grafik/KartuRfm';
import { KartuWilayah } from './grafik/KartuWilayah';
import { useAnalitik } from './useAnalitik';

/**
 * Tab Segmen & wilayah: kelompok pinjaman, lama tunggakan, segmen RFM, kecamatan, dan daftar
 * anggota per segmen. Isi grafik meniru gambar notebook. Profil keseluruhan dari data pertama
 * sampai hari ini (api.snapshot = bulan berjalan, lihat paramsSegmen), tidak dipengaruhi pilihan
 * periode di tab Ringkasan.
 */
export function TabSegmen({ api, versi }) {
  const periode = api.snapshot;
  const binning = useAnalitik('binning', periode, versi);
  const rfm = useAnalitik('rfm', periode, versi);
  const wilayah = useAnalitik('wilayah', periode, versi);
  const [daftar, setDaftar] = useState(false);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-[7fr_5fr]">
        <KartuBinning hasil={binning} />
        <KartuLamaTunggakan hasil={binning} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[5fr_7fr]">
        <KartuRfm hasil={rfm} onLihatDaftar={() => setDaftar(true)} />
        <KartuWilayah hasil={wilayah} />
      </div>
      {daftar && (
        <DaftarAnggotaRfm
          bulanAkhir={periode.bulan_akhir}
          versi={versi}
          onTutup={() => setDaftar(false)}
        />
      )}
    </>
  );
}
