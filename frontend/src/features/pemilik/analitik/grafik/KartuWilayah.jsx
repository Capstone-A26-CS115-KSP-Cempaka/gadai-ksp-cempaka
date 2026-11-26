import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/**
 * Tunggakan dan lelang per kecamatan (minimal 10 anggota), diurutkan dari tunggakan tertinggi.
 * Saran mengambil dua kecamatan dengan lelang tertinggi.
 */
export function KartuWilayah({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan dan Lelang per Kecamatan"
      saran={(d) => {
        const [a, b] = [...d.kecamatan].sort((x, y) => y.persen_dilelang - x.persen_dilelang);
        if (!a) return `Belum ada kecamatan dengan minimal ${d.minimal_anggota} anggota`;
        return `Periksa taksiran di ${[a, b]
          .filter(Boolean)
          .map((k) => k.kecamatan)
          .join(' dan ')} (lelang tertinggi)`;
      }}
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
              lebarNama={100}
              tinggiBaris={17}
              kanan={44}
              seri={[
                {
                  kunci: 'menunggak',
                  warna: () => WARNA.waspada,
                  label: (b) => persen(b.menunggak),
                  tebal: () => false,
                },
                {
                  kunci: 'dilelang',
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
