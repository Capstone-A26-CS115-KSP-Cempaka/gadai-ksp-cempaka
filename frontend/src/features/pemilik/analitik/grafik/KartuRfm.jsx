import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/**
 * Segmen anggota RFM. Kedua segmen bernilai tinggi (Aktif dan Pasif) ditandai gelap,
 * lalu saran diarahkan ke segmen Pasif Bernilai Tinggi.
 */
export function KartuRfm({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Segmen Anggota RFM"
      saran={(d) => {
        const pasif = d.segmen.find((s) => s.segmen === 'Pasif Bernilai Tinggi');
        if (!pasif?.anggota) return 'Belum ada anggota Pasif Bernilai Tinggi';
        return `Hubungi kembali ${pasif.anggota} anggota Pasif Bernilai Tinggi`;
      }}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = d.segmen.map((s) => ({
          nama: s.segmen,
          anggota: s.persen_anggota,
          pinjaman: s.persen_pinjaman,
          tinggi: s.segmen.endsWith('Bernilai Tinggi'),
        }));
        return (
          <>
            <Legenda
              className="mb-3"
              butir={[
                { label: '% anggota', warna: WARNA.pucat },
                { label: '% total pinjaman', warna: WARNA.abuTua },
              ]}
            />
            <BatangH
              data={data}
              lebarNama={128}
              tinggiBaris={28}
              kanan={48}
              seri={[
                {
                  kunci: 'anggota',
                  warna: () => WARNA.pucat,
                  label: (b) => persen(b.anggota),
                  tebal: () => false,
                },
                {
                  kunci: 'pinjaman',
                  warna: (b) => (b.tinggi ? WARNA.gelap : WARNA.abuTua),
                  label: (b) => persen(b.pinjaman),
                },
              ]}
            />
          </>
        );
      }}
    </KartuAnalitik>
  );
}
