import { useState } from 'react';
import { Gem, Info, Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Ringkasan } from '@/features/anggota/Alur';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur, NotaHasil, TombolLanjut } from '../alur';
import { PilihTanggal } from '../PilihTanggal';
import { pill, warna } from '../verifikasi/gaya';

const tandaiLelang = (kode, body) =>
  api.post(`/transaksi/${kode}/lelang`, body).then((r) => r.data.data);

const LANGKAH = ['Isi hasil lelang', 'Cek & simpan'];
const lapisKartu = 'mx-auto w-full max-w-155 space-y-4 rounded-3xl bg-white p-5 sm:p-6';
const kolom =
  'min-h-12 w-full rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3.5 text-base outline-none focus:border-[#059638] sm:text-sm';

/** Teks selisih hasil lelang vs kewajiban (FR-21). */
const teksSelisih = (selisih) =>
  selisih > 0
    ? `Kelebihan ${formatRupiah(selisih)} dikembalikan ke anggota.`
    : selisih < 0
      ? `Kekurangan ${formatRupiah(-selisih)} dari kewajiban anggota.`
      : 'Hasil lelang tepat menutup kewajiban anggota.';

/**
 * FR-21 · Figma S-32 (isi hasil lelang) → S-32b (cek & simpan) → nota rincian dari back-end.
 * Kewajiban & selisih dihitung server saat disimpan, jadi baru tampil di nota.
 * @param {{ t: object, onTutup: () => void, onSelesai: () => void }} props
 */
export function AlurLelang({ t, onTutup, onSelesai }) {
  const [langkah, setLangkah] = useState(1);
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [hasil, setHasil] = useState(0);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [rincian, setRincian] = useState(null);

  async function simpan() {
    setProses(true);
    setGalat('');
    try {
      setRincian(await tandaiLelang(t.kode, { tanggal_lelang: tanggal, hasil_lelang: hasil }));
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
          <h2 className="font-heading text-xl font-bold text-[#101828]">Isi hasil lelang</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="block text-sm font-semibold text-[#101828]">Tanggal lelang</span>
              <PilihTanggal value={tanggal} onChange={setTanggal} className={kolom} />
            </label>
            <label className="block space-y-1.5">
              <span className="block text-sm font-semibold text-[#101828]">Hasil lelang, Rp</span>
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
        <h2 className="font-heading text-xl font-bold text-[#101828]">Tandai {t.kode} dilelang?</h2>
        <Ringkasan
          baris={[
            ['Tanggal lelang', formatTanggal(tanggal)],
            ['Hasil lelang', formatRupiah(hasil), 'font-semibold'],
            ['Pokok pinjaman', formatRupiah(t.pinjaman)],
            ['Bunga tertunggak', `${t.bulan_tertunggak} bulan`],
          ]}
        />
        <p className="flex items-start gap-2.5 rounded-xl bg-[#fef4e2] px-3.5 py-3 text-sm text-[#101828]">
          <Info className="mt-0.5 size-4 shrink-0 text-[#b45309]" aria-hidden />
          Status menjadi Dilelang dan tidak bisa dibayar atau ditebus lagi. Kewajiban dan selisih
          dihitung sistem saat disimpan.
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
              <Gem className="size-4" aria-hidden />
            )}
            Tandai dilelang
          </button>
        </div>
      </section>

      {rincian && (
        <NotaHasil
          judul={`${t.kode} dilelang`}
          sub={teksSelisih(rincian.selisih)}
          baris={[
            ['Tanggal lelang', formatTanggal(rincian.tanggal_lelang)],
            ['Hasil lelang', formatRupiah(rincian.hasil_lelang), 'font-semibold'],
            ['Pokok pinjaman', formatRupiah(rincian.pokok)],
            [
              `Bunga tertunggak (${rincian.bulan_tertunggak} bln)`,
              formatRupiah(rincian.bunga_tertunggak),
            ],
            ['Kewajiban anggota', formatRupiah(rincian.kewajiban), 'font-semibold'],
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
