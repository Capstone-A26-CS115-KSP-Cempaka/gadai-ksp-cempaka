import { useState } from 'react';
import { HandCoins, Info, Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Ringkasan } from '@/features/anggota/Alur';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur, NotaHasil, TombolLanjut } from '../alur';
import { PilihTanggal } from '../PilihTanggal';
import { hariSejak } from './detail';
import { pill, warna } from '../verifikasi/gaya';

const tandaiTerjual = (kode, body) =>
  api.post(`/transaksi/${kode}/lelang`, body).then((r) => r.data.data);

const LANGKAH = ['Isi hasil penjualan', 'Cek & simpan'];
const lapisKartu = 'mx-auto w-full max-w-155 space-y-4 rounded-3xl bg-white p-5 sm:p-6';
const kolom =
  'min-h-12 w-full rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3.5 text-base outline-none focus:border-[#059638] sm:text-sm';

/** Teks selisih hasil penjualan vs patokan = pinjaman + bunga (FR-21). */
const teksSelisih = (selisih) =>
  selisih > 0
    ? `Kelebihan ${formatRupiah(selisih)} menjadi keuntungan koperasi.`
    : selisih < 0
      ? `Kurang ${formatRupiah(-selisih)} dari patokan.`
      : 'Hasil penjualan sama dengan patokan.';

/**
 * FR-21 langkah 2 · Tandai barang yang dilelang sudah terjual. Figma S-32 (isi hasil) → S-32b
 * (cek & simpan) → nota rincian dari back-end. Patokan & selisih dihitung server per tanggal
 * terjual saat disimpan, jadi baru tampil di nota. Tanggal hanya bisa dipilih sejak masuk lelang.
 * @param {{ t: object, onTutup: () => void, onSelesai: () => void }} props
 *   t = baris tab Lelang (status dilelang, tanggal_masuk_lelang, patokan hari ini di `kewajiban`).
 */
export function AlurLelang({ t, onTutup, onSelesai }) {
  const [langkah, setLangkah] = useState(1);
  const [tanggal, setTanggal] = useState(hariIniWib);
  // Pilihan tanggal: hari ini mundur sampai tanggal masuk lelang (paling banyak 60 hari).
  const jumlahHari = Math.min(60, hariSejak(t.tanggal_masuk_lelang, hariIniWib()) + 1);
  const [hasil, setHasil] = useState(0);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [rincian, setRincian] = useState(null);

  async function simpan() {
    setProses(true);
    setGalat('');
    try {
      setRincian(await tandaiTerjual(t.kode, { tanggal_lelang: tanggal, hasil_lelang: hasil }));
    } catch (err) {
      setGalat(err.details?.[0]?.message ?? err.message);
    } finally {
      setProses(false);
    }
  }

  if (langkah === 1)
    return (
      <div className="space-y-4">
        <KepalaAlur label="Pemantauan" onKembali={onTutup} langkah={LANGKAH} aktif={1} />
        <section className={lapisKartu}>
          <h2 className="font-heading text-xl font-bold text-[#101828]">Isi hasil penjualan</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="block text-sm font-semibold text-[#101828]">Tanggal terjual</span>
              <PilihTanggal
                value={tanggal}
                onChange={setTanggal}
                hari={jumlahHari}
                label="Tanggal terjual"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="block text-sm font-semibold text-[#101828]">
                Hasil penjualan, Rp
              </span>
              <input
                inputMode="numeric"
                autoComplete="off"
                value={hasil ? formatRupiah(hasil) : ''}
                onChange={(e) => setHasil(Number(e.target.value.replace(/\D/g, '')) || 0)}
                placeholder="Rp 0"
                className={cn(kolom, 'font-semibold')}
              />
            </label>
          </div>
          <div className="flex justify-end gap-2.5 max-sm:flex-col">
            <button
              type="button"
              onClick={onTutup}
              className={cn(pill, warna.soft, 'max-sm:hidden')}
            >
              Batal
            </button>
            <TombolLanjut disabled={!tanggal || !(hasil > 0)} onClick={() => setLangkah(2)} />
          </div>
        </section>
      </div>
    );

  return (
    <div className="space-y-4">
      <KepalaAlur label="Kembali" onKembali={() => setLangkah(1)} langkah={LANGKAH} aktif={2} />
      <section className={lapisKartu}>
        <h2 className="font-heading text-xl font-bold text-[#101828]">Tandai {t.kode} terjual?</h2>
        <Ringkasan
          baris={[
            ['Tanggal terjual', formatTanggal(tanggal)],
            ['Hasil penjualan', formatRupiah(hasil), 'font-semibold'],
            ['Pokok pinjaman', formatRupiah(t.pinjaman)],
            t.tanggal_masuk_lelang && ['Masuk lelang', formatTanggal(t.tanggal_masuk_lelang)],
          ].filter(Boolean)}
        />
        <p className="flex items-start gap-2.5 rounded-xl bg-[#fef4e2] px-3.5 py-3 text-sm text-[#101828]">
          <Info className="mt-0.5 size-4 shrink-0 text-[#b45309]" aria-hidden />
          Status menjadi Terjual. Patokan (pinjaman + bunga) dan selisihnya dihitung sistem per
          tanggal terjual saat disimpan.
        </p>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex justify-end gap-2.5 max-sm:flex-col">
          <button
            type="button"
            onClick={() => setLangkah(1)}
            disabled={proses}
            className={cn(pill, warna.soft, 'max-sm:hidden')}
          >
            Kembali
          </button>
          <button
            type="button"
            onClick={simpan}
            disabled={proses}
            className={cn(pill, warna.gelap, 'max-sm:h-12')}
          >
            {proses ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <HandCoins className="size-4" aria-hidden />
            )}
            Tandai terjual
          </button>
        </div>
      </section>

      {rincian && (
        <NotaHasil
          judul={`${t.kode} terjual`}
          sub={teksSelisih(rincian.selisih)}
          baris={[
            ['Tanggal terjual', formatTanggal(rincian.tanggal_lelang)],
            ['Hasil penjualan', formatRupiah(rincian.hasil_lelang), 'font-semibold'],
            ['Pokok pinjaman', formatRupiah(rincian.pokok)],
            [
              `Bunga tertunggak (${rincian.bulan_tertunggak} bln)`,
              formatRupiah(rincian.bunga_tertunggak),
            ],
            ['Patokan (pinjaman + bunga)', formatRupiah(rincian.kewajiban), 'font-semibold'],
            [
              rincian.selisih < 0 ? 'Kekurangan' : 'Kelebihan',
              formatRupiah(Math.abs(rincian.selisih)),
              rincian.selisih < 0 ? 'text-[#dc2626]' : 'text-[#059638]',
            ],
          ]}
          aksi={
            <button type="button" onClick={onSelesai} className={cn(pill, warna.lime, 'w-full')}>
              Kembali ke pemantauan
            </button>
          }
        />
      )}
    </div>
  );
}
