import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';
import { ambilKuitansi, batalkanKuitansi, kunciBaru } from './api';
import { ModalAlasan, muat } from './bagian';
import { isiKuitansi } from './kuitansi';
import { PratinjauKuitansi } from './KuitansiDokumen';

/**
 * Tab Riwayat & kuitansi (Figma 91-2657): surat gadai, bayar bunga, penebusan; pratinjau + cetak.
 * Pembatalan hanya dari sini, di hari pencatatan, alasan wajib; status jadi Batal (tidak dihapus).
 * Penanggung jawab: Daniel.
 */

const JENIS = [
  ['semua', 'Semua'],
  ['surat', 'Surat gadai'],
  ['bayar', 'Bayar'],
  ['tebus', 'Tebus'],
];
const LABEL = {
  surat: ['Surat', 'Surat'],
  bayar: ['Bunga', 'Bayar'],
  tebus: ['Penebusan', 'Tebus'],
};
const kunciItem = (k) => `${k.jenis}-${k.id ?? k.transaksi}`;

export function TabRiwayat() {
  const [params, setParams] = useSearchParams();
  const [jenis, setJenis] = useState('semua');
  const [cari, setCari] = useState(params.get('cari') ?? '');
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');
  const [pilih, setPilih] = useState(null);
  const [batal, setBatal] = useState(false);
  const [info, setInfo] = useState('');

  const muatUlang = useCallback(() => {
    ambilKuitansi({ jenis, cari: cari.trim() || undefined }).then(
      (d) => {
        setData(d);
        setGalat('');
      },
      (e) => setGalat(e.message),
    );
  }, [jenis, cari]);
  useEffect(() => {
    const t = setTimeout(muatUlang, 300);
    return () => clearTimeout(t);
  }, [muatUlang]);

  // Tanpa pilihan, tampilkan yang teratas (dari "Salah catat?": kuitansi yang dicari).
  const k = data?.find((x) => kunciItem(x) === pilih) ?? data?.[0];
  const ubahCari = (v) => {
    setCari(v);
    setPilih(null);
    setParams(v ? { tab: 'riwayat', cari: v } : { tab: 'riwayat' }, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Jenis dokumen"
        >
          {JENIS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={jenis === v}
              onClick={() => {
                setJenis(v);
                setPilih(null);
              }}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold',
                jenis === v ? warna.gelap : 'bg-white text-[#667085]',
              )}
            >
              {l}
            </button>
          ))}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-full bg-white pl-3.5 sm:w-64">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari kode atau kuitansi</span>
          <input
            type="search"
            value={cari}
            onChange={(e) => ubahCari(e.target.value)}
            placeholder="Cari kode / kuitansi / nama"
            className="min-w-0 flex-1 bg-transparent pr-3.5 text-base outline-none placeholder:text-[#667085] sm:text-sm"
          />
        </label>
      </div>
      {info && <Alert variant="success">{info}</Alert>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Daftar dokumen" className="space-y-2 rounded-3xl bg-white p-4">
          {galat && <Alert variant="error">{galat}</Alert>}
          {!data && !galat && muat}
          {data?.length === 0 && (
            <p className="py-6 text-center text-sm text-[#667085]">Belum ada dokumen.</p>
          )}
          <ul className="space-y-2">
            {data?.map((x) => {
              const aktif = x === k;
              const batalX = x.status === 'batal';
              return (
                <li key={kunciItem(x)}>
                  <button
                    type="button"
                    onClick={() => setPilih(kunciItem(x))}
                    aria-current={aktif || undefined}
                    className={cn(
                      'flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 text-left',
                      aktif ? 'border-[#059638] bg-[#e7f6ec]' : 'border-transparent bg-[#f5f7f6]',
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#059638]">
                      <FileText className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#101828]">
                        {x.nomor ?? x.transaksi}
                      </span>
                      <span className="block truncate text-xs text-[#667085]">
                        {LABEL[x.jenis][0]} · {x.anggota.nama}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-sm font-semibold text-[#101828]">
                        {formatRupiah(x.nominal)}
                      </span>
                      <span
                        className={cn(
                          'block text-xs font-semibold',
                          batalX ? 'text-[#dc2626]' : 'text-[#1849a9]',
                        )}
                      >
                        {batalX ? 'Batal' : LABEL[x.jenis][1]}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        {k && (
          <div className="flex flex-col gap-3">
            <PratinjauKuitansi isi={isiKuitansi(k)} />
            {k.bisa_batal && (
              <button
                type="button"
                onClick={() => setBatal(true)}
                className={cn(pill, warna.soft, 'self-center text-[#dc2626]')}
              >
                Batalkan {k.jenis === 'tebus' ? 'penebusan' : 'pembayaran'} ini
              </button>
            )}
            {!k.bisa_batal && k.jenis !== 'surat' && k.status !== 'batal' && (
              <p className="text-center text-xs text-[#667085]">
                Pembatalan hanya bisa di hari yang sama dengan pencatatan.
              </p>
            )}
          </div>
        )}
      </div>
      {batal && k && (
        <ModalAlasan
          judul={`Batalkan ${k.nomor}`}
          keterangan={`${k.anggota.nama} · ${formatRupiah(k.nominal)}. Status jadi Batal (tidak dihapus); ${
            k.jenis === 'tebus'
              ? 'transaksi kembali Gadai Aktif.'
              : 'bulan yang dibayar dan jatuh tempo dikembalikan.'
          }`}
          tombol="Batalkan"
          onBatal={() => setBatal(false)}
          onKirim={async (alasan) => {
            await batalkanKuitansi(k, alasan, kunciBaru());
            setBatal(false);
            setInfo(`${k.nomor} dibatalkan.`);
            muatUlang();
          }}
        />
      )}
    </div>
  );
}
