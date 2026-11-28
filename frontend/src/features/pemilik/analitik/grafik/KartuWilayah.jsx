import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, namaBulan, persen, waktuBatas } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/**
 * Tunggakan dan lelang per kecamatan (minimal 10 anggota), diurutkan dari tunggakan tertinggi.
 * Saran mengambil dua kecamatan dengan lelang tertinggi.
 * Tunggakan dihitung per batas; lelang dihitung dari semua gadai selesai sejak awal data.
 */
export function KartuWilayah({ hasil, bulanPertama, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan dan Lelang per Kecamatan"
      keterangan={(d) =>
        `Transaksi & lelang sejak ${bulanPertama ? namaBulan(bulanPertama) : 'awal data'} s.d. ${waktuBatas(d.periode)} · tunggakan per ${waktuBatas(d.periode)} · kecamatan ≥ ${d.minimal_anggota} anggota`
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
              tinggiBaris={17}
              kanan={44}
              seri={[
                {
                  kunci: 'menunggak',
                  judul: 'Menunggak',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.waspada,
                  label: (b) => persen(b.menunggak),
                  tebal: () => false,
                },
                {
                  kunci: 'dilelang',
                  judul: 'Dilelang',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.jelek,
                  label: (b) => persen(b.dilelang),
                  tebal: () => false,
                },
              ]}
            />
          </>
        );
      }}
    </KartuAnalitik>
  );
}
