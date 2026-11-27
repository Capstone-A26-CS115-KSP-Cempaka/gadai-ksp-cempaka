import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, rentangBulan } from '../format';
import { BatangV } from './Batang';
import { WARNA } from './gaya';

/** BQ-02: rata-rata transaksi per hari, hanya dihitung dari hari loket buka. */
export function KartuTransaksiHarian({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Rata-rata Transaksi per Hari Loket Buka"
      keterangan={(d) =>
        `${angka(d.hari_buka)} hari buka, ${rentangBulan(d.periode.dari, d.periode.sampai)}`
      }
      saran={catatan.transaksiHarian}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        // Kalau rata-rata semua hari sama, tidak ada yang disorot hijau atau merah.
        const sorot = d.tersibuk !== d.tersepi;
        const warna = (b) =>
          !sorot
            ? WARNA.abu
            : b.hari === d.tersibuk
              ? WARNA.baik
              : b.hari === d.tersepi
                ? WARNA.jelek
                : WARNA.abu;
        const data = d.per_hari.map((h) => ({
          nama: h.hari.slice(0, 3),
          judulTooltip: h.hari,
          hari: h.hari,
          nilai: h.total,
          bayar_bunga: h.bayar_bunga,
          gadai_baru: h.gadai_baru,
          tebus: h.tebus,
          hari_buka: h.hari_buka,
        }));
        data.forEach((b) => (b.redup = warna(b) === WARNA.abu));
        return (
          <BatangV
            data={data}
            lebarBatang={32}
            seri={[
              {
                kunci: 'nilai',
                judul: 'Rata-rata',
                format: (v) => `${angka(v, 2)}/hari`,
                warna,
                label: (b) => !b.redup && angka(b.nilai, 1),
              },
            ]}
            detail={(b) =>
              `Bayar bunga ${angka(b.bayar_bunga, 2)} · Gadai baru ${angka(b.gadai_baru, 2)} · Tebus ${angka(b.tebus, 2)} · ${b.hari_buka} hari buka`
            }
          />
        );
      }}
    </KartuAnalitik>
  );
}
