import { useState } from 'react';
import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { angka, persen, rentangBulan } from '../format';
import { BatangH } from './Batang';
import { WARNA } from './gaya';

const SERI_LELANG = { judul: 'Dilelang', format: (v) => persen(v, 2) };
const detailLelang = (b) => `${angka(b.dilelang)} dari ${angka(b.selesai)} gadai selesai`;

const OPSI = [
  ['jenis', 'Per jenis'],
  ['pinjaman', 'Per pinjaman'],
];

/** Per jenis: maksimal empat teratas di atas rata-rata lelang merah, yang terendah hijau. */
function PerJenis({ d }) {
  const akhir = d.per_jenis.length - 1;
  const warna = (b) => {
    if (b.i < 4 && b.nilai > d.persen_dilelang) return WARNA.jelek;
    if (b.i === akhir && b.nilai < d.persen_dilelang) return WARNA.baik;
    return WARNA.abu;
  };
  const data = d.per_jenis.map((j, i) => ({
    nama: j.jenis_barang,
    nilai: j.persen_dilelang,
    dilelang: j.dilelang,
    selesai: j.selesai,
    i,
  }));
  data.forEach((b) => (b.redup = warna(b) === WARNA.abu));
  return (
    <BatangH
      data={data}
      tinggiBaris={21}
      kanan={44}
      seri={[{ kunci: 'nilai', ...SERI_LELANG, warna, label: (b) => !b.redup && persen(b.nilai) }]}
      detail={detailLelang}
    />
  );
}

/** Per besar pinjaman: kelompok dengan persen lelang tertinggi merah. */
function PerPinjaman({ d }) {
  const maks = Math.max(...d.per_kelompok.map((k) => k.persen_dilelang ?? 0));
  const data = d.per_kelompok.map((k) => ({
    nama: k.kelompok.replace(' juta', ' jt'),
    judulTooltip: `Pinjaman ${k.kelompok}`,
    nilai: k.persen_dilelang,
    dilelang: k.dilelang,
    selesai: k.selesai,
    tertinggi: maks > 0 && k.persen_dilelang === maks,
  }));
  data.forEach((b) => (b.redup = !b.tertinggi));
  return (
    <>
      <BatangH
        data={data}
        tinggiBaris={36}
        kanan={44}
        seri={[
          {
            kunci: 'nilai',
            ...SERI_LELANG,
            warna: (b) => (b.tertinggi ? WARNA.jelek : WARNA.abu),
            label: (b) => persen(b.nilai),
            tebal: (b) => b.tertinggi,
          },
        ]}
        detail={detailLelang}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Gadai selesai per kelompok: {data.map((b) => `${b.nama} ${angka(b.selesai)}`).join(' · ')}
      </p>
    </>
  );
}

/** BQ-05: persentase gadai selesai yang berakhir lelang, per jenis barang atau besar pinjaman. */
export function KartuPenyelesaian({ hasil, className }) {
  const [tampilan, setTampilan] = useState('jenis');
  return (
    <KartuAnalitik
      judul="Gadai Selesai Dilelang"
      keterangan={(d) =>
        `${angka(d.selesai)} gadai selesai, ${rentangBulan(d.periode.dari, d.periode.sampai)} · rata-rata lelang ${persen(d.persen_dilelang)}`
      }
      pilihan={{ nilai: tampilan, opsi: OPSI, onUbah: setTampilan }}
      saran={(d) => catatan.penyelesaian(d, tampilan)}
      hasil={hasil}
      className={className}
    >
      {(d) => (tampilan === 'jenis' ? <PerJenis d={d} /> : <PerPinjaman d={d} />)}
    </KartuAnalitik>
  );
}
