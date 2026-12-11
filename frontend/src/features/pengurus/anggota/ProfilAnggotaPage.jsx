import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Lock, UserCog } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useJudul } from '@/features/anggota/useJudul';
import { STATUS as STATUS_PENGAJUAN } from '@/features/anggota/pengajuan/status';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ubahStatusAnggota } from '../verifikasi/api';
import { FotoKtp } from '../verifikasi/FotoKtp';
import { kartu, pill, ukuranAngka, warna } from '../verifikasi/gaya';
import { Baris, Tag, Memuat } from './bagian';
import { AKUN, hariIniWib, inisial, sejak, statusGadai, useProfil } from './util';

const bulan = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: '2-digit',
  timeZone: 'Asia/Jakarta',
});
// "25 Nov 2026" untuk kolom tabel yang sempit.
const tanggalPendek = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const periode = (g) =>
  `${bulan.format(new Date(g.tanggal_gadai))} – ${g.tanggal_selesai ? bulan.format(new Date(g.tanggal_selesai)) : 'kini'}`;

const TAB = [
  ['gadai', 'Gadai'],
  ['pengajuan', 'Pengajuan'],
  ['pembayaran', 'Pembayaran'],
];

/** Tabel riwayat: kepala di layar sedang ke atas, kartu ringkas di ponsel. */
function Tabel({ kolom, baris, kosong }) {
  if (!baris.length) return <p className="py-4 text-center text-sm text-[#667085]">{kosong}</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
      <div className="hidden h-10 items-center gap-2.5 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085] md:flex">
        {kolom.map(([judul, lebar]) => (
          <span key={judul} className={lebar ? `shrink-0 ${lebar}` : 'min-w-0 flex-1 truncate'}>
            {judul}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-[#e4e7ec]">
        {baris.map(({ kunci, ke, sel }) => {
          const isi = (
            <>
              {sel.map((s, i) => (
                <span
                  key={kolom[i][0]}
                  className={cn(
                    'text-sm md:shrink-0',
                    kolom[i][1] ?? 'min-w-0 md:flex-1 md:truncate',
                  )}
                >
                  {s}
                </span>
              ))}
            </>
          );
          const kelas =
            'flex min-h-12.5 flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2.5 md:flex-nowrap';
          return (
            <li key={kunci}>
              {ke ? (
                <Link to={ke} className={cn(kelas, 'hover:bg-[#f5f7f6]')}>
                  {isi}
                </Link>
              ) : (
                <div className={kelas}>{isi}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Figma "23 Profil Anggota": ringkasan, riwayat gadai/pengajuan/pembayaran, data pribadi minimal.
 * Tombol Nonaktifkan / Aktifkan kembali (BR-14) memakai PATCH /anggota/:id/status, alasan wajib.
 * Reset sandi belum ditampilkan: fiturnya belum ada di back-end.
 */

/** Modal ubah status akun Aktif ↔ Nonaktif dengan alasan (5–200 karakter). */
function ModalStatus({ p, onTutup, onBerhasil }) {
  const tujuan = p.status_akun === 'aktif' ? 'nonaktif' : 'aktif';
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const cukup = alasan.trim().length >= 5;

  async function simpan() {
    setProses(true);
    setGalat('');
    try {
      await ubahStatusAnggota(p.id, { status_akun: tujuan, alasan: alasan.trim() });
      onBerhasil();
    } catch (e) {
      setGalat(e.message);
      setProses(false);
    }
  }

  return (
    <Modal
      judul={tujuan === 'nonaktif' ? 'Nonaktifkan anggota?' : 'Aktifkan kembali anggota?'}
      ikon={UserCog}
      kelasIkon={tujuan === 'nonaktif' ? 'bg-[#fdecec] text-[#dc2626]' : undefined}
      onTutup={onTutup}
    >
      <div className="mt-3 space-y-3 text-left">
        <p className="text-sm text-[#667085]">
          {tujuan === 'nonaktif'
            ? `${p.nama_sesuai_ktp} tidak bisa mengajukan gadai dan membuka fitur gadai sampai diaktifkan lagi. Gadai yang sudah berjalan tetap tercatat.`
            : `${p.nama_sesuai_ktp} bisa kembali mengajukan gadai.`}
        </p>
        <label className="block space-y-1.5 text-xs font-semibold text-[#101828]">
          Alasan (wajib, minimal 5 karakter)
          <textarea
            rows={3}
            maxLength={200}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            className="w-full rounded-xl border border-[#e4e7ec] p-3 text-base font-normal sm:text-sm"
          />
        </label>
        <p className="text-xs text-[#667085]">Perubahan ini dicatat di jejak audit.</p>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onTutup} disabled={proses}>
            Batal
          </Button>
          <Button onClick={simpan} disabled={!cukup} loading={proses}>
            {tujuan === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan kembali'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function ProfilAnggotaPage() {
  const { id } = useParams();
  const [versi, setVersi] = useState(0);
  const { p, galat } = useProfil(id, versi);
  const [ubahStatus, setUbahStatus] = useState(false);
  const [tab, setTab] = useState('gadai');
  const [ktp, setKtp] = useState(false);
  const [hariIni] = useState(hariIniWib);
  useJudul('Profil Anggota', p ? `Anggota › ${p.kode_anggota} · ${p.nama_sesuai_ktp}` : 'Anggota');

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <Memuat />;

  const [labelAkun, warnaAkun] = AKUN[p.status_akun] ?? [p.status_akun, 'abu'];
  const statistik = [
    ['Gadai aktif', p.statistik.gadai_aktif],
    ['Total gadai', p.statistik.total_gadai],
    ['Pokok gadai aktif', formatRupiah(p.statistik.pokok_aktif), 'text-[#dc2626]'],
    ['Ditebus', p.statistik.ditebus, 'text-[#059638]'],
  ];

  const riwayat = {
    gadai: (
      <Tabel
        kosong="Belum pernah menggadai."
        kolom={[
          ['KODE', 'md:w-28'],
          ['BARANG'],
          ['POKOK', 'md:w-28'],
          ['PERIODE', 'md:w-28'],
          ['STATUS', 'md:w-24'],
        ]}
        baris={p.gadai.map((g) => {
          const [label, w] = statusGadai(g, hariIni);
          return {
            kunci: g.kode,
            ke: `/pengurus/pembayaran/${g.kode}`,
            sel: [
              <span key="k" className="font-semibold text-[#0b5d2a]">
                {g.kode}
              </span>,
              <span key="b" className="font-medium text-[#101828]">
                {g.nama_barang}
              </span>,
              <span key="p" className="font-medium text-[#101828]">
                {formatRupiah(g.pinjaman)}
              </span>,
              <span key="r" className="text-[#667085]">
                {periode(g)}
              </span>,
              <Tag key="s" warna={w}>
                {label}
              </Tag>,
            ],
          };
        })}
      />
    ),
    pengajuan: (
      <Tabel
        kosong="Belum ada pengajuan."
        kolom={[
          ['KODE', 'md:w-28'],
          ['BARANG'],
          ['DIMINTA', 'md:w-28'],
          ['DIAJUKAN', 'md:w-28'],
          ['STATUS', 'md:w-24'],
        ]}
        baris={p.pengajuan.map((q) => ({
          kunci: q.kode,
          ke: `/pengurus/pengajuan/${q.kode}`,
          sel: [
            <span key="k" className="font-semibold text-[#0b5d2a]">
              {q.kode}
            </span>,
            <span key="b" className="font-medium text-[#101828]">
              {q.nama_barang}
            </span>,
            <span key="p" className="font-medium text-[#101828]">
              {formatRupiah(q.pinjaman_diminta)}
            </span>,
            <span key="t" className="text-[#667085]">
              {tanggalPendek.format(new Date(q.diajukan_pada))}
            </span>,
            <span
              key="s"
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-semibold',
                STATUS_PENGAJUAN[q.status]?.kelas,
              )}
            >
              {STATUS_PENGAJUAN[q.status]?.label ?? q.status}
            </span>,
          ],
        }))}
      />
    ),
    pembayaran: (
      <Tabel
        kosong="Belum ada pembayaran bunga."
        kolom={[
          ['KUITANSI', 'md:w-32'],
          ['GADAI · BULAN'],
          ['NOMINAL', 'md:w-24'],
          ['TANGGAL', 'md:w-24'],
          ['STATUS', 'md:w-20'],
        ]}
        baris={p.pembayaran.map((b) => ({
          kunci: b.kode_kuitansi,
          ke: `/pengurus/pembayaran/${b.kode_gadai}`,
          sel: [
            <span key="k" className="font-semibold text-[#0b5d2a]">
              {b.kode_kuitansi}
            </span>,
            <span key="g" className="font-medium text-[#101828]">
              {b.kode_gadai} · bulan{' '}
              {b.bulan_dari === b.bulan_sampai ? b.bulan_dari : `${b.bulan_dari}–${b.bulan_sampai}`}
            </span>,
            <span key="n" className="font-medium text-[#101828]">
              {formatRupiah(b.nominal)}
            </span>,
            <span key="t" className="text-[#667085]">
              {tanggalPendek.format(new Date(b.tanggal_bayar))}
            </span>,
            <Tag key="s" warna={b.status === 'valid' ? 'hijau' : 'abu'}>
              {b.status === 'valid' ? 'Sah' : 'Batal'}
            </Tag>,
          ],
        }))}
      />
    ),
  };

  return (
    <div className="space-y-4">
      <section className={cn(kartu, 'flex flex-wrap items-center gap-3.5 p-4')}>
        <Link
          to="/pengurus/anggota"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#f5f7f6] px-3.5 text-xs font-semibold text-[#101828]"
        >
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Link>
        <span className="flex size-13 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading text-base font-bold text-[#0b5d2a]">
          {inisial(p.nama_sesuai_ktp)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-lg font-bold tracking-[-0.2px] wrap-break-word text-[#101828] sm:text-xl">
              {p.nama_sesuai_ktp}
            </h2>
            <Tag warna={warnaAkun}>Akun {labelAkun.toLowerCase()}</Tag>
          </div>
          <p className="text-xs font-medium text-[#667085]">
            {p.kode_anggota} · anggota sejak {sejak(p)}
            {p.diverifikasi_oleh_nama && ` · diterima oleh ${p.diverifikasi_oleh_nama}`}
          </p>
        </div>
        {['aktif', 'nonaktif'].includes(p.status_akun) && (
          <Button
            variant="outline"
            onClick={() => setUbahStatus(true)}
            className="rounded-full max-sm:w-full"
          >
            <UserCog className="size-4" aria-hidden />
            {p.status_akun === 'aktif' ? 'Nonaktifkan' : 'Aktifkan kembali'}
          </Button>
        )}
      </section>
      {ubahStatus && (
        <ModalStatus
          p={p}
          onTutup={() => setUbahStatus(false)}
          onBerhasil={() => {
            setUbahStatus(false);
            setVersi((v) => v + 1);
          }}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statistik.map(([label, nilai, kelas]) => (
          <div key={label} className="min-w-0 rounded-3xl bg-white p-4">
            <p className="truncate text-xs font-medium text-[#667085]">{label}</p>
            <p
              className={cn(
                'font-heading leading-7 font-bold tracking-[-0.2px] wrap-break-word text-[#101828]',
                ukuranAngka(nilai),
                kelas,
              )}
            >
              {nilai}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
        <section className={cn(kartu, 'min-w-0 flex-1 space-y-3')} aria-label="Riwayat">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">
              Riwayat {TAB.find(([k]) => k === tab)[1].toLowerCase()}
            </h2>
            <div role="tablist" className="flex gap-1 rounded-full bg-[#f5f7f6] p-1">
              {TAB.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={cn(
                    'min-h-11 rounded-full px-3.5 text-xs font-semibold',
                    tab === k ? warna.gelap : 'text-[#667085]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {riwayat[tab]}
        </section>

        <aside className={cn(kartu, 'space-y-2.5 xl:w-75 xl:shrink-0')} aria-label="Data anggota">
          <h2 className="font-heading text-base font-bold text-[#101828]">Data pribadi minimal</h2>
          <dl className="space-y-2.5">
            <Baris label="Nama sesuai KTP">{p.nama_sesuai_ktp}</Baris>
            <Baris label="NIK">{p.nik_tersamar ?? '–'}</Baris>
            <Baris label="Alamat">{p.alamat}</Baris>
            <Baris label="Nomor HP">{p.nomor_telepon}</Baris>
          </dl>
          {p.ktp_berkas_id && (
            <>
              <div className="flex items-center gap-2">
                <p className="flex-1 text-sm text-[#667085]">Foto KTP</p>
                <button
                  type="button"
                  onClick={() => setKtp(!ktp)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#101828]"
                >
                  <Lock className="size-4" aria-hidden /> {ktp ? 'Tutup' : 'Lihat'} foto KTP
                </button>
              </div>
              {ktp && <FotoKtp berkasId={p.ktp_berkas_id} />}
            </>
          )}
          <p className="flex items-start gap-2.5 rounded-xl bg-[#f5f7f6] px-3 py-2.5 text-xs font-medium text-[#101828]">
            <Lock className="mt-px size-4 shrink-0" aria-hidden />
            NIK hanya tersimpan tersamar. Foto KTP berkas privat, hanya dibuka bila perlu.
          </p>
          <hr className="border-[#e4e7ec]" />
          <h2 className="font-heading text-base font-bold text-[#101828]">Akun login</h2>
          <dl className="space-y-2.5">
            <Baris label="Nama pengguna">{p.username ?? '-'}</Baris>
            <Baris label="Terdaftar">{formatTanggal(p.dibuat_pada)}</Baris>
          </dl>
          <Link to="/pengurus/anggota" className={cn(pill, warna.soft, 'w-full xl:hidden')}>
            Kembali ke daftar
          </Link>
        </aside>
      </div>
    </div>
  );
}
