import { BarisKpi } from './BarisKpi';
import { KartuJenisBarang } from './grafik/KartuJenisBarang';
import { KartuPendapatanBunga } from './grafik/KartuPendapatanBunga';
import { KartuPenyelesaian } from './grafik/KartuPenyelesaian';
import { KartuTransaksiHarian } from './grafik/KartuTransaksiHarian';
import { KartuTunggakan } from './grafik/KartuTunggakan';
import { useAnalitik } from './useAnalitik';

/**
 * Tab Ringkasan: empat angka utama dan grafik BQ-01 sampai BQ-05. Isi grafik meniru gambar
 * notebook (explanatory-analysis.ipynb); tata letak kartu tetap grid ringkas.
 * api.berperiode dipakai tunggakan, transaksi harian, lelang, dan pendapatan bunga.
 * Barang yang tersimpan (jenis-barang) = isi gudang per akhir periode (api.snapshot), juga
 * untuk kotak "Gadai aktif". Isinya sama untuk periode yang berakhir di bulan yang sama (mis. 3/6/12
 * bln terakhir), tetapi grafiknya tetap beranimasi lagi bersama grafik lain saat periode diganti.
 * `versi` naik = pembaruan latar.
 */
export function TabRingkasan({ mode, api, versi }) {
  const { berperiode, snapshot } = api;
  const tunggakan = useAnalitik('tunggakan', berperiode, versi);
  const harian = useAnalitik('transaksi-harian', berperiode, versi);
  const penyelesaian = useAnalitik('penyelesaian', berperiode, versi);
  const bungaPeriode = useAnalitik('pendapatan-bunga', berperiode, versi);
  const jenisBarang = useAnalitik('jenis-barang', snapshot, versi);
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
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <KartuTunggakan hasil={tunggakan} />
        <KartuTransaksiHarian hasil={harian} />
        <KartuPendapatanBunga hasil={pendapatan} className="md:col-span-2 xl:col-span-1" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <KartuJenisBarang
          hasil={{
            ...jenisBarang,
            kunci: `${jenisBarang.kunci}|${berperiode.jumlah_bulan}`,
          }}
        />
        <KartuPenyelesaian hasil={penyelesaian} />
      </div>
    </>
  );
}
