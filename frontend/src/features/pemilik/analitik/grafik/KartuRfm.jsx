import { Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen, waktuBatas } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

const pasifTinggi = (d) => d.segmen.find((s) => s.segmen === 'Pasif Bernilai Tinggi')?.anggota ?? 0;

/**
 * Segmen anggota RFM. Kedua segmen bernilai tinggi (Aktif dan Pasif) ditandai gelap,
 * lalu saran diarahkan ke segmen Pasif Bernilai Tinggi. Tombol "Lihat daftar" membuka daftar
 * anggota (bawaan segmen Pasif Bernilai Tinggi, jadi jumlah di tombol = segmen itu).
 */
export function KartuRfm({ hasil, onLihatDaftar, className }) {
  return (
    <KartuAnalitik
      judul="Segmen Anggota RFM"
      keterangan={(d) =>
        `${angka(d.anggota)} anggota, riwayat gadai sampai ${waktuBatas(d.periode)}`
      }
      saran={catatan.rfm}
      aksi={(d) =>
        d.anggota > 0 &&
        onLihatDaftar && (
          <Button variant="outline" className="min-h-9 px-3 text-xs" onClick={onLihatDaftar}>
            <Users className="size-4" aria-hidden /> Lihat daftar ({angka(pasifTinggi(d))})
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
              detail={(b) =>
                b.jumlah
                  ? `${angka(b.jumlah)} anggota · rata-rata ${angka(b.recency, 2)} hari sejak gadai terakhir`
                  : 'Belum ada anggota'
              }
              lebarNama={128}
              tinggiBaris={28}
              kanan={48}
              seri={[
                {
                  kunci: 'anggota',
                  judul: '% anggota',
                  format: (v) => persen(v, 2),
                  warna: () => WARNA.pucat,
                  label: (b) => persen(b.anggota),
                  tebal: () => false,
                },
                {
                  kunci: 'pinjaman',
                  judul: '% total pinjaman',
                  format: (v) => persen(v, 2),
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
