import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/** Batang di atas rata-rata diberi `warna`, sisanya abu. */
const diAtas = (kunci, rata, warna) => (b) =>
  rata != null && (b[kunci] ?? 0) > rata ? warna : WARNA.abu;

/**
 * Tunggakan dan lelang per kecamatan (minimal 10 anggota), urut dari % menunggak tertinggi.
 * Kecamatan di atas rata-rata disorot: menunggak amber, dilelang merah.
 */
export function KartuWilayah({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan dan Lelang per Kecamatan"
      keterangan={(d) =>
        `Kecamatan ≥ ${d.minimal_anggota} anggota` +
        (d.rata_menunggak_persen != null
          ? ` · rata-rata menunggak ${persen(d.rata_menunggak_persen)}`
          : '') +
        (d.rata_dilelang_persen != null ? `, lelang ${persen(d.rata_dilelang_persen)}` : '')
      }
      saran={catatan.wilayah}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = [...d.kecamatan]
          .sort((a, b) => (b.persen_menunggak ?? 0) - (a.persen_menunggak ?? 0))
          .map((k) => ({
            nama: k.kecamatan,
            menunggak: k.persen_menunggak,
            dilelang: k.persen_dilelang,
            anggota: k.anggota,
            transaksi: k.transaksi,
          }));
        return (
          <>
            <Legenda
              className="mb-3"
              butir={[
                { label: 'Menunggak', warna: WARNA.waspada },
                { label: 'Dilelang', warna: WARNA.jelek },
              ]}
            />
            <BatangH
              data={data}
              detail={(b) => `${angka(b.anggota)} anggota · ${angka(b.transaksi)} transaksi`}
              lebarNama={100}
              seri={[
                {
                  kunci: 'menunggak',
                  judul: 'Menunggak',
                  format: (v) => persen(v, 2),
                  warna: diAtas('menunggak', d.rata_menunggak_persen, WARNA.waspada),
                  label: (b) => persen(b.menunggak),
                },
                {
                  kunci: 'dilelang',
                  judul: 'Dilelang',
                  format: (v) => persen(v, 2),
                  warna: diAtas('dilelang', d.rata_dilelang_persen, WARNA.jelek),
                  label: (b) => persen(b.dilelang),
                },
              ]}
            />
          </>
        );
      }}
    </KartuAnalitik>
  );
}
