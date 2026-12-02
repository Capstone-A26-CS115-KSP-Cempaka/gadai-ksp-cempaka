import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

/** Batang teratas (maks. `n`) merah, terendah hijau, sisanya abu; tanpa sorotan bila semua sama. */
function pewarna(data, kunci, n) {
  const urut = [...new Set(data.map((b) => b[kunci] ?? 0))].sort((a, b) => b - a);
  if (urut.length < 2) return () => WARNA.abu;
  const ambang = urut[Math.min(n, urut.length - 1) - 1];
  const terendah = urut.at(-1);
  return (b) => {
    const v = b[kunci] ?? 0;
    if (v === terendah) return WARNA.baik;
    return v >= ambang ? WARNA.jelek : WARNA.abu;
  };
}

/**
 * Tunggakan dan lelang per kecamatan (minimal 10 anggota), urutan dari API.
 * Tiga kecamatan dengan tunggakan tertinggi dan dua dengan lelang tertinggi ditandai merah,
 * sesuai saran yang menyebut dua kecamatan dengan lelang tertinggi.
 */
export function KartuWilayah({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan dan Lelang per Kecamatan"
      keterangan={(d) => `kecamatan ≥ ${d.minimal_anggota} anggota`}
      saran={catatan.wilayah}
      hasil={hasil}
      className={className}
    >
      {(d) => {
        const data = d.kecamatan.map((k) => ({
          nama: k.kecamatan,
          menunggak: k.persen_menunggak,
          dilelang: k.persen_dilelang,
          anggota: k.anggota,
          transaksi: k.transaksi,
        }));
        return (
          <>
            <p className="mb-3 text-xs font-medium text-muted-foreground">
              Batang atas: % menunggak · batang bawah: % dilelang
            </p>
            <BatangH
              data={data}
              detail={(b) => `${angka(b.anggota)} anggota · ${angka(b.transaksi)} transaksi`}
              lebarNama={100}
              seri={[
                {
                  kunci: 'menunggak',
                  judul: 'Menunggak',
                  format: (v) => persen(v, 2),
                  warna: pewarna(data, 'menunggak', 3),
                  label: (b) => persen(b.menunggak),
                },
                {
                  kunci: 'dilelang',
                  judul: 'Dilelang',
                  format: (v) => persen(v, 2),
                  warna: pewarna(data, 'dilelang', 2),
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
