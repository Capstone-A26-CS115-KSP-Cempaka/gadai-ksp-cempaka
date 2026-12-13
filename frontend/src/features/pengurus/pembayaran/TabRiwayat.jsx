import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, FileText, Printer, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur } from '../alur';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { pill, warna } from '../verifikasi/gaya';
import { ambilKuitansi, batalkanKuitansi, kunciBaru } from './api';
import { ModalAlasan, muat } from './bagian';
import { cetakElemen, isiKuitansi } from './kuitansi';
import { KuitansiDokumen } from './KuitansiDokumen';

/**
 * Tab Riwayat & kuitansi (Figma S-29 daftar, S-30 kuitansi): surat gadai, bayar bunga, penebusan; pratinjau + cetak.
 * Pembatalan hanya dari sini, di hari pencatatan, alasan wajib; status jadi Batal (tidak dihapus).
 * Daftar per halaman dari server, aturannya sama dengan Pemantauan: 20 per halaman, jenis/cari/
 * halaman di URL (?jenis=, ?cari=, ?hal=), mengubah saringan kembali ke halaman 1.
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
  const jenis = JENIS.some(([v]) => v === params.get('jenis')) ? params.get('jenis') : 'semua';
  const cari = params.get('cari') ?? '';
  // Batas atas dari server (meta.total_halaman) baru diketahui setelah dimuat.
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [muatUlang, setMuatUlang] = useState(0);
  const [pilih, setPilih] = useState(null);
  const [batal, setBatal] = useState(false);
  const [info, setInfo] = useState('');
  const [galatCetak, setGalatCetak] = useState('');
  const dokumen = useRef(null);
  const refDaftar = useRef(null);

  const kunci = `${jenis}|${cari}|${halaman}`;
  useEffect(() => {
    let usang = false;
    const k = `${jenis}|${cari}|${halaman}`;
    ambilKuitansi({ jenis, cari: cari || undefined, page: halaman, limit: PER_HALAMAN }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [jenis, cari, halaman, muatUlang]);
  // Saat dimuat ulang setelah pembatalan, daftar lama tetap tampil sampai yang baru datang.
  const kini = hasil?.kunci === kunci ? hasil : null;
  const data = kini?.d?.data;
  const meta = kini?.d?.meta;
  const halamanTerakhir = meta?.total_halaman;
  const muatDaftar = () => setMuatUlang((n) => n + 1);

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setPilih(null);
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir (mis. daftar menyusut) → pindah ke halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, params, setParams]);

  const k = data?.find((x) => kunciItem(x) === pilih);

  // S-30: kuitansi terpilih + panel cetak / salah catat.
  if (k) {
    const isi = isiKuitansi(k);
    const namaAksi = k.jenis === 'tebus' ? 'penebusan' : 'pembayaran';
    return (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex justify-center rounded-3xl bg-[#e9edeb] px-3 py-5 sm:px-6 lg:order-first">
          <KuitansiDokumen ref={dokumen} isi={isi} />
        </div>
        <div className="space-y-4 max-lg:order-first">
          <KepalaAlur label="Riwayat & kuitansi" onKembali={() => setPilih(null)} />
          <section className="space-y-4 rounded-3xl bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-[#0b5d2a]">
                <Printer className="size-4.5" aria-hidden />
              </span>
              <div>
                <h2 className="font-heading font-bold text-[#101828]">
                  {k.jenis === 'surat' ? 'Surat gadai siap dicetak' : 'Kuitansi siap dicetak'}
                </h2>
                <p className="text-xs text-[#667085]">
                  Berikan ke anggota sebagai bukti {k.jenis === 'surat' ? 'gadai' : namaAksi}.
                </p>
              </div>
            </div>
            {galatCetak && <Alert variant="error">{galatCetak}</Alert>}
            <button
              type="button"
              onClick={() =>
                setGalatCetak(
                  cetakElemen(dokumen.current, isi.judul)
                    ? ''
                    : 'Izinkan pop-up untuk mencetak kuitansi.',
                )
              }
              className={cn(pill, warna.lime, 'w-full')}
            >
              <Printer className="size-4" aria-hidden /> Cetak
            </button>
          </section>
          {k.jenis !== 'surat' && k.status !== 'batal' && (
            <section className="space-y-3 rounded-3xl bg-[#fdecec] p-5">
              <div>
                <p className="text-sm font-semibold text-[#b42318]">Salah catat?</p>
                <p className="mt-1 text-xs text-[#101828]">
                  Pembatalan hanya bisa di hari yang sama dengan pencatatan.
                </p>
              </div>
              {k.bisa_batal && (
                <button
                  type="button"
                  onClick={() => setBatal(true)}
                  className={cn(pill, 'bg-white/70 text-[#dc2626] hover:bg-white')}
                >
                  Batalkan {namaAksi} ini
                </button>
              )}
            </section>
          )}
        </div>
        {batal && (
          <ModalAlasan
            judul={`Batalkan ${k.nomor}`}
            keterangan={`${k.anggota.nama}, ${formatRupiah(k.nominal)}. Status jadi Batal (tidak dihapus); ${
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
              setPilih(null);
              muatDaftar();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1"
          role="tablist"
          aria-label="Jenis dokumen"
        >
          {JENIS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={jenis === v}
              onClick={() => jenis !== v && ubah('jenis', v === 'semua' ? '' : v)}
              className={cn(
                'inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold',
                jenis === v ? warna.gelap : 'text-[#667085]',
              )}
            >
              {l}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="flex gap-2 max-sm:order-first sm:ml-auto sm:w-80"
        >
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari kode GD, nomor kuitansi, atau nama anggota</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={50}
              placeholder="Cari kode / kuitansi / nama"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'h-11 px-5')}>
            Cari
          </button>
        </form>
      </div>
      {info && <Alert variant="success">{info}</Alert>}
      <section
        ref={refDaftar}
        aria-label="Daftar dokumen"
        className="scroll-mt-4 space-y-2 rounded-3xl bg-white p-4 sm:p-5"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <div className="py-6">{muat}</div>}
        {data?.length === 0 && halaman <= halamanTerakhir && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <FileText className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {cari ? 'Tidak ada dokumen yang cocok' : 'Belum ada dokumen'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              Surat gadai dan kuitansi akan muncul di sini setelah transaksi dicatat.
            </p>
          </div>
        )}
        <ul className="space-y-2">
          {data?.map((x) => {
            const batalX = x.status === 'batal';
            return (
              <li key={kunciItem(x)}>
                <button
                  type="button"
                  onClick={() => setPilih(kunciItem(x))}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-[#f5f7f6] px-3.5 py-2.5 text-left hover:bg-[#eef1ef]"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0b5d2a]">
                    <FileText className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#101828]">
                      {x.nomor ?? x.transaksi}
                    </span>
                    <span className="block truncate text-xs text-[#667085]">
                      {LABEL[x.jenis][0]}, {x.anggota.nama}
                    </span>
                    {/* HP (Figma MS-29): label jenis di bawah nama, nominal di kanan bawah. */}
                    <span
                      className={cn(
                        'mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold sm:hidden',
                        batalX ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#e8f0fe] text-[#2563eb]',
                      )}
                    >
                      <span className="size-1.5 rounded-full bg-current" aria-hidden />
                      {batalX ? 'Batal' : LABEL[x.jenis][1]}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-[#101828] max-sm:self-end">
                    {formatRupiah(x.nominal)}
                  </span>
                  <span
                    className={cn(
                      'hidden w-20 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex',
                      batalX ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#e8f0fe] text-[#2563eb]',
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {batalX ? 'Batal' : LABEL[x.jenis][1]}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        {data?.length > 0 && (
          <div className="pt-1">
            <Paginasi
              halaman={Math.min(halaman, halamanTerakhir)}
              jumlah={meta.total}
              onGanti={gantiHalaman}
              satuan="dokumen"
              label="Halaman riwayat & kuitansi"
            />
          </div>
        )}
      </section>
    </div>
  );
}
