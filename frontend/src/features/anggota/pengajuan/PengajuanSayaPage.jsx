import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Gem, Info, Package, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { potongHalaman } from '../halaman';
import { Paginasi } from '../Paginasi';
import { useJudul } from '../useJudul';
import { ModalBatalkan } from './ModalBatalkan';
import { STATUS, TAB, keteranganStatus, tautanAjukanUlang } from './status';

/**
 * A08 Pengajuan Saya: daftar pengajuan milik anggota + tab status (FR-35, BR-11, BR-13).
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const PER_HALAMAN = 10;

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

/** Progres 4 ruas: ruas terakhir yang terisi berwarna lime, sebelumnya hijau. */
function Progres({ status }) {
  const isi = STATUS[status].isi;
  return (
    <div className="flex gap-1" aria-hidden>
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 w-8 rounded-full',
            i < isi ? 'bg-success' : i === isi ? 'bg-[#B6F24A]' : 'bg-border',
          )}
        />
      ))}
    </div>
  );
}

export function PengajuanSayaPage() {
  useJudul('Pengajuan Saya', 'Pantau status pengajuan gadai Anda');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [tab, setTab] = useState('semua');
  const [halaman, setHalaman] = useState(1);
  const [dibatalkan, setDibatalkan] = useState(null);

  const muat = useCallback(() => {
    ambilPengajuanSaya()
      .then(setData)
      .catch((err) => setGalat(err.message));
  }, []);
  useEffect(muat, [muat]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat pengajuan…</p>;

  const daftar = data.pengajuan;
  const hitung = (isi) =>
    isi ? daftar.filter((p) => isi.includes(p.status)).length : daftar.length;
  const isiTab = TAB.find(([k]) => k === tab)[2];
  const tampil = isiTab ? daftar.filter((p) => isiTab.includes(p.status)) : daftar;
  const potong = potongHalaman(tampil, halaman, PER_HALAMAN);
  const aktif = hitung(['diajukan', 'diterima']);
  const gadaiAktif = data.gadai_aktif ?? 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label="Saring status"
          className="flex flex-wrap gap-1 rounded-3xl bg-background p-1"
        >
          {TAB.map(([k, label, isi]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                setTab(k);
                setHalaman(1);
              }}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-medium',
                tab === k ? 'bg-secondary text-white' : 'hover:bg-muted',
              )}
            >
              {label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs',
                  tab === k ? 'bg-primary text-secondary' : 'bg-muted',
                )}
              >
                {hitung(isi)}
              </span>
            </button>
          ))}
        </div>
        <Button
          className="ml-auto rounded-full"
          onClick={() => navigate('/anggota/ajukan')}
          disabled={aktif + gadaiAktif >= data.maks_aktif}
        >
          <Plus className="size-4" aria-hidden /> Ajukan gadai
        </Button>
      </div>

      <div className="space-y-3 rounded-3xl bg-background p-4">
        {!tampil.length && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {daftar.length ? 'Tidak ada pengajuan dengan status ini.' : 'Belum ada pengajuan.'}
          </p>
        )}
        {potong.isi.map((p) => {
          const ket = keteranganStatus(p);
          const Ikon = p.satuan === 'gram' ? Gem : Package;
          return (
            <div
              key={p.kode}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-muted p-4"
            >
              <Link
                to={`/anggota/pengajuan/${p.kode}`}
                className="flex min-w-0 flex-1 basis-64 items-center gap-3"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background">
                  <Ikon className="size-5 text-success" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {p.nama_barang}{' '}
                    <span className="text-sm font-medium whitespace-nowrap text-success">
                      {p.kode}
                    </span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {p.jenis}, {p.merek}, diminta {formatRupiah(p.pinjaman_diminta)}
                  </span>
                </span>
              </Link>
              <div className="w-full space-y-1 sm:w-56">
                <Progres status={p.status} />
                <p className={cn('text-xs text-muted-foreground', ket.kelas)}>{ket.teks}</p>
              </div>
              <LencanaStatus status={p.status} />
              {p.status === 'diajukan' && (
                <Button
                  variant="ghost"
                  className="min-h-9 rounded-full bg-destructive/10 px-3 text-xs text-destructive"
                  onClick={() => setDibatalkan(p)}
                >
                  Batalkan
                </Button>
              )}
              {p.status === 'kedaluwarsa' && (
                <Button
                  variant="outline"
                  className="min-h-9 rounded-full px-3 text-xs"
                  onClick={() => navigate(tautanAjukanUlang(p))}
                >
                  Ajukan ulang
                </Button>
              )}
              <Link
                to={`/anggota/pengajuan/${p.kode}`}
                aria-label={`Lihat detail ${p.kode}`}
                className="ml-auto inline-flex size-9 items-center justify-center rounded-full hover:bg-background sm:ml-0"
              >
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </div>
          );
        })}
      </div>
      <Paginasi halaman={potong.halaman} jumlah={potong.jumlah} onGanti={setHalaman} />

      <p className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm">
        <Info className="size-4 shrink-0 text-blue-600" aria-hidden />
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
