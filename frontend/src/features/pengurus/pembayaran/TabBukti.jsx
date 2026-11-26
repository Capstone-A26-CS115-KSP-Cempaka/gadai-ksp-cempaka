import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, warna } from '../verifikasi/gaya';
import { ambilBukti, ambilTransaksi } from './api';
import { KartuBukti } from './KartuBukti';
import { barisBayar, barisTebus } from './kuitansi';
import { PratinjauKuitansi } from './KuitansiDokumen';

/**
 * Tab "Bukti menunggu" (FR-48): verifikasi bukti transfer terpisah dari formulir tunai.
 * Bagian Menunggu = daftar + detail terima/tolak; bagian Riwayat = bukti yang sudah diproses.
 * Penanggung jawab: Daniel.
 */

const memuat = (
  <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />
);
const jenis = (b) => (b.jenis === 'tebus' ? 'Tebus' : 'Bunga');
const kosong = (teks) => <p className={cn(kartu, 'text-center text-sm text-[#667085]')}>{teks}</p>;
const urutBaru = (a, b) => (b.diverifikasi_pada ?? '').localeCompare(a.diverifikasi_pada ?? '');

/**
 * @param {{ kode?: string, menunggu: { d?: object[], galat?: string } | null,
 *   onBerubah: () => void }} props
 *   kode = transaksi GD yang dibuka: daftar & riwayat hanya bukti GD itu (bisa dibuka semua);
 *   tanpa kode = antrean semua bukti. menunggu dimuat halaman; onBerubah = muat ulang.
 */
export function TabBukti({ kode, menunggu, onBerubah }) {
  const [semua, setSemua] = useState(false);
  const [bagian, setBagian] = useState('menunggu');
  const [pilihId, setPilihId] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [riwayat, setRiwayat] = useState(null);

  useEffect(() => {
    if (bagian !== 'riwayat') return undefined;
    let usang = false;
    Promise.all([ambilBukti('diterima'), ambilBukti('ditolak')]).then(
      ([a, b]) => !usang && setRiwayat({ d: [...a, ...b].sort(urutBaru) }),
      (e) => !usang && setRiwayat({ galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [bagian]);

  const saring = Boolean(kode) && !semua;
  const milik = (x) => !saring || x.transaksi.kode === kode;
  const daftar = (menunggu?.d ?? []).filter(milik);
  const riwayatKu = riwayat?.d?.filter(milik);
  const b = daftar.find((x) => x.id === pilihId) ?? daftar[0];

  const selesai = async (r) => {
    const kodeGd = b.transaksi.kode;
    onBerubah();
    if (r.status === 'ditolak') {
      setHasil({
        pesan: `Bukti ${r.kode} ditolak. Anggota mendapat notifikasi beserta alasannya.`,
      });
      return;
    }
    const pesan =
      r.jenis === 'bunga'
        ? `Bukti ${r.kode} diterima. Bunga ${kodeGd} tercatat, kuitansi ${r.hasil.kuitansi}.`
        : `Bukti ${r.kode} diterima. ${kodeGd} sudah ditebus.`;
    setHasil({ pesan, memuat: true });
    try {
      const t = await ambilTransaksi(kodeGd);
      const p = t.pembayaran.find((x) => x.kuitansi === r.hasil.kuitansi);
      setHasil({
        pesan,
        isi: r.jenis === 'bunga' ? p && barisBayar(t, p) : barisTebus(t, r.hasil),
      });
    } catch {
      setHasil({ pesan }); // kuitansi tetap bisa dibuka di tab Riwayat transaksinya
    }
  };

  return (
    <div className="space-y-4">
      {kode && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[#101828]">
            {saring ? `Bukti transfer ${kode}` : 'Semua bukti transfer'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSemua(saring);
              setPilihId(null);
              setHasil(null);
            }}
            className="min-h-11 px-2 text-sm font-semibold text-[#059638] underline"
          >
            {saring ? 'Lihat semua bukti' : `Hanya ${kode}`}
          </button>
        </div>
      )}
      <div role="tablist" aria-label="Bukti transfer" className="flex gap-2">
        {[
          ['menunggu', `Menunggu (${daftar.length})`],
          ['riwayat', 'Riwayat'],
        ].map(([nilai, teks]) => (
          <button
            key={nilai}
            role="tab"
            aria-selected={bagian === nilai}
            onClick={() => setBagian(nilai)}
            className={cn(
              'min-h-11 rounded-full px-4 text-sm font-semibold',
              bagian === nilai ? warna.gelap : 'bg-white text-[#667085]',
            )}
          >
            {teks}
          </button>
        ))}
      </div>

      {hasil && (
        <div className="space-y-3">
          <Alert variant="success">{hasil.pesan}</Alert>
          {hasil.memuat && memuat}
          {hasil.isi && <PratinjauKuitansi isi={hasil.isi} />}
        </div>
      )}

      {bagian === 'menunggu' &&
        (!menunggu ? (
          <div className={kartu}>{memuat}</div>
        ) : menunggu.galat ? (
          <Alert variant="error">{menunggu.galat}</Alert>
        ) : !b ? (
          kosong(
            saring
              ? `Tidak ada bukti transfer ${kode} yang menunggu verifikasi.`
              : 'Tidak ada bukti transfer yang menunggu verifikasi.',
          )
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <ul
              className={cn(kartu, 'space-y-2.5 lg:w-90 lg:shrink-0')}
              aria-label="Bukti menunggu"
            >
              {daftar.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPilihId(x.id);
                      setHasil(null);
                    }}
                    aria-current={x.id === b.id}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2.5 rounded-2xl border-[1.5px] p-2.5 text-left text-xs leading-4',
                      x.id === b.id
                        ? 'border-[#059638] bg-[#e7f6ec]'
                        : 'border-transparent bg-[#f5f7f6] hover:bg-[#eceeed]',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[#101828]">
                        {x.kode} · {jenis(x)}
                      </span>
                      <span className="block truncate text-[#667085]">
                        {x.transaksi.kode} · {x.transaksi.anggota}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 font-semibold text-[#101828]">
                      {formatRupiah(x.nominal_transfer)}
                      {x.cocok ? (
                        <CircleCheck
                          className="size-4 text-[#067647]"
                          aria-label="Nominal sesuai"
                        />
                      ) : (
                        <CircleAlert
                          className="size-4 text-[#dc2626]"
                          aria-label="Nominal tidak sesuai"
                        />
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-semibold text-[#101828]">
                {b.transaksi.kode} · {b.transaksi.nama_barang} · {b.transaksi.anggota}
              </p>
              <KartuBukti key={b.id} b={b} onSelesai={selesai} />
            </div>
          </div>
        ))}

      {bagian === 'riwayat' &&
        (!riwayat ? (
          <div className={kartu}>{memuat}</div>
        ) : riwayat.galat ? (
          <Alert variant="error">{riwayat.galat}</Alert>
        ) : riwayatKu.length === 0 ? (
          kosong(
            saring
              ? `Belum ada bukti ${kode} yang diverifikasi.`
              : 'Belum ada bukti yang diverifikasi.',
          )
        ) : (
          <ul className={cn(kartu, 'space-y-2.5')} aria-label="Riwayat verifikasi bukti">
            {riwayatKu.map((x) => (
              <li key={x.id} className="rounded-2xl bg-[#f5f7f6] p-3 text-xs leading-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[#101828]">
                    {x.kode} · {jenis(x)} · {formatRupiah(x.nominal_transfer)}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 font-semibold',
                      x.status === 'diterima'
                        ? 'bg-[#e7f6ec] text-[#067647]'
                        : 'bg-[#fee4e2] text-[#b42318]',
                    )}
                  >
                    {x.status === 'diterima' ? 'Diterima' : 'Ditolak'}
                  </span>
                </div>
                <p className="text-[#667085]">
                  {x.transaksi.kode} · {x.transaksi.anggota} · diverifikasi{' '}
                  {x.diverifikasi_pada ? formatTanggalJam(x.diverifikasi_pada) : '-'}
                </p>
                {x.alasan_tolak && <p className="text-[#b42318]">Alasan: {x.alasan_tolak}</p>}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
