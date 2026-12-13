import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Info, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { halamanDariUrl, jumlahHalaman, PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { BannerHalaman, IkonGaris, Kosong, ikonJenis } from '../Ilustrasi';
import { useJudul } from '../useJudul';
import { ModalBatalkan } from './ModalBatalkan';
import { STATUS, TAB, tautanAjukanUlang } from './status';

const kelasLime =
  'inline-flex min-h-12 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95';

/**
 * A08 Pengajuan Saya: daftar pengajuan milik anggota + tab status (FR-35, BR-11, BR-13).
 * Paginasi mengikuti Pemantauan pengurus: 20 per halaman, tab & halaman di URL (?tab=&hal=).
 * Daftar milik satu anggota kecil, jadi dimuat utuh lalu dipotong di browser.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

/** Lencana status dengan titik berwarna. */
export function LencanaStatus({ status }) {
  const s = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap',
        s.kelas,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {s.label}
    </span>
  );
}

export function PengajuanSayaPage() {
  useJudul('Pengajuan Saya', 'Pantau status pengajuan gadai Anda');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [params, setParams] = useSearchParams();
  const tab = TAB.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'semua';
  const halamanUrl = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const refDaftar = useRef(null);
  const [dibatalkan, setDibatalkan] = useState(null);

  const muat = useCallback(() => {
    ambilPengajuanSaya()
      .then(setData)
      .catch((err) => setGalat(err.message));
  }, []);
  useEffect(muat, [muat]);

  const isiTab = TAB.find(([k]) => k === tab)[2];
  const tampil =
    data && (isiTab ? data.pengajuan.filter((p) => isiTab.includes(p.status)) : data.pengajuan);
  const halamanTerakhir = tampil && jumlahHalaman(tampil.length);
  const halaman = Math.min(halamanUrl, halamanTerakhir ?? 1);
  // ?hal= melewati halaman terakhir (mis. setelah membatalkan) → halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halamanUrl > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halamanUrl, halamanTerakhir, params, setParams]);

  const gantiTab = (k) => {
    const p = new URLSearchParams(params);
    if (k === 'semua') p.delete('tab');
    else p.set('tab', k);
    p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    const p = new URLSearchParams(params);
    if (n > 1) p.set('hal', String(n));
    else p.delete('hal');
    setParams(p, { replace: true });
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat pengajuan…</p>;

  const daftar = data.pengajuan;
  const hitung = (isi) =>
    isi ? daftar.filter((p) => isi.includes(p.status)).length : daftar.length;
  const barisHalaman = tampil.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const aktif = hitung(['diajukan', 'diterima']);
  const gadaiAktif = data.gadai_aktif ?? 0;

  // Halaman kosong (Hero) menggantikan banner & tab, sesuai aturan design system.
  if (!daftar.length) {
    return (
      <section className="rounded-3xl bg-background">
        <Kosong
          hero="hero-kosong-pengajuan"
          judul="Belum ada pengajuan"
          teks="Ajukan gadai barang Anda, lalu pantau statusnya dari halaman ini."
          aksi={
            <Link to="/anggota/ajukan" className={kelasLime}>
              <Plus className="size-4" aria-hidden /> Ajukan gadai
            </Link>
          }
        />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <BannerHalaman
        nada="info"
        label="Pengajuan Saya"
        judul="Pantau pengajuan sampai barang diterima"
        deskripsi="Setelah pengajuan diterima, bawa barang ke kantor sebelum batas kedatangan."
        diorama="banner-pengajuan"
        tombol={{ label: 'Cara mengajukan', to: '/anggota/profil?panduan=0' }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label="Saring status"
          className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1"
        >
          {TAB.map(([k, label, isi]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => tab !== k && gantiTab(k)}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium',
                tab === k
                  ? 'bg-secondary font-semibold text-white'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {label}
              {isi && hitung(isi) > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs font-semibold',
                    tab === k ? 'bg-primary text-secondary' : 'bg-muted text-foreground',
                  )}
                >
                  {hitung(isi)}
                </span>
              )}
            </button>
          ))}
        </div>
        <Button
          className="ml-auto min-h-12 rounded-full px-6"
          onClick={() => navigate('/anggota/ajukan')}
          disabled={aktif + gadaiAktif >= data.maks_aktif}
        >
          <Plus className="size-4" aria-hidden /> Ajukan gadai
        </Button>
      </div>

      <div ref={refDaftar} className="scroll-mt-4 space-y-2.5 rounded-3xl bg-background p-3 sm:p-6">
        {!tampil.length && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada pengajuan dengan status ini.
          </p>
        )}
        {barisHalaman.map((p) => (
          <div
            key={p.kode}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-muted px-3.5 py-3"
          >
            <Link
              to={`/anggota/pengajuan/${p.kode}`}
              state={{ daftar: params.toString() }}
              className="flex min-w-0 flex-1 basis-60 items-center gap-4"
            >
              <IkonGaris ikon={ikonJenis(p.jenis)} />
              <span className="min-w-0">
                <span className="block font-semibold whitespace-nowrap">{p.kode}</span>
                <span className="block text-xs text-muted-foreground">
                  {p.nama_barang}, diminta{' '}
                  <span className="whitespace-nowrap">{formatRupiah(p.pinjaman_diminta)}</span>
                </span>
              </span>
            </Link>
            <span className="flex flex-1 basis-full items-center justify-between gap-3 sm:basis-auto sm:flex-none">
              <LencanaStatus status={p.status} />
              {p.status === 'diajukan' ? (
                <Button
                  variant="outline"
                  className="min-h-11 w-32 rounded-full sm:min-h-9"
                  onClick={() => setDibatalkan(p)}
                >
                  Batalkan
                </Button>
              ) : p.status === 'kedaluwarsa' ? (
                <Button
                  className="min-h-11 w-32 rounded-full sm:min-h-9"
                  onClick={() => navigate(tautanAjukanUlang(p))}
                >
                  Ajukan ulang
                </Button>
              ) : (
                <Link
                  to={`/anggota/pengajuan/${p.kode}`}
                  state={{ daftar: params.toString() }}
                  className={cn(kelasLime, 'min-h-11 w-32 justify-center px-4 sm:min-h-9')}
                >
                  Lihat
                </Link>
              )}
            </span>
          </div>
        ))}
        {tampil.length > 0 && (
          <Paginasi
            halaman={halaman}
            jumlah={tampil.length}
            onGanti={gantiHalaman}
            satuan="pengajuan"
            label="Halaman pengajuan"
          />
        )}
      </div>

      <p className="flex items-center gap-2 rounded-2xl bg-[#e8f0fe] p-3.5 text-sm">
        <Info className="size-4 shrink-0 text-[#2563eb]" aria-hidden />
        Maksimal {data.maks_aktif} gadai aktif dan pengajuan berjalan sekaligus. Saat ini Anda punya{' '}
        {gadaiAktif} gadai aktif dan {aktif} pengajuan berjalan.
      </p>

      {dibatalkan && (
        <ModalBatalkan
          pengajuan={dibatalkan}
          onTutup={() => setDibatalkan(null)}
          onBerhasil={() => {
            setDibatalkan(null);
            muat();
          }}
        />
      )}
    </section>
  );
}
