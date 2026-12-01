import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ArrowLeft, ChevronRight, Loader2, Lock, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getAnggota, getPendaftaran, verifikasiAnggota } from './api';
import { kartu } from './gaya';
import { PanelVerifikasi } from './PanelVerifikasi';
import { ModalTolak } from './ModalTolak';
import { ModalDiterima } from './ModalDiterima';

const TAB = [
  ['menunggu', 'Menunggu verifikasi'],
  ['aktif', 'Aktif'],
  ['ditolak', 'Ditolak'],
];

/**
 * FR-42 · Figma "03 Pendaftaran" (61:260).
 * Desktop (lg): daftar + panel berdampingan. Ponsel: daftar dan panel jadi dua layar
 * (/pengurus/verifikasi dan /pengurus/verifikasi/:id).
 */
export function VerifikasiPage() {
  useJudul('Pendaftaran Anggota', 'Verifikasi calon anggota dengan unggah KTP');
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'menunggu';
  const [cari, setCari] = useState('');
  const [terbaru, setTerbaru] = useState(false); // backend mengirim terlama dulu

  // Hasil muat ditandai kuncinya (status/id) agar data lama tidak tampil saat kunci berganti,
  // tanpa perlu mengosongkan state di dalam effect.
  const [hasilDaftar, setHasilDaftar] = useState({ status: null, data: null, galat: '' });
  const daftar = hasilDaftar.status === status ? hasilDaftar.data : null;
  const galatDaftar = hasilDaftar.status === status ? hasilDaftar.galat : '';
  const [jumlahMenunggu, setJumlahMenunggu] = useState(null);

  const [hasilAnggota, setHasilAnggota] = useState({ id: null, data: null, galat: '' });
  const anggota = id && hasilAnggota.id === id ? hasilAnggota.data : null;
  const galatMuat = id && hasilAnggota.id === id ? hasilAnggota.galat : '';
  const [proses, setProses] = useState(false);
  const [galatAksi, setGalatAksi] = useState({ id: null, pesan: '' });
  const galat = galatAksi.id === id ? galatAksi.pesan : '';
  const setGalat = (pesan) => setGalatAksi({ id, pesan });
  const [modal, setModal] = useState(null); // 'tolak' | {diterima}

  const muatDaftar = useCallback(() => {
    getPendaftaran(status).then(
      (d) => {
        setHasilDaftar({ status, data: d, galat: '' });
        if (status === 'menunggu') setJumlahMenunggu(d.length);
      },
      (e) => setHasilDaftar({ status, data: null, galat: e.message }),
    );
    if (status !== 'menunggu')
      getPendaftaran('menunggu').then(
        (d) => setJumlahMenunggu(d.length),
        () => {},
      );
  }, [status]);

  useEffect(muatDaftar, [muatDaftar]);

  useEffect(() => {
    if (id)
      getAnggota(id).then(
        (data) => setHasilAnggota({ id, data, galat: '' }),
        (e) => setHasilAnggota({ id, data: null, galat: e.message }),
      );
  }, [id]);

  const keDaftar = (pesan) =>
    navigate(
      { pathname: '/pengurus/verifikasi', search: params.toString() },
      { state: pesan && { pesan } },
    );

  async function kirim(body) {
    setProses(true);
    setGalat('');
    try {
      const hasil = await verifikasiAnggota(id, body);
      muatDaftar();
      if (body.aksi === 'terima') setModal({ diterima: hasil });
      else {
        setModal(null);
        keDaftar(`Pendaftaran ${hasil.nama_sesuai_ktp} ditolak.`);
      }
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  const kata = cari.trim().toLowerCase();
  const cocok = daftar?.filter(
    (a) =>
      !kata ||
      a.nama_sesuai_ktp.toLowerCase().includes(kata) ||
      a.kode_pendaftaran?.toLowerCase().includes(kata),
  );
  const tersaring = terbaru ? cocok?.toReversed() : cocok;

  return (
    <div className="space-y-5">
      {state?.pesan && <Alert variant="success">{state.pesan}</Alert>}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Daftar */}
        <div className={cn('min-w-0 flex-1 space-y-4', id && 'hidden lg:block')}>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div role="tablist" className="flex gap-1 overflow-x-auto rounded-full bg-white p-1">
              {TAB.map(([nilai, label]) => (
                <button
                  key={nilai}
                  role="tab"
                  aria-selected={status === nilai}
                  onClick={() => setParams(nilai === 'menunggu' ? {} : { status: nilai })}
                  className={cn(
                    'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
                    status === nilai ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
                  )}
                >
                  {label}
                  {nilai === 'menunggu' && jumlahMenunggu > 0 && (
                    <span className="rounded-full bg-[#99ff00] px-1.5 text-[#0e2a1a]">
                      {jumlahMenunggu}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <label className="flex min-h-11 flex-1 items-center gap-2 rounded-full bg-white px-3.5 sm:ml-auto sm:max-w-60">
              <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
              <span className="sr-only">Cari pendaftaran</span>
              <input
                type="search"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari nomor DF / nama"
                className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
              />
            </label>
            <button
              type="button"
              onClick={() => setTerbaru((t) => !t)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#101828]"
            >
              <ArrowDownUp className="size-4" aria-hidden />
              {terbaru ? 'Urut terbaru' : 'Urut terlama'}
            </button>
          </div>

          <section className={cn(kartu, 'space-y-3.5')}>
            <h2 className="font-heading text-base font-bold text-[#101828]">
              {TAB.find(([n]) => n === status)[1]}
            </h2>

            {galatDaftar && <Alert variant="error">{galatDaftar}</Alert>}
            {!daftar && !galatDaftar && (
              <p className="flex items-center gap-2 text-sm text-[#667085]">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
              </p>
            )}
            {tersaring?.length === 0 && (
              <p className="rounded-2xl bg-[#f5f7f6] p-4 text-sm text-[#667085]">
                {kata ? 'Tidak ada pendaftaran yang cocok.' : 'Belum ada pendaftaran di sini.'}
              </p>
            )}

            {tersaring?.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
                <div className="hidden h-10 items-center gap-3 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-wide text-[#667085] md:flex">
                  <span className="w-30">NO. DF</span>
                  <span className="flex-1">NAMA SESUAI KTP</span>
                  <span className="w-36">NIK</span>
                  <span className="w-40">DIAJUKAN</span>
                </div>
                <ul className="divide-y divide-[#e4e7ec]">
                  {tersaring.map((a) => {
                    const aktif = String(a.id) === id;
                    return (
                      <li key={a.id}>
                        <Link
                          to={{
                            pathname: `/pengurus/verifikasi/${a.id}`,
                            search: params.toString(),
                          }}
                          aria-current={aktif ? 'true' : undefined}
                          className={cn(
                            'flex min-h-13 items-center gap-3 px-4 py-3 text-sm hover:bg-[#f5f7f6]',
                            aktif && 'bg-[#e7f6ec] hover:bg-[#e7f6ec]',
                          )}
                        >
                          <span className="hidden w-30 font-semibold text-[#0b5d2a] md:block">
                            {a.kode_pendaftaran}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-[#101828]">
                              {a.nama_sesuai_ktp}
                            </span>
                            <span className="block text-xs text-[#667085] md:hidden">
                              {a.kode_pendaftaran} · {a.nik_tersamar}
                            </span>
                          </span>
                          <span className="hidden w-36 font-medium text-[#101828] md:block">
                            {a.nik_tersamar}
                          </span>
                          <span className="hidden w-40 whitespace-nowrap text-[#667085] md:block">
                            {formatTanggalJam(a.dibuat_pada)}
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-[#667085] md:hidden"
                            aria-hidden
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <p className="flex items-center gap-2.5 rounded-xl bg-[#f5f7f6] px-3.5 py-3 text-xs font-medium text-[#101828]">
              <Lock className="size-4 shrink-0" aria-hidden />
              NIK hanya ditampilkan tersamar. Foto KTP hanya terbuka di panel verifikasi.
            </p>
          </section>
        </div>

        {/* Panel */}
        <div
          className={cn('w-full lg:sticky lg:top-20 lg:w-95 lg:shrink-0', !id && 'hidden lg:block')}
        >
          {id ? (
            <>
              <button
                onClick={() => keDaftar()}
                className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#0b5d2a] lg:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden /> Kembali ke daftar
              </button>
              <PanelVerifikasi
                anggota={anggota}
                galatMuat={galatMuat}
                proses={proses && !modal}
                galat={modal ? '' : galat}
                onTerima={() => kirim({ aksi: 'terima' })}
                onTolak={() => {
                  setGalat('');
                  setModal('tolak');
                }}
              />
            </>
          ) : (
            <section className={cn(kartu, 'text-sm text-[#667085]')}>
              Pilih pendaftaran di daftar untuk memverifikasi.
            </section>
          )}
        </div>
      </div>

      {modal === 'tolak' && anggota && (
        <ModalTolak
          anggota={anggota}
          proses={proses}
          galat={galat}
          onBatal={() => setModal(null)}
          onKirim={(alasan) => kirim({ aksi: 'tolak', alasan })}
        />
      )}
      {modal?.diterima && (
        <ModalDiterima
          anggota={modal.diterima}
          onSelesai={() => {
            setModal(null);
            keDaftar();
          }}
        />
      )}
    </div>
  );
}
