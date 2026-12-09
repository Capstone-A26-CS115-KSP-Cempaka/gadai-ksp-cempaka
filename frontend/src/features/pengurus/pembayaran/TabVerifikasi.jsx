import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ambilBukti, ambilTransaksi, kunciBaru, verifikasiBukti } from './api';
import { ModalAlasan, muat, Panel, PanelBerhasil } from './bagian';
import { CekBukti } from './CekBukti';
import { teksBulan } from './hitung';

/**
 * Tab Verifikasi transfer (Figma 975-8129, FR-48): antrean bukti dari aplikasi anggota (terlama
 * dulu) + yang selesai hari ini; panel kanan = Cek bukti transfer yang sama dengan P4t.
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

function BarisBukti({ b, aktif, onPilih, selesai }) {
  // Yang sudah selesai hanya ditampilkan; tidak bisa dibuka lagi.
  const Tag = selesai ? 'div' : 'button';
  return (
    <li>
      <Tag
        {...(!selesai && { type: 'button', onClick: onPilih })}
        aria-current={aktif || undefined}
        className={cn(
          'flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-2.5 text-left',
          aktif ? 'border-[#059638] bg-[#e7f6ec]' : 'border-transparent bg-[#f5f7f6]',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[#101828]">
            {b.transaksi.anggota}
          </span>
          <span className="block truncate text-xs text-[#667085]">
            {b.kode} · {selesai && b.status === 'ditolak' ? b.alasan_tolak : keterangan(b)}
          </span>
        </span>
        <span className="text-right">
          <span className="block text-sm font-semibold text-[#101828]">
            {formatRupiah(b.nominal_transfer)}
          </span>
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
            <span className="block text-xs text-[#667085]">dikirim {jam(b.diunggah_pada)}</span>
          )}
        </span>
      </Tag>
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
      judul={`${b.kode} · ${b.transaksi.anggota}`}
      sub={`${b.transaksi.kode} · ${b.transaksi.nama_barang} · ${keterangan(b)}`}
      onTutup={onTutup}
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
          keterangan={`${b.kode} · ${b.transaksi.anggota}. Anggota menerima notifikasi berisi alasan ini.`}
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
  const [menunggu, setMenunggu] = useState(null);
  const [selesai, setSelesai] = useState([]);
  const [galat, setGalat] = useState('');
  const pilihId = Number(params.get('bukti')) || null;

  const muatUlang = useCallback(() => {
    const hari = hariIniWib();
    const hariIni = (b) => b.diverifikasi_pada?.slice(0, 10) === hari;
    Promise.all([ambilBukti('menunggu'), ambilBukti('diterima'), ambilBukti('ditolak')]).then(
      ([m, d, t]) => {
        setMenunggu([...m].sort((a, b) => a.diunggah_pada.localeCompare(b.diunggah_pada)));
        setSelesai(
          [...d, ...t]
            .filter(hariIni)
            .sort((a, b) => b.diverifikasi_pada.localeCompare(a.diverifikasi_pada)),
        );
        setGalat('');
      },
      (e) => setGalat(e.message),
    );
  }, []);
  useEffect(muatUlang, [muatUlang]);

  const pilih = (id) =>
    setParams(id ? { tab: 'verifikasi', bukti: String(id) } : { tab: 'verifikasi' });
  // Setelah diterima, bukti pindah ke "selesai"; tetap dicari di sana agar layar berhasil tampil.
  const dipilih = pilihId && [...(menunggu ?? []), ...selesai].find((b) => b.id === pilihId);

  return (
    <div
      className={cn(
        'grid grid-cols-1 items-start gap-4',
        dipilih && 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
      )}
    >
      <section
        aria-label="Bukti menunggu verifikasi"
        className={cn('space-y-3 rounded-3xl bg-white p-5', dipilih && 'max-lg:hidden')}
      >
        <div>
          <h2 className="font-heading text-base font-bold text-[#101828]">
            Bukti menunggu verifikasi
          </h2>
          <p className="text-xs text-[#667085]">Dari aplikasi anggota · urut terlama</p>
        </div>
        {galat && <Alert variant="error">{galat}</Alert>}
        {!menunggu && !galat && muat}
        {menunggu && (
          <>
            <p className="text-xs font-semibold tracking-[0.6px] text-[#667085] uppercase">
              Menunggu · {menunggu.length}
            </p>
            {menunggu.length === 0 && (
              <p className="py-4 text-center text-sm text-[#667085]">Tidak ada bukti menunggu.</p>
            )}
            <ul className="space-y-2">
              {menunggu.map((b) => (
                <BarisBukti key={b.id} b={b} aktif={b.id === pilihId} onPilih={() => pilih(b.id)} />
              ))}
            </ul>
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
          </>
        )}
      </section>
      {dipilih && (
        <PanelBukti
          key={dipilih.id}
          b={dipilih}
          onTutup={() => pilih(null)}
          onSelesai={() => {
            muatUlang();
            onBerubah();
          }}
        />
      )}
    </div>
  );
}
