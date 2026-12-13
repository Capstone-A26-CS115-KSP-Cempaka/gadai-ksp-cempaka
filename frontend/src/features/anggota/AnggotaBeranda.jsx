import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronRight, Plus } from 'lucide-react';
import { ambilProfil } from '@/api/auth';
import { ambilGadaiSaya } from '@/api/gadai';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { Alert } from '@/components/ui/alert';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { lencanaGadai } from './gadai/status';
import { useNotifikasi } from './notifikasi/useNotifikasi';
import { IkonGaris, Spot, ikonJenis } from './Ilustrasi';
import { TeksUtuh } from './TeksUtuh';
import { useJudul } from './useJudul';

/**
 * A04 Beranda Anggota (Figma SA-10): ringkasan gadai, hal yang perlu dilakukan, gadai aktif, aksi cepat.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Semua angka dari API yang sama dengan Gadai Saya & Pengajuan Saya, jadi tidak bisa berbeda.
 */

const HARI_INI = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
// "15 Des 2026": muat di kartu ringkasan selebar setengah layar HP.
const TANGGAL_PENDEK = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const pendek = (d) => TANGGAL_PENDEK.format(new Date(d));

const AKSI = [
  { to: '/anggota/gadai', label: 'Lihat Gadai Saya' },
  { to: '/anggota/ajukan/cek', label: 'Cek barang & estimasi' },
  { to: '/anggota/asisten', label: 'Tanya asisten' },
];

/**
 * Kartu ringkasan dengan Spot 3D 48 px (HP: 40 px, Figma MSA-10); `sorot` = kartu pertama berlatar lime.
 */
function Kartu({ spot, judul, nilai, sub, sorot, kelasNilai }) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-3xl border p-4 max-sm:min-h-38.5 max-sm:p-3.5 sm:p-5',
        sorot
          ? 'border-primary bg-[#f2ffe0] max-sm:border-[1.5px]'
          : 'border-transparent bg-background',
      )}
    >
      <Spot nama={spot} className="max-sm:size-10" />
      <p
        className={cn(
          'mt-2 text-sm text-muted-foreground max-sm:text-xs max-sm:font-medium',
          sorot && 'max-sm:text-foreground',
        )}
      >
        {judul}
      </p>
      <p
        className={cn(
          'mt-0.5 font-heading text-lg leading-6 font-bold whitespace-nowrap max-sm:mt-1 sm:text-xl sm:leading-normal',
          sorot && 'max-sm:text-[#0b5d2a]',
          kelasNilai,
        )}
      >
        {nilai}
      </p>
      <p className="mt-1 text-xs text-muted-foreground max-sm:text-[11px] max-sm:leading-3.5 max-sm:font-medium">
        {sub}
      </p>
    </div>
  );
}

/**
 * Satu baris daftar: ikon garis, judul, keterangan, lalu elemen kanan (tombol/lencana).
 * `tumpuk`: di HP ikon, teks, dan tombol bertumpuk (Figma MSA-10 "Yang perlu Anda lakukan").
 * `bawah`: isi di bawah keterangan (mis. lencana status versi HP).
 */
function Baris({ ikon, judul, sub, children, to, tumpuk, bawah }) {
  const isi = (
    <>
      <IkonGaris ikon={ikon} />
      <span className="min-w-0 flex-1 basis-40 max-sm:basis-auto">
        <span className="block text-sm font-semibold wrap-break-word">{judul}</span>
        <span className="block text-xs text-muted-foreground max-sm:mt-0.5 max-sm:font-medium">
          <TeksUtuh>{sub}</TeksUtuh>
        </span>
        {bawah}
      </span>
    </>
  );
  const kelas = cn(
    'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-muted px-3.5 py-3',
    tumpuk && 'max-sm:flex-col max-sm:items-stretch max-sm:gap-3',
    bawah && 'max-sm:flex-nowrap max-sm:py-2.5',
  );
  return to ? (
    <Link to={to} className={cn(kelas, 'hover:bg-border/60')}>
      {isi}
      {children}
    </Link>
  ) : (
    <div className={kelas}>
      {isi}
      {children}
    </div>
  );
}

const kelasTombolBaris =
  'ml-auto inline-flex min-h-9 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95 max-sm:w-22 max-sm:self-end max-sm:px-3';

export function AnggotaBeranda() {
  const { belumDibaca } = useNotifikasi();
  const [nama, setNama] = useState('');
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [sekarang] = useState(Date.now);
  useJudul(nama ? `Halo, ${nama}` : 'Beranda', HARI_INI.format(sekarang));

  useEffect(() => {
    ambilProfil().then(
      (p) => setNama((p.anggota?.nama_sesuai_ktp ?? p.username).split(/\s+/)[0]),
      () => {},
    );
    Promise.all([ambilGadaiSaya(), ambilPengajuanSaya()]).then(
      ([g, p]) => setData({ gadai: g.transaksi, ambang: g.ambang_hari, pengajuan: p.pengajuan }),
      (err) => setGalat(err.message),
    );
  }, []);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-sm text-muted-foreground">Memuat beranda…</p>;

  const aktif = data.gadai
    .filter((g) => g.status === 'gadai_aktif')
    .sort((a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo));
  const terdekat = aktif[0];
  const sisaPokok = aktif.reduce((n, g) => n + g.pinjaman, 0);
  const bungaBulan = aktif.reduce((n, g) => n + g.bunga_per_bulan, 0);
  const lencanaTerdekat = terdekat && lencanaGadai(terdekat, data.ambang);
  // Yang perlu dilakukan: barang pengajuan Diterima dibawa ke kantor, lalu bunga yang mendekati/lewat jatuh tempo.
  const perluDatang = data.pengajuan.filter((p) => p.status === 'diterima');
  const perluBayar = aktif.filter((g) => lencanaGadai(g, data.ambang).label !== 'Lancar');

  return (
    <div className="space-y-4 max-sm:space-y-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan gadai">
        <Kartu
          sorot
          spot="spot-brankas"
          judul="Gadai aktif"
          nilai={aktif.length}
          sub="di gudang koperasi"
        />
        <Kartu
          spot="spot-kantong-uang"
          judul="Total sisa pokok"
          nilai={formatRupiah(sisaPokok)}
          sub={`dari ${aktif.length} gadai`}
        />
        <Kartu
          spot="spot-kalender"
          judul="Jatuh tempo terdekat"
          nilai={terdekat ? pendek(terdekat.jatuh_tempo) : '-'}
          kelasNilai={terdekat && lencanaTerdekat.label !== 'Lancar' ? 'text-warning' : undefined}
          sub={
            terdekat ? (
              <TeksUtuh>
                {terdekat.jatuh_tempo_terlewat
                  ? lencanaTerdekat.label
                  : terdekat.hari_ke_jatuh_tempo
                    ? `${terdekat.hari_ke_jatuh_tempo} hari lagi`
                    : 'hari ini'}
              </TeksUtuh>
            ) : (
              'tidak ada gadai aktif'
            )
          }
        />
        <Kartu
          spot="spot-dompet"
          judul="Bunga bulan ini"
          nilai={formatRupiah(bungaBulan)}
          sub="tunai atau transfer"
        />
      </section>

      <div className="grid items-start gap-4 max-sm:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-3xl bg-background p-5" aria-labelledby="judul-tugas">
          <h2 id="judul-tugas" className="font-heading font-bold">
            Yang perlu Anda lakukan
          </h2>
          <ul className="mt-3 space-y-2.5">
            {perluDatang.map((p) => (
              <li key={p.kode}>
                <Baris
                  ikon={ikonJenis(p.jenis)}
                  judul={`Bawa ${p.nama_barang}, dokumen & KTP ke kantor`}
                  sub={`Diterima, bawa ke kantor sebelum ${pendek(p.batas_kedatangan)}`}
                  tumpuk
                >
                  <Link to={`/anggota/pengajuan/${p.kode}`} className={kelasTombolBaris}>
                    Lihat
                  </Link>
                </Baris>
              </li>
            ))}
            {perluBayar.map((g) => (
              <li key={g.kode}>
                <Baris
                  ikon={ikonJenis(g.jenis_barang)}
                  judul={`Bayar bunga ${g.nama_barang}`}
                  sub={`${formatRupiah(g.tagihan_bunga)}, jatuh tempo ${pendek(g.jatuh_tempo)}`}
                  tumpuk
                >
                  {g.bukti_menunggu ? (
                    <span className="ml-auto text-xs font-semibold text-warning max-sm:self-end">
                      Bukti menunggu verifikasi
                    </span>
                  ) : (
                    <Link to={`/anggota/gadai/${g.kode}/bayar`} className={kelasTombolBaris}>
                      Bayar
                    </Link>
                  )}
                </Baris>
              </li>
            ))}
            {!perluDatang.length && !perluBayar.length && (
              <li className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                Tidak ada yang perlu dilakukan saat ini.
              </li>
            )}
          </ul>

          <h3 className="mt-5 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
            Gadai aktif
          </h3>
          {aktif.length ? (
            <ul className="mt-2 space-y-2.5">
              {aktif.map((g) => {
                const l = lencanaGadai(g, data.ambang);
                const lencana = (kelas) => (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
                      l.kelas,
                      kelas,
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {l.label}
                  </span>
                );
                return (
                  <li key={g.kode}>
                    <Baris
                      to={`/anggota/gadai/${g.kode}`}
                      ikon={ikonJenis(g.jenis_barang)}
                      judul={g.nama_barang}
                      sub={`Bayar ${formatRupiah(g.tagihan_bunga)}, jatuh tempo ${pendek(g.jatuh_tempo)}`}
                      bawah={lencana('mt-1.5 py-1 pr-3 pl-2.5 sm:hidden')}
                    >
                      <span className="ml-auto flex items-center gap-3">
                        {lencana('max-sm:hidden')}
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </span>
                    </Baris>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Belum ada gadai aktif.</p>
          )}
        </section>

        {/* Figma HP: Aksi cepat di atas "Yang perlu Anda lakukan". */}
        <section
          className="rounded-3xl bg-background p-5 max-sm:order-first"
          aria-labelledby="judul-aksi"
        >
          <h2 id="judul-aksi" className="font-heading font-bold">
            Aksi cepat
          </h2>
          <div className="mt-3 grid gap-2.5">
            <Link
              to="/anggota/ajukan"
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-95"
            >
              <Plus className="size-4" aria-hidden /> Ajukan gadai
            </Link>
            {AKSI.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-muted px-4 text-sm font-semibold hover:bg-border"
              >
                {label}
              </Link>
            ))}
            {belumDibaca > 0 && (
              <Link
                to="/anggota/notifikasi"
                className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-[#e8f0fe] px-4 text-sm font-semibold max-sm:gap-2 max-sm:rounded-[14px] max-sm:px-3"
              >
                <Bell className="size-4 text-[#2563eb]" aria-hidden />
                <span className="flex-1">{belumDibaca} notifikasi baru</span>
                <ChevronRight className="size-4 text-[#2563eb]" aria-hidden />
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
