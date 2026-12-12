import { BarisKpi } from './BarisKpi';
import { KartuJenisBarang } from './grafik/KartuJenisBarang';
import { KartuPendapatanBunga } from './grafik/KartuPendapatanBunga';
import { KartuPenyelesaian } from './grafik/KartuPenyelesaian';
import { KartuTransaksiHarian } from './grafik/KartuTransaksiHarian';
import { KartuTunggakan } from './grafik/KartuTunggakan';
import { useAnalitik } from './useAnalitik';

/**
 * Tab Ringkasan: empat angka utama dan grafik BQ-01 sampai BQ-05.
 * api.berperiode dipakai tunggakan, transaksi harian, lelang, dan pendapatan bunga.
 * Kartu barang: beberapa bulan → barang masuk selama rentang; satu bulan → isi gudang per akhir
 * periode. Isi gudang (jenis-barang) selalu diambil untuk kotak "Gadai aktif".
 * `versi` naik = pembaruan latar.
 */
export function TabRingkasan({ mode, api, versi }) {
  const { berperiode, snapshot } = api;
  const tunggakan = useAnalitik('tunggakan', berperiode, versi);
  const harian = useAnalitik('transaksi-harian', berperiode, versi);
  const penyelesaian = useAnalitik('penyelesaian', berperiode, versi);
  const bungaPeriode = useAnalitik('pendapatan-bunga', berperiode, versi);
  const jenisBarang = useAnalitik('jenis-barang', snapshot, versi);
  const rentang = mode === 'rentang';
  const barangMasuk = useAnalitik('barang-masuk', berperiode, versi, rentang);
  // Mode satu bulan: bunga bulan ini + bulan sebelumnya untuk selisih di kotak Bunga.
  const pendapatanBanding = useAnalitik(
    'pendapatan-bunga',
    { bulan_akhir: berperiode.bulan_akhir, jumlah_bulan: 2 },
    versi,
    mode === 'bulan',
  );
  // "Coba lagi" di kartu bunga ikut memuat ulang data pembanding.
  const pendapatan = {
    ...bungaPeriode,
    muatUlang: () => {
      bungaPeriode.muatUlang();
      if (pendapatanBanding.galat) pendapatanBanding.muatUlang();
    },
  };

  return (
    <>
      <BarisKpi
        tunggakan={tunggakan}
        jenisBarang={jenisBarang}
        pendapatan={pendapatan}
        pendapatanBanding={pendapatanBanding}
        penyelesaian={penyelesaian}
      />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <KartuTunggakan hasil={tunggakan} />
        <KartuTransaksiHarian hasil={harian} />
        <KartuPendapatanBunga hasil={pendapatan} className="md:col-span-2 lg:col-span-1" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {rentang ? (
          <KartuJenisBarang hasil={barangMasuk} jenis="masuk" />
        ) : (
          <KartuJenisBarang hasil={jenisBarang} jenis="aktif" />
        )}
        <KartuPenyelesaian hasil={penyelesaian} />
      </div>
    </>
  );
}
