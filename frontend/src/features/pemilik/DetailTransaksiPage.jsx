import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, CircleAlert, Package } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { KembaliPonsel } from '@/features/anggota/Alur';
import { useJudul } from '@/features/anggota/useJudul';
import { Memuat } from '@/features/pengurus/anggota/bagian';
import { IkonPermata, IkonTransaksi } from '@/features/pengurus/ikon';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { tanggalSingkat } from './format';

const STATUS = {
  gadai_aktif: ['Aktif', 'bg-[#eff4ff] text-[#1d4ed8]'],
  ditebus: ['Ditebus', 'bg-[#e7f6ec] text-[#059638]'],
  dilelang: ['Dilelang', 'bg-[#fef0c7] text-[#b54708]'],
  terjual: ['Terjual', 'bg-[#f2f4f7] text-[#344054]'],
};
const RUAS = ['Lancar', 'Tunggak', 'Batas', 'Lelang'];
const METODE = { tunai: 'tunai', transfer: 'transfer' };

function Chip({ gaya, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

/** 'YYYY-MM-DD' + n bulan; tanggal yang tidak ada di bulan tujuan jadi akhir bulan. */
function tambahBulan(iso, n) {
  const [t, b, h] = iso.split('-').map(Number);
  const akhir = new Date(Date.UTC(t, b - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t, b - 1 + n, Math.min(h, akhir))).toISOString().slice(0, 10);
}

/** Ruas aktif di bar Lancar/Tunggak/Batas/Lelang dari jumlah jatuh tempo yang terlewat. */
function ruasAktif(tertunggak, batas) {
  if (tertunggak <= 0) return 0;
  if (tertunggak >= batas) return 3;
  return tertunggak >= batas - 1 ? 2 : 1;
}

/** Baris riwayat: pembayaran, tebus/lelang, dan pembuatan transaksi, terbaru dulu. */
function riwayat(d) {
  const baris = [
    ...d.pembayaran.map((p) => ({
      kunci: `b${p.id}`,
      tanggal: p.tanggal_bayar,
      kegiatan: `Bayar bunga bulan ${p.bulan_dari}${
        p.bulan_sampai > p.bulan_dari ? `–${p.bulan_sampai}` : ''
      } (${METODE[p.metode] ?? p.metode})${
        p.status === 'batal' ? `, dibatalkan: ${p.alasan_batal ?? '-'}` : ''
      }`,
      nominal: p.nominal,
      oleh: p.dicatat_oleh,
      batal: p.status === 'batal',
    })),
    d.tebus && {
      kunci: 'tebus',
      tanggal: d.tebus.tanggal_tebus,
      kegiatan: `Ditebus (${METODE[d.tebus.metode] ?? d.tebus.metode})`,
      nominal: d.tebus.biaya_tebus,
      oleh: d.tebus.dicatat_oleh,
    },
    d.tanggal_masuk_lelang && {
      kunci: 'masuk_lelang',
      tanggal: d.tanggal_masuk_lelang,
      kegiatan: 'Masuk lelang',
    },
    d.status === 'terjual' &&
      d.lelang && {
        kunci: 'lelang',
        tanggal: d.lelang.tanggal_lelang,
        kegiatan: 'Barang terjual',
        nominal: d.lelang.hasil_lelang,
      },
    {
      kunci: 'buat',
      tanggal: d.tanggal_gadai,
      kegiatan: 'Transaksi dibuat',
      nominal: d.pinjaman,
      oleh: d.dibuat_oleh,
    },
    d.kode_pengajuan && {
      kunci: 'pengajuan',
      tanggal: d.tanggal_gadai,
      kegiatan: `Dari pengajuan ${d.kode_pengajuan}`,
      oleh: d.dibuat_oleh,
    },
  ].filter(Boolean);
  // Urutan stabil: baris dengan tanggal sama tetap sesuai urutan di atas.
  return baris.sort((a, b) => b.tanggal.slice(0, 10).localeCompare(a.tanggal.slice(0, 10)));
}

function Kpi({ label, nilai, sub, gelap, merah }) {
  return (
    <div className={cn('min-w-0 rounded-3xl p-4', gelap ? 'bg-secondary text-white' : 'bg-white')}>
      <p className={cn('text-xs', gelap ? 'text-[#99ff00]' : 'text-muted-foreground')}>{label}</p>
      <p
        className={cn(
          'mt-1 font-heading text-xl font-bold wrap-break-word',
          gelap ? 'text-[#99ff00]' : merah ? 'text-[#dc2626]' : 'text-[#101828]',
        )}
      >
        {nilai}
      </p>
      <p className={cn('mt-1 text-xs', gelap ? 'text-white/75' : 'text-muted-foreground')}>{sub}</p>
    </div>
  );
}

function MasaGadai({ d, masa, batas }) {
  const tertunggak = d.ringkasan.bulan_tertunggak;
  const terbayar = d.ringkasan.bulan_terbayar;
  const aktif = ruasAktif(tertunggak, batas);
  const hariIni = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format();
  const bulan = Array.from({ length: masa }, (_, i) => {
    const ke = terbayar + i + 1;
    return { ke, tempo: tambahBulan(d.tanggal_gadai, ke) };
  });

  return (
    <>
      <div className="grid grid-cols-4 gap-1.5" aria-label={`Posisi: ${RUAS[aktif]}`}>
        {RUAS.map((r, i) => (
          <div key={r}>
            <span
              className={cn(
                'block h-1.5 rounded-full',
                i === aktif ? (i === 0 ? 'bg-[#059638]' : 'bg-[#dc2626]') : 'bg-[#e4e7ec]',
              )}
              aria-hidden
            />
            <span
              className={cn(
                'mt-1.5 block text-xs',
                i === aktif
                  ? cn('text-sm font-semibold', i === 0 ? 'text-[#059638]' : 'text-[#dc2626]')
                  : 'text-muted-foreground',
              )}
            >
              {r}
            </span>
          </div>
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {bulan.map(({ ke, tempo }, i) => {
          const lewat = tempo < hariIni;
          const terakhir = i === bulan.length - 1;
          return (
            <li
              key={ke}
              className={cn('rounded-2xl px-3 py-2.5', lewat ? 'bg-[#fdecec]' : 'bg-muted')}
            >
              <p className="text-sm font-semibold text-[#101828]">Bulan {ke}</p>
              <p className="text-xs text-muted-foreground">{tanggalSingkat(tempo)}</p>
              <p
                className={cn(
                  'text-xs',
                  lewat ? 'text-[#dc2626]' : terakhir ? 'text-[#d97706]' : 'text-muted-foreground',
                )}
              >
                {lewat ? 'Belum dibayar' : terakhir ? 'Batas gadai' : 'Akan datang'}
              </p>
            </li>
          );
        })}
      </ul>
      {tertunggak > 0 && tertunggak < batas && (
        <p className="mt-4 flex gap-2.5 rounded-2xl bg-[#fef4e2] px-4 py-3 text-sm text-[#101828]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#d97706]" aria-hidden />
          Jika {batas - tertunggak} jatuh tempo berikutnya juga terlewat, barang siap dilelang mulai{' '}
          {tanggalSingkat(tambahBulan(d.tanggal_gadai, terbayar + batas))}.
        </p>
      )}
      {tertunggak >= batas && (
        <p className="mt-4 flex gap-2.5 rounded-2xl bg-[#fdecec] px-4 py-3 text-sm text-[#101828]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#dc2626]" aria-hidden />
          Barang sudah siap dilelang. Penandaan lelang dilakukan Pengurus.
        </p>
      )}
    </>
  );
}

/** Detail transaksi untuk Pemilik, hanya baca (Figma P05 100:3882). */
export function DetailTransaksiPage() {
  const { kode } = useParams();
  const [d, setD] = useState(null);
  const [param, setParam] = useState(null);
  const [galat, setGalat] = useState('');
  useJudul('Detail Transaksi', `Transaksi › ${kode}, baca saja`);

  useEffect(() => {
    let usang = false;
    api.get(`/transaksi/${kode}`).then(
      (r) => !usang && setD(r.data.data),
      (e) => !usang && setGalat(e.message),
    );
    api.get('/parameter').then(
      (r) =>
        !usang &&
        setParam(Object.fromEntries(r.data.data.parameter.map((x) => [x.kunci, Number(x.nilai)]))),
      () => !usang && setParam({}),
    );
    return () => {
      usang = true;
    };
  }, [kode]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!d || !param) return <Memuat />;

  const aktif = d.status === 'gadai_aktif';
  const tertunggak = d.ringkasan.bulan_tertunggak;
  const masa = param.masa_gadai_bulan || 4;
  const batas = param.batas_lelang_bulan || 4;
  const [labelStatus, gayaStatus] = STATUS[d.status] ?? [d.status, 'bg-muted'];
  const sisa = aktif
    ? [formatRupiah(d.sisa_tagihan), 'pokok + bunga berjalan']
    : d.tebus
      ? [formatRupiah(0), `lunas, ditebus ${tanggalSingkat(d.tebus.tanggal_tebus)}`]
      : [
          formatRupiah(d.lelang?.hasil_lelang ?? 0),
          `hasil lelang ${tanggalSingkat(d.lelang?.tanggal_lelang)}`,
        ];

  return (
    <div className="space-y-4">
      <KembaliPonsel kembali="/pemilik/transaksi" label="Kembali ke transaksi" />
      <section className={cn(kartu, 'flex flex-wrap items-center gap-3 max-sm:items-start')}>
        <Link
          to="/pemilik/transaksi"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-muted px-4 text-sm font-semibold text-[#101828] hover:bg-[#eceeed] max-sm:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Link>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-[#059638]">
          <IkonTransaksi className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-xl font-bold text-[#101828]">{d.kode}</h2>
            <Chip gaya={gayaStatus}>{labelStatus}</Chip>
            {aktif && tertunggak > 0 && (
              <Chip gaya="bg-[#fdecec] text-[#dc2626]">Menunggak {tertunggak} bln</Chip>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {d.anggota.nama}, {d.anggota.kode_anggota}, tanggal gadai{' '}
            {tanggalSingkat(d.tanggal_gadai)}
            {d.dibuat_oleh && ` oleh ${d.dibuat_oleh}`}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={aktif ? 'Sisa tagihan' : labelStatus} nilai={sisa[0]} sub={sisa[1]} gelap />
        <Kpi
          label="Pinjaman disetujui"
          nilai={formatRupiah(d.pinjaman)}
          sub={`dari diminta ${formatRupiah(d.pinjaman_diminta)}`}
        />
        <Kpi
          label="Bunga per bulan"
          nilai={formatRupiah(d.bunga_per_bulan)}
          sub={`${d.bunga_persen}% per bulan, ${masa} bulan`}
        />
        <Kpi
          label="Tunggakan"
          nilai={aktif && tertunggak > 0 ? `${tertunggak} bulan` : 'Tidak ada'}
          sub={aktif ? `jatuh tempo ${tanggalSingkat(d.jatuh_tempo)}` : 'transaksi selesai'}
          merah={aktif && tertunggak > 0}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={kartu} aria-labelledby="judul-barang">
          <div className="flex flex-wrap items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-[#0b5d2a]">
              <IkonPermata className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="judul-barang" className="font-heading font-bold text-[#101828]">
                {d.nama_barang}
              </h2>
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {d.jenis_barang} ({d.persen_pinjaman}%), {d.deskripsi}
              </p>
            </div>
            {d.lokasi_barang && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm font-semibold text-[#101828]">
                <Package className="size-4 text-[#0b5d2a]" aria-hidden /> {d.lokasi_barang}
              </span>
            )}
          </div>
          <h3 className="mt-5 border-t border-border pt-4 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
            Nilai barang
          </h3>
          <dl className="mt-2 space-y-2.5 text-sm">
            {[
              ['Estimasi taksiran', d.estimasi_taksiran],
              ['Harga acuan saat diajukan', d.nilai_acuan],
              ['Nominal diminta', d.pinjaman_diminta],
            ].map(([label, n]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium text-[#101828]">{formatRupiah(n)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={kartu} aria-labelledby="judul-masa">
          <h2 id="judul-masa" className="mb-4 font-heading font-bold text-[#101828]">
            Status & masa gadai
          </h2>
          {aktif ? (
            <MasaGadai d={d} masa={masa} batas={batas} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {d.tebus
                ? `Ditebus ${tanggalSingkat(d.tebus.tanggal_tebus)} sebesar ${formatRupiah(d.tebus.biaya_tebus)}.`
                : d.status === 'dilelang'
                  ? `Masuk lelang ${tanggalSingkat(d.tanggal_masuk_lelang)}, menunggu terjual. Patokan harga hari ini ${formatRupiah(d.lelang?.kewajiban ?? 0)} (pinjaman + bunga).`
                  : `Terjual ${tanggalSingkat(d.lelang?.tanggal_lelang)}, hasil ${formatRupiah(d.lelang?.hasil_lelang ?? 0)}.`}
            </p>
          )}
        </section>
      </div>

      <section className={kartu} aria-labelledby="judul-riwayat">
        <h2 id="judul-riwayat" className="mb-4 font-heading font-bold text-[#101828]">
          Riwayat pembayaran & aktivitas
        </h2>
        <div className="overflow-hidden rounded-2xl border border-border">
          <div className="hidden h-10 grid-cols-[120px_minmax(0,1fr)_140px_120px] items-center gap-3 border-b border-border bg-muted px-4 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase md:grid">
            <span>Tanggal</span>
            <span>Kegiatan</span>
            <span>Nominal</span>
            <span>Oleh</span>
          </div>
          <ul>
            {riwayat(d).map((r) => (
              <li
                key={r.kunci}
                className="grid gap-1 border-b border-border px-4 py-3 text-sm last:border-0 md:grid-cols-[120px_minmax(0,1fr)_140px_120px] md:items-center md:gap-3"
              >
                <span className="text-muted-foreground">{tanggalSingkat(r.tanggal)}</span>
                <span className={cn('text-[#101828]', r.batal && 'text-muted-foreground')}>
                  {r.kegiatan}
                </span>
                <span className={cn('text-[#101828]', r.batal && 'line-through')}>
                  {r.nominal != null ? formatRupiah(r.nominal) : '—'}
                </span>
                <span className="text-muted-foreground">{r.oleh ?? '—'}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
