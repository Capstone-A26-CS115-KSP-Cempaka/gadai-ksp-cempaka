import { useState } from 'react';
import { DaftarAnggotaRfm } from './DaftarAnggotaRfm';
import { KartuBinning } from './grafik/KartuBinning';
import { KartuLamaTunggakan } from './grafik/KartuLamaTunggakan';
import { KartuRfm } from './grafik/KartuRfm';
import { KartuWilayah } from './grafik/KartuWilayah';
import { useAnalitik } from './useAnalitik';

/**
 * Tab Segmen & wilayah: kelompok pinjaman, lama tunggakan, segmen RFM, kecamatan, dan daftar
 * anggota per segmen. Profil keseluruhan dari data pertama sampai hari ini (api.snapshot =
 * bulan berjalan, lihat paramsSegmen), tidak dipengaruhi pilihan periode di tab Ringkasan.
 * `bulanPertama` dari /analitik/info untuk keterangan kartu.
 */
export function TabSegmen({ api, versi, bulanPertama }) {
  const periode = api.snapshot;
  const binning = useAnalitik('binning', periode, versi);
  const rfm = useAnalitik('rfm', periode, versi);
  const wilayah = useAnalitik('wilayah', periode, versi);
  const [daftar, setDaftar] = useState(false);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
        <KartuBinning hasil={binning} bulanPertama={bulanPertama} />
        <KartuLamaTunggakan hasil={binning} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
        <KartuRfm hasil={rfm} onLihatDaftar={() => setDaftar(true)} />
        <KartuWilayah hasil={wilayah} bulanPertama={bulanPertama} />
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
