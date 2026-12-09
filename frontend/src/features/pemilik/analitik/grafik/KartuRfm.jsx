import { Button } from '@/components/ui/button';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

const FOKUS = 'Pasif Bernilai Tinggi';
const pasifTinggi = (d) => d.segmen.find((s) => s.segmen === FOKUS)?.anggota ?? 0;

/**
 * Segmen anggota RFM. Segmen Pasif Bernilai Tinggi ditandai hijau dan "Fokus" karena saran
 * diarahkan ke segmen itu. Tombol "Lihat daftar" membuka daftar anggota (bawaan segmen Pasif
 * Bernilai Tinggi, jadi jumlah di tombol = segmen itu).
 */
export function KartuRfm({ hasil, onLihatDaftar, className }) {
  return (
    <KartuAnalitik
      judul="Segmen Anggota RFM"
      keterangan={(d) => `${angka(d.anggota)} anggota`}
      saran={catatan.rfm}
      aksi={(d) =>
        d.anggota > 0 &&
        onLihatDaftar && (
          <Button
            variant="secondary"
            className="min-h-11 rounded-full px-3 text-xs sm:min-h-8"
            onClick={onLihatDaftar}
          >
            Lihat daftar ({angka(pasifTinggi(d))})
          </Button>
        )
      }
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = d.segmen.map((s) => ({
          nama: s.segmen,
          anggota: s.persen_anggota,
          pinjaman: s.persen_pinjaman,
          jumlah: s.anggota,
          recency: s.rata_recency,
          fokus: s.segmen === FOKUS,
        }));
        return (
          <>
            <Legenda
              className="mb-3"
              butir={[
                { label: '% anggota', warna: WARNA.abu },
                { label: '% total pinjaman', warna: WARNA.gelap },
              ]}
            />
            <BatangH
              data={data}
              detail={(b) =>
                b.jumlah
                  ? `${angka(b.jumlah)} anggota · rata-rata ${angka(b.recency, 2)} hari sejak gadai terakhir`
                  : 'Belum ada anggota'
              }
              lencana={(b) => b.fokus && 'Fokus'}
              lebarNama={128}
              lebarNilai={48}
              jarak={16}
              seri={[
                {
                  kunci: 'anggota',
                  judul: '% anggota',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.abu,
                  label: (b) => persen(b.anggota),
                },
                {
                  kunci: 'pinjaman',
                  judul: '% total pinjaman',
                  format: (v) => persen(v, 2),
                  warna: (b) => (b.fokus ? WARNA.baik : WARNA.gelap),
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
