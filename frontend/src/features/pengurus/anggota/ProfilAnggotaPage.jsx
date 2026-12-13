import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Lock, UserCog } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useJudul } from '@/features/anggota/useJudul';
import { STATUS as STATUS_PENGAJUAN } from '@/features/anggota/pengajuan/status';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { api } from '@/api/axios';
import { KepalaAlur } from '../alur';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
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

const HALAMAN = [
  ['ringkasan', 'Ringkasan'],
  ['riwayat', 'Riwayat'],
  ['data', 'Data diri'],
];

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
 * Figma S-34 (Ringkasan), S-35 (Riwayat gadai/pengajuan/pembayaran), S-35b (Data diri).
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
  // Kembali ke halaman & pencarian daftar anggota sebelumnya (dikirim lewat state tautan).
  const kembali = useLocation().state?.kembali ?? '/pengurus/anggota';
  const [versi, setVersi] = useState(0);
  const { p, galat } = useProfil(id, versi);
  const [ubahStatus, setUbahStatus] = useState(false);
  // Bagian, jenis riwayat, dan halaman di URL (?bagian=, ?riwayat=, ?hal=) supaya kembali dari
  // detail gadai/pengajuan tetap di tempat yang sama, seperti Pemantauan.
  const lokasi = useLocation();
  const [params, setParams] = useSearchParams();
  const halaman = HALAMAN.some(([k]) => k === params.get('bagian'))
    ? params.get('bagian')
    : 'ringkasan';
  const tab = TAB.some(([k]) => k === params.get('riwayat')) ? params.get('riwayat') : 'gadai';
  const hal = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [ktp, setKtp] = useState(false);
  const [hariIni] = useState(hariIniWib);
  const refRiwayat = useRef(null);
  useJudul('Profil Anggota', p ? `${p.kode_anggota}, ${p.nama_sesuai_ktp}` : 'Anggota');

  // State tautan (alamat kembali ke daftar) ikut dibawa saat URL diganti.
  const ke = (ubah) => {
    const q = new URLSearchParams(params);
    for (const [k, v] of Object.entries(ubah)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    setParams(q, { replace: true, state: lokasi.state });
  };
  const gantiHalaman = (n) => {
    ke({ hal: n > 1 ? String(n) : '' });
    refRiwayat.current?.scrollIntoView({ block: 'start' });
  };

  // Riwayat per halaman dari server (20 per halaman), dimuat saat bagian Riwayat dibuka.
  const [riwayatHasil, setRiwayatHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const kunciRiwayat = `${id}|${tab}|${hal}|${versi}`;
  useEffect(() => {
    if (halaman !== 'riwayat') return;
    let usang = false;
    const k = `${id}|${tab}|${hal}|${versi}`;
    api
      .get(`/anggota/${id}/riwayat`, { params: { jenis: tab, page: hal, limit: PER_HALAMAN } })
      .then(
        (r) => !usang && setRiwayatHasil({ kunci: k, d: r.data }),
        (e) => !usang && setRiwayatHasil({ kunci: k, galat: e.message }),
      );
    return () => {
      usang = true;
    };
  }, [id, tab, hal, versi, halaman]);
  const riwayatKini = riwayatHasil?.kunci === kunciRiwayat ? riwayatHasil : null;
  const halamanTerakhir = riwayatKini?.d?.meta.total_halaman;
  // ?hal= melewati halaman terakhir → pindah ke halaman terakhir (sama dengan Pemantauan).
  useEffect(() => {
    if (halamanTerakhir && hal > halamanTerakhir) {
      const q = new URLSearchParams(params);
      if (halamanTerakhir > 1) q.set('hal', String(halamanTerakhir));
      else q.delete('hal');
      setParams(q, { replace: true, state: lokasi.state });
    }
  }, [hal, halamanTerakhir, params, setParams, lokasi.state]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <Memuat />;

  const [labelAkun, warnaAkun] = AKUN[p.status_akun] ?? [p.status_akun, 'abu'];
  const statistik = [
    ['Gadai aktif', p.statistik.gadai_aktif],
    ['Total gadai', p.statistik.total_gadai],
    ['Pokok gadai aktif', formatRupiah(p.statistik.pokok_aktif), 'text-[#dc2626]'],
    ['Ditebus', p.statistik.ditebus, 'text-[#059638]'],
  ];

  // Satu pembangun per jenis: hanya tabel jenis yang dibuka yang dibuat, karena bentuk barisnya
  // berbeda (mis. baris gadai tidak punya diajukan_pada/tanggal_bayar).
  const tabelRiwayat = {
    gadai: (daftar) => (
      <Tabel
        kosong="Belum pernah menggadai."
        kolom={[
          ['KODE', 'md:w-28'],
          ['BARANG'],
          ['POKOK', 'md:w-28'],
          ['PERIODE', 'md:w-28'],
          ['STATUS', 'md:w-24'],
        ]}
        baris={daftar.map((g) => {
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
    pengajuan: (daftar) => (
      <Tabel
        kosong="Belum ada pengajuan."
        kolom={[
          ['KODE', 'md:w-28'],
          ['BARANG'],
          ['DIMINTA', 'md:w-28'],
          ['DIAJUKAN', 'md:w-28'],
          ['STATUS', 'md:w-24'],
        ]}
        baris={daftar.map((q) => ({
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
    pembayaran: (daftar) => (
      <Tabel
        kosong="Belum ada pembayaran bunga."
        kolom={[
          ['KUITANSI', 'md:w-32'],
          ['GADAI, BULAN'],
          ['NOMINAL', 'md:w-24'],
          ['TANGGAL', 'md:w-24'],
          ['STATUS', 'md:w-20'],
        ]}
        baris={daftar.map((b) => ({
          kunci: b.kode_kuitansi,
          ke: `/pengurus/pembayaran/${b.kode_gadai}`,
          sel: [
            <span key="k" className="font-semibold text-[#0b5d2a]">
              {b.kode_kuitansi}
            </span>,
            <span key="g" className="font-medium text-[#101828]">
              {b.kode_gadai}, bulan{' '}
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

  const aktif = p.barang_aktif;
  const tabs = (
    <div role="tablist" className="flex gap-1 rounded-full bg-white p-1 max-sm:w-full">
      {HALAMAN.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={halaman === k}
          onClick={() => halaman !== k && ke({ bagian: k === 'ringkasan' ? '' : k, hal: '' })}
          className={cn(
            'min-h-10 rounded-full px-4 text-sm font-semibold',
            halaman === k ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <KepalaAlur label="Anggota" ke={kembali} kanan={tabs} />

      <section className={cn(kartu, 'flex flex-wrap items-center gap-3.5 p-4 sm:p-5')}>
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading text-lg font-bold text-[#0b5d2a]">
          {inisial(p.nama_sesuai_ktp)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-lg font-bold tracking-[-0.2px] wrap-break-word text-[#101828] sm:text-xl">
              {p.nama_sesuai_ktp}
            </h2>
            <Tag warna={warnaAkun}>{labelAkun}</Tag>
          </div>
          <p className="text-sm text-[#667085]">
            {p.kode_anggota}, anggota sejak {sejak(p)}
            {p.diverifikasi_oleh_nama && `, diterima oleh ${p.diverifikasi_oleh_nama}`}
          </p>
        </div>
        {['aktif', 'nonaktif'].includes(p.status_akun) && (
          <button
            type="button"
            onClick={() => setUbahStatus(true)}
            className={cn(pill, warna.soft, 'max-sm:w-full')}
          >
            <UserCog className="size-4" aria-hidden />
            {p.status_akun === 'aktif' ? 'Nonaktifkan' : 'Aktifkan kembali'}
          </button>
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

      {halaman === 'ringkasan' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statistik.map(([label, nilai, kelas]) => (
              <div key={label} className="min-w-0 rounded-3xl bg-white p-4 sm:p-5">
                <p className="truncate text-sm text-[#667085]">{label}</p>
                <p
                  className={cn(
                    'mt-1 font-heading leading-7 font-bold tracking-[-0.2px] wrap-break-word text-[#101828]',
                    ukuranAngka(nilai),
                    kelas,
                  )}
                >
                  {nilai}
                </p>
              </div>
            ))}
          </div>
          <section className={cn(kartu, 'space-y-3 p-4 sm:p-5')} aria-label="Barang gadai aktif">
            <h2 className="font-heading text-base font-bold text-[#101828]">Barang gadai aktif</h2>
            {aktif.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#667085]">Tidak ada gadai aktif.</p>
            ) : (
              <ul className="space-y-2">
                {aktif.map((g) => {
                  const [label, w] = statusGadai(g, hariIni);
                  return (
                    <li key={g.kode}>
                      <Link
                        to={`/pengurus/pembayaran/${g.kode}`}
                        className="flex min-h-16 items-center gap-3 rounded-2xl bg-[#f5f7f6] px-3.5 py-2.5 hover:bg-[#eef1ef]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-[#101828] sm:truncate">
                            {g.nama_barang}
                          </span>
                          <span className="block text-xs text-[#667085] sm:truncate">
                            {g.kode}, jatuh tempo {formatTanggal(g.jatuh_tempo)}
                          </span>
                          {/* HP (Figma MS-34): pokok dan status di bawah nama barang. */}
                          <span className="block text-xs text-[#667085] sm:hidden">
                            Pokok {formatRupiah(g.pinjaman)}
                          </span>
                          <span className="mt-1 block sm:hidden">
                            <Tag warna={w}>{label}</Tag>
                          </span>
                        </span>
                        <span className="hidden text-sm font-semibold text-[#101828] sm:block">
                          {formatRupiah(g.pinjaman)}
                        </span>
                        <span className="max-sm:hidden">
                          <Tag warna={w}>{label}</Tag>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {halaman === 'riwayat' && (
        <section
          ref={refRiwayat}
          className={cn(kartu, 'min-w-0 scroll-mt-4 space-y-3 p-4 sm:p-5')}
          aria-label="Riwayat"
        >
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
                  onClick={() => tab !== k && ke({ riwayat: k === 'gadai' ? '' : k, hal: '' })}
                  className={cn(
                    'min-h-10 rounded-full px-3.5 text-xs font-semibold',
                    tab === k ? warna.gelap : 'text-[#667085]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {riwayatKini?.galat && <Alert variant="error">{riwayatKini.galat}</Alert>}
          {!riwayatKini && <Memuat />}
          {riwayatKini?.d && !(halamanTerakhir && hal > halamanTerakhir) && (
            <>
              {tabelRiwayat[tab](riwayatKini.d.data)}
              {riwayatKini.d.data.length > 0 && (
                <Paginasi
                  halaman={Math.min(hal, halamanTerakhir)}
                  jumlah={riwayatKini.d.meta.total}
                  onGanti={gantiHalaman}
                  satuan="baris"
                  label="Halaman riwayat"
                />
              )}
            </>
          )}
        </section>
      )}

      {halaman === 'data' && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className={cn(kartu, 'space-y-3 p-4 sm:p-5')} aria-label="Data pribadi">
            <h2 className="font-heading text-base font-bold text-[#101828]">
              Data pribadi minimal
            </h2>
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
                    className={cn(pill, warna.soft, 'min-h-10 px-4 text-xs')}
                  >
                    <Lock className="size-4" aria-hidden /> {ktp ? 'Tutup' : 'Lihat'}
                  </button>
                </div>
                {ktp && <FotoKtp berkasId={p.ktp_berkas_id} />}
              </>
            )}
            <p className="flex items-start gap-2.5 rounded-xl bg-[#f5f7f6] px-3 py-2.5 text-xs font-medium text-[#101828]">
              <Lock className="mt-px size-4 shrink-0" aria-hidden />
              NIK hanya tersimpan tersamar. Foto KTP berkas privat, hanya dibuka bila perlu.
            </p>
          </section>
          <section className={cn(kartu, 'space-y-3 p-4 sm:p-5')} aria-label="Akun login">
            <h2 className="font-heading text-base font-bold text-[#101828]">Akun login</h2>
            <dl className="space-y-2.5">
              <Baris label="Nama pengguna">{p.username ?? '-'}</Baris>
              <Baris label="Status akun">{labelAkun}</Baris>
              <Baris label="Terdaftar">{formatTanggal(p.dibuat_pada)}</Baris>
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
