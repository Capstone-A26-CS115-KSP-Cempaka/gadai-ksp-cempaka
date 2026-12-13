import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { warna } from '../verifikasi/gaya';
import { hariSejak, tanggalPanjang, teksLamaHari } from './detail';
import { PER_HALAMAN } from './halaman';
import { Paginasi } from './Paginasi';

const ambilLelang = (params) => api.get('/pemantauan/lelang', { params }).then((r) => r.data);

const KOLOM =
  'lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_148px] lg:items-center lg:gap-4';
const LABEL_HP = 'mb-0.5 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden';
const TOMBOL =
  'inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3.5 text-xs font-semibold whitespace-nowrap lg:w-37 lg:flex-none';

// Judul kolom 3 & 4 per bagian.
const JUDUL = {
  dilelang: ['MASUK LELANG', 'PATOKAN'],
  terjual: ['TANGGAL TERJUAL', 'HASIL PENJUALAN'],
};

/**
 * Tab "Lelang" di Pemantauan (FR-21), dua bagian:
 * - Dilelang: sudah dimasukkan ke lelang, menunggu terjual (paling lama menunggu dulu), dengan
 *   patokan harga (pinjaman + bunga belum dibayar, per hari ini) dan tombol "Tandai terjual".
 * - Terjual: tanggal & hasil penjualan, terjual terbaru dulu.
 * Dibagi per halaman di server (GET /pemantauan/lelang). Halaman & bagian ada di URL (?hal=, ?bagian=);
 * pil Dilelang/Terjual ada di kepala kartu (halaman induk), angkanya dari `onJumlah`.
 * @param {{ bagian: 'dilelang'|'terjual', cari: string, jenis: string,
 *   halaman: number, onHalaman: (n: number) => void, onJumlah: (j: { dilelang, terjual }) => void,
 *   onDetail: (t: object) => void, onTerjual: (t: object) => void, segar: number, kosong: any }} props
 *   `kosong` = isi saat tidak ada data (pesan + tombol hapus filter dari halaman induk);
 *   `segar` berubah → muat ulang (mis. setelah menandai terjual).
 */
export function DaftarLelang({
  bagian,
  cari,
  jenis,
  halaman,
  onHalaman,
  onJumlah,
  onDetail,
  onTerjual,
  segar,
  kosong,
}) {
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const kunci = `${bagian}|${cari}|${jenis}|${halaman}|${segar}`;

  useEffect(() => {
    let usang = false;
    const k = `${bagian}|${cari}|${jenis}|${halaman}|${segar}`;
    ambilLelang({
      status: bagian,
      cari: cari || undefined,
      jenis_barang_id: jenis || undefined,
      page: halaman,
      limit: PER_HALAMAN,
    }).then(
      (d) => {
        if (usang) return;
        setHasil({ kunci: k, d });
        onJumlah(d.meta.jumlah);
      },
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [bagian, cari, jenis, halaman, segar, onJumlah]);

  const kini = hasil?.kunci === kunci ? hasil : null;
  // ?hal= melewati halaman terakhir (mis. setelah menandai terjual) → pindah ke halaman terakhir.
  const halamanTerakhir = kini?.d?.meta.total_halaman;
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) onHalaman(halamanTerakhir);
  }, [halaman, halamanTerakhir, onHalaman]);

  return (
    <Isi
      kini={kini}
      bagian={bagian}
      halaman={halaman}
      onHalaman={onHalaman}
      onDetail={onDetail}
      onTerjual={onTerjual}
      kosong={kosong}
    />
  );
}

/** Tabel satu bagian (atau kerangka memuat / galat / kosong). */
function Isi({ kini, bagian, halaman, onHalaman, onDetail, onTerjual, kosong }) {
  if (kini?.galat) return <Alert variant="error">{kini.galat}</Alert>;
  if (!kini)
    return (
      <ul className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex animate-pulse items-center gap-4 px-4 py-4">
            <span className="h-4 w-24 rounded-full bg-[#f2f4f7]" />
            <span className="h-4 flex-1 rounded-full bg-[#f2f4f7]" />
            <span className="h-8 w-24 rounded-full bg-[#f2f4f7]" />
          </li>
        ))}
      </ul>
    );

  const { data, meta } = kini.d;
  // Halaman di luar batas: tunggu pindah ke halaman terakhir, jangan tampilkan "kosong".
  if (data.length === 0) return halaman > meta.total_halaman ? null : kosong;
  const dilelang = bagian === 'dilelang';
  const [judul3, judul4] = JUDUL[bagian];
  const hariIni = hariIniWib();
  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
        <div
          className={cn(
            KOLOM,
            'hidden h-10 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085]',
          )}
          aria-hidden
        >
          <span>GADAI</span>
          <span>ANGGOTA</span>
          <span>{judul3}</span>
          <span>{judul4}</span>
          <span />
        </div>
        <ul className="divide-y divide-[#e4e7ec]">
          {data.map((t) => {
            const uang = dilelang ? t.kewajiban : t.hasil_lelang;
            return (
              <li key={t.kode} className="px-4 py-3 hover:bg-[#fafbfa]">
                <div className={cn(KOLOM, 'grid grid-cols-2 gap-x-4 gap-y-3')}>
                  <div className="col-span-2 flex min-w-0 flex-col items-start gap-0.5 lg:col-span-1">
                    <button
                      type="button"
                      onClick={() => onDetail(t)}
                      aria-label={`Lihat detail ${t.kode}`}
                      className="-my-1 inline-flex min-h-8 items-center text-left text-sm font-semibold text-[#0b5d2a] hover:underline"
                    >
                      {t.kode}
                    </button>
                    <p className="max-w-full truncate text-xs text-[#667085]" title={t.nama_barang}>
                      {t.nama_barang}
                    </p>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <p className="truncate text-sm font-medium text-[#101828]">{t.anggota.nama}</p>
                    <p className="text-xs text-[#667085]">
                      {t.anggota.kode_anggota ?? '-'}, pinjaman {formatRupiah(t.pinjaman)}
                    </p>
                  </div>
                  <div>
                    <p className={LABEL_HP}>{judul3}</p>
                    <p className="text-sm text-[#101828]">
                      {tanggalPanjang(dilelang ? t.tanggal_masuk_lelang : t.tanggal_lelang)}
                    </p>
                    {dilelang && (
                      <p className="text-xs text-[#667085]">
                        {teksLamaHari(hariSejak(t.tanggal_masuk_lelang, hariIni))}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className={LABEL_HP}>{judul4}</p>
                    <p className="text-sm font-semibold text-[#101828] tabular-nums">
                      {uang == null ? '-' : formatRupiah(uang)}
                    </p>
                    {/* Patokan = pinjaman + bunga belum dibayar; hanya gambaran, boleh terjual di bawahnya. */}
                    {dilelang && uang != null && uang > t.pinjaman && (
                      <p className="text-xs text-[#667085]">
                        + bunga {formatRupiah(uang - t.pinjaman)}
                      </p>
                    )}
                  </div>
                  <div className="col-span-2 flex items-center lg:col-span-1 lg:justify-end">
                    {dilelang ? (
                      <button
                        type="button"
                        onClick={() => onTerjual(t)}
                        aria-label={`Tandai ${t.kode} terjual`}
                        className={cn(warna.lime, TOMBOL)}
                      >
                        Tandai terjual
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDetail(t)}
                        className={cn(warna.lime, TOMBOL)}
                      >
                        Lihat detail
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <Paginasi
        halaman={Math.min(halaman, meta.total_halaman)}
        jumlah={meta.total}
        onGanti={onHalaman}
        label={dilelang ? 'Halaman barang dilelang' : 'Halaman barang terjual'}
      />
    </>
  );
}
