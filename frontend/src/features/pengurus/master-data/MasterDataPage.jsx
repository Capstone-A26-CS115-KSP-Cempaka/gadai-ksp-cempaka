import { useCallback, useEffect, useState } from 'react';
import { Clock, Loader2, Lock, Pencil, Plus, Search, Settings } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { ambilParameter } from '@/api/parameter';
import { formatPersen, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu } from '../verifikasi/gaya';
import { daftar } from './api';
import { ModalForm, ModalJenis, ModalRiwayat } from './ModalMasterData';
import { RekeningTujuan } from './RekeningTujuan';
import { STATUS } from './status';

const jt = (n) =>
  `Rp${(n / 1e6).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} jt`;
const tombolKecil =
  'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[#101828]';
// hariTinjau null (parameter belum termuat) = belum ada yang ditandai.
const usang = (b, hariTinjau) =>
  hariTinjau !== null &&
  b.aktif &&
  (!b.ditinjau_pada || Date.now() - new Date(b.ditinjau_pada) > hariTinjau * 864e5);

function Tag({ status, nonaktif }) {
  const [label, gaya] = nonaktif ? ['Nonaktif', STATUS.tidak_diterima[1]] : STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

/**
 * FR-04 (ubah), FR-04a, FR-04b · Figma "31 Merek, Model & Nilai Acuan" (362:5670).
 * Kiri: pilih jenis & merek. Kanan: model merek terpilih dengan harga per tahun.
 * Ponsel: kedua kartu bertumpuk.
 */
function Katalog() {
  const [jenis, setJenis] = useState(null);
  const [hariTinjau, setHariTinjau] = useState(null);
  const [rentangPersen, setRentangPersen] = useState(null);
  const [jenisId, setJenisId] = useState('');
  const [merek, setMerek] = useState(null);
  const [merekId, setMerekId] = useState(null);
  // Hasil ditandai merekId agar data merek lama tidak tampil saat merek berganti.
  const [hasilModel, setHasilModel] = useState({ merekId: null, data: null });
  const [sekarang] = useState(() => Date.now());
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');
  const [cari, setCari] = useState('');
  const [hanyaUsang, setHanyaUsang] = useState(false);
  const [modal, setModal] = useState(null);

  // Termasuk jenis nonaktif; pilihan dipertahankan selama jenisnya masih ada.
  const muatJenis = useCallback(() => {
    daftar('jenis').then(
      (d) => {
        setJenis(d);
        setJenisId((id) => (d.some((j) => String(j.id) === id) ? id : String(d[0]?.id ?? '')));
      },
      (e) => setGalat(e.message),
    );
  }, []);
  useEffect(() => {
    muatJenis();
    ambilParameter().then(
      (d) => {
        setHariTinjau(d.parameter.find((p) => p.kunci === 'hari_tinjau_harga').nilai);
        setRentangPersen(d.rentang_persen);
      },
      (e) => setGalat(e.message),
    );
  }, [muatJenis]);

  const muatMerek = useCallback(() => {
    if (!jenisId) return;
    daftar('merek', { jenis_barang_id: jenisId }).then(
      (d) => {
        setMerek(d);
        setMerekId((id) => (d.some((m) => m.id === id) ? id : (d[0]?.id ?? null)));
      },
      (e) => setGalat(e.message),
    );
  }, [jenisId]);
  useEffect(muatMerek, [muatMerek]);

  const model = hasilModel.merekId === merekId ? hasilModel.data : null;
  const muatModel = useCallback(() => {
    if (merekId)
      daftar('model', { merek_id: merekId }).then(
        (data) => setHasilModel({ merekId, data }),
        (e) => setGalat(e.message),
      );
  }, [merekId]);
  useEffect(muatModel, [muatModel]);

  const jenisDipilih = jenis?.find((j) => String(j.id) === jenisId);
  const merekDipilih = merek?.find((m) => m.id === merekId);
  const kata = cari.trim().toLowerCase();
  const merekTampil = merek?.filter(
    (m) => !kata || m.nama.toLowerCase().includes(kata) || m.id === merekId,
  );
  const perluTinjau = (b) => usang(b, hariTinjau);
  const jumlahUsang = model?.filter((m) => m.nilai_acuan.some(perluTinjau)).length ?? 0;
  const modelTampil = model?.filter(
    (m) =>
      (!hanyaUsang || m.nilai_acuan.some(perluTinjau)) &&
      (!kata ||
        m.nama.toLowerCase().includes(kata) ||
        merekDipilih?.nama.toLowerCase().includes(kata)),
  );

  function selesai(teks) {
    setModal(null);
    setPesan(teks);
    muatJenis();
    muatMerek();
    muatModel();
  }
  const bukaForm = (entitas, data, induk, sub) =>
    setModal({ jenis: 'form', entitas, data, induk, sub });

  return (
    <div className="space-y-5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-[#667085]">
        <Clock className="size-3.5" aria-hidden /> Setiap perubahan harga tercatat di riwayat
      </p>

      {pesan && <Alert variant="success">{pesan}</Alert>}
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Pilih merek */}
        <section className="flex flex-col gap-2 rounded-3xl bg-white p-4 lg:w-55 lg:shrink-0">
          <label className="flex min-h-11 items-center gap-2 rounded-full bg-[#f5f7f6] px-3">
            <Search className="size-3.5 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari merek atau model</span>
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari merek / model"
              className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <div className="flex gap-1.5">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Jenis barang</span>
              <select
                value={jenisId}
                onChange={(e) => setJenisId(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#e4e7ec] bg-white px-3 text-xs font-semibold text-[#101828]"
              >
                {jenis?.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nama}, {formatPersen(j.persen_pinjaman_maks)}
                    {!j.aktif && ', nonaktif'}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => setModal({ jenis: 'jenis-barang', data: jenisDipilih })}
              disabled={!jenisDipilih || !rentangPersen}
              aria-label="Ubah jenis barang"
              className={cn(tombolKecil, 'size-11 bg-[#f5f7f6] px-0')}
            >
              <Pencil className="size-3.5" aria-hidden />
            </button>
            <button
              onClick={() => setModal({ jenis: 'jenis-barang', data: null })}
              disabled={!rentangPersen}
              aria-label="Tambah jenis barang"
              className={cn(tombolKecil, 'size-11 bg-[#b6f24a] px-0')}
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
          <p className="text-xs font-medium text-[#667085]">MEREK</p>
          {!merek && !galat && (
            <Loader2 className="size-4 animate-spin text-[#667085]" aria-label="Memuat" />
          )}
          {merek?.length === 0 && <p className="text-sm text-[#667085]">Belum ada merek.</p>}
          {/* HP (Figma MS-38): daftar merek ke bawah, bukan digeser. */}
          <ul className="flex gap-1 overflow-x-auto max-sm:flex-col max-sm:overflow-visible lg:flex-col lg:overflow-visible">
            {merekTampil?.map((m) => {
              const pilih = m.id === merekId;
              return (
                <li key={m.id} className="shrink-0">
                  <button
                    onClick={() => {
                      setMerekId(m.id);
                      setHanyaUsang(false);
                    }}
                    aria-pressed={pilih}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left',
                      pilih ? 'bg-[#0e2a1a]' : 'hover:bg-[#f5f7f6]',
                      !m.aktif && 'opacity-60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex-1 text-sm font-semibold',
                        pilih ? 'text-white' : 'text-[#101828]',
                      )}
                    >
                      {m.nama}
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        pilih ? 'text-[#99ff00]' : 'text-[#667085]',
                      )}
                    >
                      {m.aktif ? `${m._count.model} model` : 'nonaktif'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            onClick={() =>
              bukaForm('merek', null, { jenis_barang_id: Number(jenisId) }, jenisDipilih?.nama)
            }
            disabled={!jenisId}
            className={cn(tombolKecil, 'self-start border border-[#e4e7ec] bg-white lg:mt-4')}
          >
            <Plus className="size-3.5" aria-hidden /> Tambah merek
          </button>
        </section>

        {/* Model & harga */}
        {merekDipilih && (
          <section className={cn(kartu, 'min-w-0 flex-1 space-y-3')}>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="min-w-0 flex-1 max-sm:basis-full">
                <h2 className="font-heading text-xl font-bold tracking-tight text-[#101828]">
                  {merekDipilih.nama}
                </h2>
                <p className="text-xs font-medium text-[#667085]">
                  {jenisDipilih?.nama}, {model?.length ?? '…'} model, nilai merek (cadangan){' '}
                  {formatRupiah(merekDipilih.nilai_acuan)}
                </p>
              </div>
              <button
                onClick={() => bukaForm('merek', merekDipilih, null, jenisDipilih?.nama)}
                className={cn(tombolKecil, 'bg-[#f5f7f6] max-sm:min-h-11 max-sm:w-full')}
              >
                <Settings className="size-3.5" aria-hidden /> Ubah merek
              </button>
              <button
                onClick={() => bukaForm('model', null, { merek_id: merekId }, merekDipilih.nama)}
                className={cn(tombolKecil, 'bg-[#b6f24a] max-sm:min-h-11 max-sm:w-full')}
              >
                <Plus className="size-3.5" aria-hidden /> Tambah model
              </button>
            </div>

            {jumlahUsang > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[#fef4e2] px-3 py-2">
                <Clock className="size-4 text-[#d97706]" aria-hidden />
                <p className="flex-1 text-xs font-semibold text-[#101828]">
                  {jumlahUsang} model belum ditinjau lebih dari {hariTinjau} hari
                </p>
                <button
                  onClick={() => setHanyaUsang((v) => !v)}
                  className="min-h-11 text-xs font-semibold text-[#d97706]"
                >
                  {hanyaUsang ? 'Tampilkan semua' : 'Tinjau sekarang →'}
                </button>
              </div>
            )}

            {!model && (
              <Loader2 className="size-4 animate-spin text-[#667085]" aria-label="Memuat" />
            )}
            {model?.length === 0 && (
              <p className="rounded-2xl bg-[#f5f7f6] p-4 text-sm text-[#667085]">
                Belum ada model. Pengajuan untuk merek ini memakai nilai merek.
              </p>
            )}

            <ul className="space-y-3">
              {modelTampil?.map((m) => {
                const terbaru = m.nilai_acuan[0];
                const barisUsang = m.nilai_acuan.find(perluTinjau);
                const sub = `${merekDipilih.nama} ${m.nama}`;
                return (
                  <li
                    key={m.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-2xl border border-[#e4e7ec] px-3.5 py-3 md:flex-row md:items-center',
                      !m.aktif && 'opacity-70',
                    )}
                  >
                    <div className="space-y-1 md:w-42.5 md:shrink-0">
                      <p className="text-sm font-semibold text-[#101828]">{m.nama}</p>
                      {(terbaru || !m.aktif) && (
                        <Tag status={terbaru?.status_terima} nonaktif={!m.aktif} />
                      )}
                      {m.aktif && barisUsang && (
                        <p className="text-xs font-medium text-[#d97706]">
                          {barisUsang.ditinjau_pada
                            ? `Harga ditinjau ${Math.floor((sekarang - new Date(barisUsang.ditinjau_pada)) / 864e5)} hari lalu`
                            : 'Harga belum pernah ditinjau'}
                        </p>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                      {m.nilai_acuan.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => bukaForm('nilai-acuan', t, null, `${sub}, ${t.tahun}`)}
                          className={cn(
                            'min-h-11 rounded-xl border border-[#e4e7ec] bg-white px-2.5 py-1.5 text-left text-xs leading-4',
                            !t.aktif && 'opacity-60',
                          )}
                        >
                          <span className="block font-medium text-[#667085]">{t.tahun}</span>
                          <span className="block font-semibold text-[#101828]">
                            {t.status_terima === 'tidak_diterima' ? '—' : jt(t.nilai_acuan)}
                          </span>
                        </button>
                      ))}
                      <button
                        onClick={() => bukaForm('nilai-acuan', null, { model_id: m.id }, sub)}
                        className="inline-flex min-h-11 w-17.5 items-center justify-center gap-1 rounded-xl border border-dashed border-[#e4e7ec] text-xs font-medium text-[#667085]"
                      >
                        <Plus className="size-3" aria-hidden /> Tahun
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => bukaForm('model', m, null, merekDipilih.nama)}
                        className={cn(tombolKecil, 'border border-[#e4e7ec] bg-white')}
                      >
                        Ubah
                      </button>
                      <button
                        onClick={() =>
                          setModal({
                            jenis: 'riwayat',
                            judul: sub,
                            sumber: m.nilai_acuan.map((t) => ({
                              entitas: 'model_tahun',
                              id: t.id,
                              label: t.tahun,
                            })),
                          })
                        }
                        className={cn(tombolKecil, 'bg-[#f5f7f6]')}
                      >
                        Riwayat
                      </button>
                    </div>
                  </li>
                );
              })}

              {/* Barang di luar daftar model memakai nilai merek */}
              {!hanyaUsang && (
                <li className="flex flex-col gap-3 rounded-2xl border border-[#e4e7ec] px-3.5 py-3 md:flex-row md:items-center">
                  <div className="space-y-1 md:w-42.5 md:shrink-0">
                    <p className="text-sm font-semibold text-[#101828]">Lainnya</p>
                    <Tag status="perlu_dicek" />
                    <p className="text-xs font-medium text-[#d97706]">Pakai nilai merek</p>
                  </div>
                  <div className="flex-1">
                    <span className="inline-block rounded-xl border border-[#e4e7ec] px-2.5 py-1.5 text-xs leading-4">
                      <span className="block font-medium text-[#667085]">nilai merek</span>
                      <span className="block font-semibold text-[#101828]">
                        {jt(merekDipilih.nilai_acuan)}
                      </span>
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => bukaForm('merek', merekDipilih, null, jenisDipilih?.nama)}
                      className={cn(tombolKecil, 'border border-[#e4e7ec] bg-white')}
                    >
                      Ubah
                    </button>
                    <button
                      onClick={() =>
                        setModal({
                          jenis: 'riwayat',
                          judul: `Nilai merek ${merekDipilih.nama}`,
                          sumber: [{ entitas: 'merek', id: merekDipilih.id, label: '' }],
                        })
                      }
                      className={cn(tombolKecil, 'bg-[#f5f7f6]')}
                    >
                      Riwayat
                    </button>
                  </div>
                </li>
              )}
            </ul>

            <div className="flex flex-wrap justify-between gap-2 pt-2 text-xs font-medium text-[#667085]">
              <p className="flex items-center gap-1.5">
                <Plus className="size-3" aria-hidden /> Harga diisi manual, tahun kosong pakai tahun
                terdekat
              </p>
              <p className="flex items-center gap-1.5">
                <Lock className="size-3" aria-hidden /> Berlaku untuk pengajuan baru
              </p>
            </div>
          </section>
        )}
      </div>

      {modal?.jenis === 'form' && (
        <ModalForm {...modal} onTutup={() => setModal(null)} onSelesai={selesai} />
      )}
      {modal?.jenis === 'jenis-barang' && (
        <ModalJenis
          data={modal.data}
          rentang={rentangPersen}
          onTutup={() => setModal(null)}
          onSelesai={selesai}
        />
      )}
      {modal?.jenis === 'riwayat' && (
        <ModalRiwayat judul={modal.judul} sumber={modal.sumber} onTutup={() => setModal(null)} />
      )}
    </div>
  );
}

const TAB = [
  ['katalog', 'Katalog barang'],
  ['rekening', 'Rekening tujuan'],
];

/** Master Data Pengurus: katalog barang (FR-04) dan rekening tujuan transfer (FR-50). */
export function MasterDataPage() {
  const [tab, setTab] = useState('katalog');
  useJudul(
    'Master Data',
    tab === 'katalog'
      ? 'Merek, model & nilai acuan katalog barang'
      : 'Rekening tujuan transfer koperasi',
  );
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1 rounded-full bg-white p-1 sm:w-fit">
        {TAB.map(([nilai, teks]) => (
          <button
            key={nilai}
            role="tab"
            aria-selected={tab === nilai}
            onClick={() => setTab(nilai)}
            className={cn(
              'min-h-11 flex-1 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
              tab === nilai ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
            )}
          >
            {teks}
          </button>
        ))}
      </div>
      {tab === 'katalog' ? <Katalog /> : <RekeningTujuan />}
    </div>
  );
}
