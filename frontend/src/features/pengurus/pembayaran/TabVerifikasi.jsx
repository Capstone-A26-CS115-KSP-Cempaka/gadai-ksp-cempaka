import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { formatRupiah } from '@/lib/format';
import { ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { pill, warna } from '../verifikasi/gaya';
import { ambilBukti, ambilBuktiHalaman, ambilTransaksi, kunciBaru, verifikasiBukti } from './api';
import { ModalAlasan, muat, Panel, PanelBerhasil } from './bagian';
import { CekBukti } from './CekBukti';
import { teksBulan } from './hitung';

/**
 * Tab Verifikasi transfer (Figma S-26, FR-48): antrean bukti dari aplikasi anggota (terlama
 * dulu, 20 per halaman, ?hal= di URL) + yang selesai hari ini; Cek bukti membuka layar penuh
 * (S-27) yang sama dengan S-20t.
 * Penanggung jawab: Daniel.
 */

const ALASAN_TOLAK = [
  'Nominal tidak sesuai tagihan',
  'Dana belum masuk di mutasi',
  'Rekening tujuan salah',
  'Foto bukti tidak terbaca',
  'Lainnya',
];
const ALASAN_ULANG = ['Kirim ulang foto bukti yang jelas', 'Lainnya'];
const jam = (iso) => iso?.slice(11, 16).replace(':', '.') ?? '';
const keterangan = (b) =>
  b.jenis === 'tebus' ? 'tebus' : `bunga bulan ${teksBulan(b.bulan_dari, b.bulan_sampai)}`;

function BarisBukti({ b, onPilih, selesai }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] px-3.5 py-3 max-sm:flex-col max-sm:items-stretch max-sm:py-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8f0fe] text-[#2563eb] max-sm:self-start">
        <ImageIcon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#101828]">{b.transaksi.anggota}</p>
        <p className="truncate text-xs text-[#667085]">
          {b.kode}, {b.transaksi.kode},{' '}
          {selesai && b.status === 'ditolak' ? b.alasan_tolak : keterangan(b)}
        </p>
      </div>
      <div className="shrink-0 text-right max-sm:text-left sm:w-28 sm:text-left">
        <p className="text-sm font-semibold text-[#101828]">{formatRupiah(b.nominal_transfer)}</p>
        {selesai ? (
          <span
            className={cn(
              'mt-0.5 inline-block rounded-full px-2 text-xs font-semibold',
              b.status === 'diterima'
                ? 'bg-[#e7f6ec] text-[#067647]'
                : 'bg-[#fdecec] text-[#dc2626]',
            )}
          >
            {b.status === 'diterima' ? 'Diterima' : 'Ditolak'}
          </span>
        ) : (
          <p className="text-xs text-[#667085]">dikirim {jam(b.diunggah_pada)}</p>
        )}
      </div>
      {/* Yang sudah selesai hanya ditampilkan; tidak bisa dibuka lagi. */}
      {!selesai && (
        <button
          type="button"
          onClick={onPilih}
          className={cn(pill, warna.lime, 'h-10 px-4 max-sm:h-11')}
        >
          Cek bukti
        </button>
      )}
    </li>
  );
}

/** Panel satu bukti: muat transaksi (tanggal gadai) lalu Cek bukti; terima / tolak / minta ulang. */
function PanelBukti({ b, onTutup, onSelesai }) {
  const [t, setT] = useState(null);
  const [galat, setGalat] = useState('');
  const [proses, setProses] = useState(false);
  const [modal, setModal] = useState(null);
  const [hasil, setHasil] = useState(null);
  const kunci = useRef(kunciBaru());

  useEffect(() => {
    let batal = false;
    ambilTransaksi(b.transaksi.kode).then(
      (d) => !batal && setT(d),
      (e) => !batal && setGalat(e.message),
    );
    return () => {
      batal = true;
    };
  }, [b.transaksi.kode]);

  const terima = async (jamMutasi) => {
    setProses(true);
    setGalat('');
    try {
      const r = await verifikasiBukti(
        b.id,
        { aksi: 'terima', mutasi_dikonfirmasi: true, jam_mutasi: jamMutasi },
        kunci.current,
      );
      setHasil(r.hasil);
      onSelesai();
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses(false);
    }
  };
  const tolak = async (alasan) => {
    await verifikasiBukti(b.id, { aksi: 'tolak', alasan }, kunciBaru());
    setModal(null);
    onSelesai();
    onTutup();
  };

  if (hasil) {
    return (
      <PanelBerhasil
        kode={b.transaksi.kode}
        anggota={b.transaksi.anggota}
        hasil={hasil}
        tebus={b.jenis === 'tebus'}
        lanjut="Lanjut ke bukti berikutnya"
        onLanjut={onTutup}
      />
    );
  }
  return (
    <Panel
      judul={`${b.kode}, ${b.transaksi.anggota}`}
      sub={`${b.transaksi.kode}, ${b.transaksi.nama_barang}, ${keterangan(b)}`}
      onTutup={onTutup}
      kembali="Daftar bukti"
      onKembali={onTutup}
      langkah={['Cek bukti', 'Keputusan', 'Konfirmasi']}
      aktif={modal ? 2 : 1}
      lebar
    >
      {!t && (galat ? <Alert variant="error">{galat}</Alert> : <div className="py-10">{muat}</div>)}
      {t && (
        <CekBukti
          key={b.id}
          foto={{ berkasId: b.berkas_id }}
          bukti={{
            nominal: b.nominal_transfer,
            rekening: b.rekening_tujuan,
            tanggal: b.tanggal_transfer,
            pengirim: b.nama_pengirim,
            noRef: b.no_referensi,
          }}
          sistem={{
            nominal: b.nominal_tagihan,
            rekening: b.rekening_tujuan,
            tanggalGadai: t.tanggal_gadai,
            anggota: b.transaksi.anggota,
          }}
          catatan={b.catatan}
          labelTerima="Terima & catat"
          proses={proses}
          galat={galat}
          onTerima={terima}
          onTolak={() => setModal('tolak')}
          onMintaUlang={() => setModal('ulang')}
        />
      )}
      {modal && (
        <ModalAlasan
          judul={modal === 'tolak' ? 'Tolak bukti transfer' : 'Minta bukti ulang'}
          keterangan={`${b.kode}, ${b.transaksi.anggota}. Anggota menerima notifikasi berisi alasan ini.`}
          pilihan={modal === 'tolak' ? ALASAN_TOLAK : ALASAN_ULANG}
          tombol={modal === 'tolak' ? 'Tolak bukti' : 'Kirim permintaan'}
          onBatal={() => setModal(null)}
          onKirim={tolak}
        />
      )}
    </Panel>
  );
}

/** @param {{ onBerubah: () => void }} props dipanggil setelah verifikasi (badge tab) */
export function TabVerifikasi({ onBerubah }) {
  const [params, setParams] = useSearchParams();
  // Antrean Menunggu per halaman dari server (aturan Pemantauan: 20 per halaman, ?hal= di URL).
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [hasil, setHasil] = useState(null); // { kunci, menunggu: { data, meta }, selesai } | { kunci, galat }
  const [muatUlang, setMuatUlang] = useState(0);
  const refDaftar = useRef(null);
  const pilihId = Number(params.get('bukti')) || null;

  useEffect(() => {
    let usang = false;
    // "Selesai hari ini" disaring & diurutkan server (diverifikasi sejak 00.00 WIB, terbaru dulu).
    Promise.all([
      ambilBuktiHalaman('menunggu', halaman, PER_HALAMAN),
      ambilBukti('selesai_hari_ini'),
    ]).then(
      ([menunggu, selesai]) => !usang && setHasil({ kunci: halaman, menunggu, selesai }),
      (e) => !usang && setHasil({ kunci: halaman, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [halaman, muatUlang]);
  const kini = hasil?.kunci === halaman ? hasil : null;
  const menunggu = kini?.menunggu?.data;
  const meta = kini?.menunggu?.meta;
  const selesai = kini?.selesai ?? [];
  const halamanTerakhir = meta?.total_halaman;

  // ?hal= melewati halaman terakhir (mis. bukti terakhir di halaman itu baru diverifikasi).
  useEffect(() => {
    if (!pilihId && halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [pilihId, halaman, halamanTerakhir, params, setParams]);

  // Membuka/menutup bukti mempertahankan halaman daftar.
  const pilih = (id) => {
    const p = new URLSearchParams(params);
    p.set('tab', 'verifikasi');
    if (id) p.set('bukti', String(id));
    else p.delete('bukti');
    setParams(p);
  };
  const gantiHalaman = (n) => {
    const p = new URLSearchParams(params);
    if (n > 1) p.set('hal', String(n));
    else p.delete('hal');
    setParams(p, { replace: true });
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // Setelah diterima, bukti pindah ke "selesai"; tetap dicari di sana agar layar berhasil tampil.
  const dipilih = pilihId && [...(menunggu ?? []), ...selesai].find((b) => b.id === pilihId);

  if (dipilih)
    return (
      <PanelBukti
        key={dipilih.id}
        b={dipilih}
        onTutup={() => pilih(null)}
        onSelesai={() => {
          setMuatUlang((n) => n + 1);
          onBerubah();
        }}
      />
    );

  return (
    <section
      ref={refDaftar}
      aria-label="Bukti menunggu verifikasi"
      className="scroll-mt-4 space-y-3 rounded-3xl bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-lg font-bold text-[#101828]">Bukti menunggu verifikasi</h2>
        <p className="text-xs text-[#667085]">Dari aplikasi anggota, urut terlama</p>
      </div>
      {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
      {!kini && <div className="py-6">{muat}</div>}
      {menunggu?.length === 0 && halaman <= halamanTerakhir && (
        <div className="flex flex-col items-center px-4 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
            <ImageIcon className="size-6" aria-hidden />
          </span>
          <p className="mt-4 font-heading font-bold text-[#101828]">Belum ada bukti transfer</p>
          <p className="mt-1 max-w-sm text-sm text-[#667085]">
            Bukti transfer yang dikirim anggota dari aplikasi akan muncul di sini untuk dicek.
          </p>
        </div>
      )}
      {menunggu?.length > 0 && (
        <>
          <ul className="space-y-2">
            {menunggu.map((b) => (
              <BarisBukti key={b.id} b={b} onPilih={() => pilih(b.id)} />
            ))}
          </ul>
          <Paginasi
            halaman={Math.min(halaman, halamanTerakhir)}
            jumlah={meta.total}
            onGanti={gantiHalaman}
            satuan="bukti"
            label="Halaman bukti menunggu"
          />
        </>
      )}
      {selesai.length > 0 && (
        <>
          <p className="pt-2 text-xs font-semibold tracking-[0.6px] text-[#667085] uppercase">
            Selesai hari ini
          </p>
          <ul className="space-y-2">
            {selesai.map((b) => (
              <BarisBukti key={b.id} b={b} selesai />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
