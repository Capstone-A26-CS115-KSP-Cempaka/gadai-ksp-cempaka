import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Camera, ChevronDown, Gem, Info, Minus, Plus, Save } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  ambilTagihanTebus,
  ambilTransaksi,
  bayarBunga,
  bayarTransfer,
  daftarRekeningAktif,
  kunciBaru,
  tebus,
} from './api';
import {
  BarisNilai,
  InputRupiah,
  Kembalian,
  KotakGelap,
  masukan,
  muat,
  Panel,
  PanelBerhasil,
  PilihMetode,
  TombolAksi,
  judulLangkah,
} from './bagian';
import { CekBukti } from './CekBukti';
import { ModalKoreksi, RiwayatSingkat } from './KoreksiTransaksi';
import { PilihanBulat } from '../PilihanBulat';
import { PilihTanggal } from '../PilihTanggal';
import { pill, warna } from '../verifikasi/gaya';
import { selisihHari, teksBulan } from './hitung';

/**
 * Alur satu tagihan (Figma S-17..S-25): pilih → bayar bunga (jumlah bulan, cara bayar, cek) /
 * tebus (rincian, cara bayar, serah terima, konfirmasi) → nota. Semua nominal dihitung ulang dan divalidasi server; panel mengirim nominal
 * yang dilihat pengurus agar tagihan yang berubah ditolak (409). Penanggung jawab: Daniel.
 */

const MAKS_BULAN = 12;
const MAKS_FOTO = 2 * 1024 * 1024;
const TAHAP_BUNGA = ['Jumlah bulan', 'Pembayaran', 'Cek & simpan'];
const TAHAP_BUNGA_TRANSFER = ['Jumlah bulan', 'Pembayaran', 'Cek bukti', 'Konfirmasi'];
const TAHAP_TEBUS = ['Rincian', 'Pembayaran', 'Serah terima', 'Konfirmasi'];
const TAHAP_TEBUS_TRANSFER = ['Rincian', 'Pembayaran', 'Cek bukti', 'Serah terima', 'Konfirmasi'];
const SERAH = [
  ['identitas', 'Identitas anggota dicocokkan'],
  ['barang', 'Barang diambil dari gudang'],
  ['kondisi', 'Anggota memeriksa kondisi barang'],
];

/** Kartu pilihan S-17 (Bayar bunga / Tebus barang). */
function KartuPilihan({ ikon: Ikon, judul, sub, nominal, onPilih, nonaktif }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#e4e7ec] p-4">
      <span className="flex size-10 items-center justify-center rounded-full bg-[#e7f6ec] text-[#0b5d2a]">
        <Ikon className="size-4.5" aria-hidden />
      </span>
      <div>
        <p className="font-heading font-bold text-[#101828]">{judul}</p>
        <p className="mt-1 font-heading text-xl font-bold text-[#101828]">
          {formatRupiah(nominal)}
        </p>
        <p className="mt-1 text-xs text-[#667085]">{sub}</p>
      </div>
      <button
        type="button"
        onClick={onPilih}
        disabled={nonaktif}
        className={cn(pill, warna.lime, 'w-full')}
      >
        Pilih
      </button>
    </div>
  );
}

/** Rekening tujuan + foto bukti + isian sesuai bukti (P3t, juga tebus transfer). */
function IsianTransfer({ isi, ubah, rekening, tagihan }) {
  const [galat, setGalat] = useState('');
  const pilihFoto = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png'].includes(f.type)) return setGalat('Bukti harus JPG atau PNG.');
    if (f.size > MAKS_FOTO) return setGalat('Ukuran foto maksimal 2 MB.');
    setGalat('');
    if (isi.url) URL.revokeObjectURL(isi.url);
    ubah({ file: f, url: URL.createObjectURL(f) });
  };
  return (
    <>
      <div>
        <label htmlFor="rekening" className="mb-1.5 block text-xs font-semibold text-[#101828]">
          Rekening tujuan
        </label>
        <PilihanBulat
          id="rekening"
          label="Rekening tujuan"
          penuh
          saringan={false}
          disabled={!rekening?.length}
          value={isi.rekeningId}
          onChange={(rekeningId) => ubah({ rekeningId })}
          pilihan={
            !rekening
              ? [{ nilai: '', label: 'Memuat rekening…' }]
              : rekening.length === 0
                ? [{ nilai: '', label: 'Belum ada rekening aktif' }]
                : rekening.map((r) => ({
                    nilai: String(r.id),
                    label: `${r.nama_bank} ${r.nomor_rekening}, ${r.atas_nama}`,
                  }))
          }
        />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold text-[#101828]">Bukti transfer</p>
        <label
          className={cn(
            'flex min-h-24 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-3',
            isi.url ? 'border-[#059638] bg-[#e7f6ec]' : 'border-[#e4e7ec] bg-[#f5f7f6]',
          )}
        >
          <input
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            onChange={pilihFoto}
            className="sr-only"
          />
          {isi.url ? (
            <img src={isi.url} alt="" className="h-20 w-16 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full bg-white">
              <Camera className="size-5 text-[#0e2a1a]" aria-hidden />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[#101828]">
              {isi.file ? isi.file.name : 'Foto atau unggah bukti'}
            </span>
            <span className="block text-xs text-[#059638]">
              {isi.file ? 'Ganti foto' : 'JPG/PNG, maks 2 MB'}
            </span>
          </span>
        </label>
        {galat && <p className="mt-1 text-xs text-[#dc2626]">{galat}</p>}
      </div>
      <fieldset className="grid gap-2.5 sm:grid-cols-2">
        <legend className="mb-1.5 text-xs font-semibold text-[#101828]">Isi sesuai bukti</legend>
        <InputRupiah
          id="nominal-bukti"
          label="Nominal di bukti"
          nilai={isi.nominal}
          onUbah={(nominal) => ubah({ nominal })}
        />
        <div>
          <label
            htmlFor="tgl-transfer"
            className="mb-1.5 block text-xs font-semibold text-[#101828]"
          >
            Tanggal transfer
          </label>
          <PilihTanggal
            id="tgl-transfer"
            value={isi.tanggal}
            onChange={(tanggal) => ubah({ tanggal })}
            label="Tanggal transfer"
          />
        </div>
        <div>
          <label htmlFor="pengirim" className="mb-1.5 block text-xs font-semibold text-[#101828]">
            Nama pengirim
          </label>
          <input
            id="pengirim"
            value={isi.pengirim}
            maxLength={100}
            onChange={(e) => ubah({ pengirim: e.target.value })}
            className={masukan}
          />
        </div>
        <div>
          <label htmlFor="no-ref" className="mb-1.5 block text-xs font-semibold text-[#101828]">
            No. referensi (opsional)
          </label>
          <input
            id="no-ref"
            value={isi.noRef}
            maxLength={40}
            onChange={(e) => ubah({ noRef: e.target.value })}
            className={masukan}
          />
        </div>
      </fieldset>
      {isi.nominal !== tagihan && isi.nominal > 0 && (
        <p className="text-xs text-[#dc2626]">
          Nominal di bukti berbeda dari tagihan {formatRupiah(tagihan)}; akan ditandai di langkah
          cek.
        </p>
      )}
    </>
  );
}

const siapTransfer = (isi) =>
  isi.rekeningId && isi.file && isi.nominal > 0 && isi.tanggal && isi.pengirim.trim().length >= 2;

/**
 * @param {{ kode: string, onTutup: () => void, onTersimpan: (ringkas: { kode: string, teks: string }) => void,
 *   onBerikutnya: () => void, adaBerikutnya: boolean, onJudul?: (sub: string) => void }} props
 */
export function PanelTagihan({ kode, onTutup, onTersimpan, onBerikutnya, adaBerikutnya, onJudul }) {
  const [d, setD] = useState(null);
  const [rincianTebus, setRincianTebus] = useState(null);
  const [galatMuat, setGalatMuat] = useState('');
  const [langkah, setLangkah] = useState('pilih');
  const [bulan, setBulan] = useState(1);
  const [metode, setMetode] = useState('tunai');
  const [uang, setUang] = useState(0);
  const [rekening, setRekening] = useState(null);
  const [isi, setIsi] = useState({
    rekeningId: '',
    file: null,
    url: null,
    nominal: 0,
    tanggal: hariIniWib(),
    pengirim: '',
    noRef: '',
  });
  const [jamMutasi, setJamMutasi] = useState('');
  const [serah, setSerah] = useState({});
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);
  const [koreksi, setKoreksi] = useState(false);
  const [versi, setVersi] = useState(0);
  // Satu Idempotency-Key per isian yang dikonfirmasi; retry / klik ganda memakai kunci yang sama.
  const kunci = useRef(kunciBaru());

  useEffect(() => {
    let batal = false;
    ambilTransaksi(kode).then(
      (t) => {
        if (batal) return;
        setD(t);
        onJudul?.(`${t.kode}, ${t.anggota.nama}, ${t.nama_barang}`);
        setBulan(Math.max(1, t.ringkasan.bulan_tertunggak));
      },
      (e) => !batal && setGalatMuat(e.message),
    );
    return () => {
      batal = true;
    };
  }, [kode, versi, onJudul]);

  // Nominal bunga, jatuh tempo baru, dan total tebus dihitung server; dimuat ulang tiap bulan berubah.
  const aktif = d?.status === 'gadai_aktif';
  useEffect(() => {
    if (!aktif) return;
    let batal = false;
    ambilTagihanTebus(kode, bulan).then(
      (r) => !batal && setRincianTebus(r),
      (e) => !batal && setGalat(e.message),
    );
    return () => {
      batal = true;
    };
  }, [kode, bulan, aktif]);

  useEffect(() => () => isi.url && URL.revokeObjectURL(isi.url), [isi.url]);

  useEffect(() => {
    if (metode !== 'transfer' || rekening) return;
    daftarRekeningAktif().then(
      (r) => {
        setRekening(r);
        setIsi((s) => ({ ...s, rekeningId: s.rekeningId || String(r[0]?.id ?? '') }));
      },
      (e) => setGalat(e.message),
    );
  }, [metode, rekening]);

  const terbayar = d?.ringkasan.bulan_terbayar ?? 0;
  // Pratinjau hanya dipakai bila cocok dengan jumlah bulan yang dipilih (bukan sisa muatan lama).
  const pratinjau =
    rincianTebus?.bayar_bunga?.jumlah_bulan === bulan ? rincianTebus.bayar_bunga : null;
  const tagihanBunga = pratinjau?.nominal ?? 0;
  const totalTebus = rincianTebus?.biaya_tebus ?? 0;
  const jenis =
    ['rincian', 'tebus', 'serah', 'cekTebus'].includes(langkah) ||
    (langkah === 'cekBukti' && isi.jenis === 'tebus')
      ? 'tebus'
      : 'bunga';
  const tagihan = jenis === 'tebus' ? totalTebus : tagihanBunga;
  const tempoBaru = pratinjau?.jatuh_tempo_baru;
  const rek = useMemo(
    () => rekening?.find((r) => String(r.id) === String(isi.rekeningId)),
    [rekening, isi.rekeningId],
  );

  const ke = (l) => {
    setGalat('');
    setLangkah(l);
  };
  const ubahIsi = (u) => setIsi((s) => ({ ...s, ...u }));
  const mulai = (j) => {
    kunci.current = kunciBaru();
    setMetode('tunai');
    setUang(0);
    setSerah({});
    // Isian bukti sengaja kosong: diketik dari foto agar bisa dibandingkan dengan sistem.
    ubahIsi({ jenis: j, nominal: 0, pengirim: '', noRef: '' });
    ke(j === 'tebus' ? 'rincian' : 'bulan');
  };

  const simpan = async (aksi, ringkasJenis) => {
    setProses(true);
    setGalat('');
    try {
      const r = await aksi();
      const h = r.hasil ?? r; // transfer: hasil verifikasi; tunai: hasil langsung
      setHasil({ ...h, jenis: ringkasJenis, kembalian: r.kembalian ?? null, metode: h.metode });
      onTersimpan({
        kode,
        teks:
          ringkasJenis === 'tebus'
            ? `${d.anggota.nama}, ${d.nama_barang} ditebus`
            : `${d.anggota.nama}, bunga bulan ${teksBulan(h.bulan_dari, h.bulan_sampai)} dibayar`,
      });
      ke('berhasil');
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses(false);
    }
  };

  const formTransfer = (jamMutasiIni, serahIni) => {
    const f = new FormData();
    f.append('gambar', isi.file);
    f.append('jenis', jenis);
    if (jenis === 'bunga') f.append('jumlah_bulan', String(bulan));
    f.append('rekening_tujuan_id', String(isi.rekeningId));
    f.append('nominal', String(tagihan));
    f.append('nominal_transfer', String(isi.nominal));
    f.append('tanggal_transfer', isi.tanggal);
    f.append('nama_pengirim', isi.pengirim.trim());
    if (isi.noRef.trim()) f.append('no_referensi', isi.noRef.trim());
    f.append('mutasi_dikonfirmasi', 'true');
    f.append('jam_mutasi', jamMutasiIni);
    if (serahIni) for (const [k] of SERAH) f.append(`serah_terima_${k}`, 'true');
    return f;
  };

  const kepala = d
    ? {
        judul: `${d.anggota.nama}, ${d.kode}`,
        sub: `${d.nama_barang}, pokok ${formatRupiah(d.pinjaman)}`,
      }
    : { judul: kode, sub: '' };
  const panel = (props) => <Panel {...kepala} onTutup={onTutup} {...props} />;

  if (!d) {
    return panel({
      children: galatMuat ? (
        <Alert variant="error">{galatMuat}</Alert>
      ) : (
        <div className="py-10">{muat}</div>
      ),
    });
  }
  if (d.status !== 'gadai_aktif' && langkah !== 'berhasil') {
    return panel({
      children: (
        <Alert variant="info">
          Transaksi berstatus{' '}
          {{ ditebus: 'Ditebus', dilelang: 'Dilelang', terjual: 'Terjual' }[d.status] ?? d.status};
          tidak ada tagihan.
        </Alert>
      ),
    });
  }

  // S-17 — pilih yang dibayar
  if (langkah === 'pilih') {
    const lewat = selisihHari(hariIniWib(), d.jatuh_tempo);
    return panel({
      chip:
        lewat > 0
          ? `Terlambat ${lewat} hari, tanpa denda`
          : `Jatuh tempo ${formatTanggal(d.jatuh_tempo)}`,
      chipMerah: lewat > 0,
      children: (
        <>
          {judulLangkah('Pilih yang dibayar')}
          {d.bukti_menunggu && (
            <Alert variant="info">
              Ada bukti transfer {d.bukti_menunggu.kode} menunggu verifikasi.{' '}
              <Link to="/pengurus/pembayaran?tab=verifikasi" className="font-semibold underline">
                Periksa di tab Verifikasi transfer
              </Link>{' '}
              sebelum mencatat pembayaran lain.
            </Alert>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <KartuPilihan
              ikon={Banknote}
              judul="Bayar bunga"
              sub={tempoBaru ? `Jatuh tempo maju ke ${formatTanggal(tempoBaru)}` : 'Menghitung…'}
              nominal={tagihanBunga}
              nonaktif={!!d.bukti_menunggu}
              onPilih={() => mulai('bunga')}
            />
            <KartuPilihan
              ikon={Gem}
              judul="Tebus barang"
              sub="Transaksi selesai, barang kembali"
              nominal={totalTebus}
              nonaktif={!!d.bukti_menunggu || !rincianTebus}
              onPilih={() => mulai('tebus')}
            />
          </div>
          <details className="group rounded-2xl bg-[#f5f7f6] px-4 py-3">
            <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between text-sm font-semibold text-[#101828]">
              Riwayat pembayaran
              <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-3 space-y-3">
              <RiwayatSingkat d={d} />
              <button
                type="button"
                onClick={() => setKoreksi(true)}
                className="min-h-11 rounded-full border border-[#e4e7ec] bg-white px-4 text-xs font-semibold text-[#101828] hover:bg-[#eef1ef]"
              >
                Koreksi data transaksi
              </button>
            </div>
          </details>
          {koreksi && (
            <ModalKoreksi
              d={d}
              onTutup={() => setKoreksi(false)}
              onTersimpan={() => {
                setKoreksi(false);
                setVersi((v) => v + 1);
              }}
            />
          )}
        </>
      ),
    });
  }

  const tahapBunga = metode === 'tunai' ? TAHAP_BUNGA : TAHAP_BUNGA_TRANSFER;
  const tahapTebus = metode === 'tunai' ? TAHAP_TEBUS : TAHAP_TEBUS_TRANSFER;

  // S-18 — jumlah bulan
  if (langkah === 'bulan') {
    const dari = terbayar + 1;
    return panel({
      kembali: 'Ganti pilihan',
      onKembali: () => ke('pilih'),
      langkah: tahapBunga,
      aktif: 1,
      chip: 'Bayar bunga',
      children: (
        <>
          {judulLangkah('Berapa bulan dibayar?')}
          <div className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] p-3">
            <button
              type="button"
              aria-label="Kurangi bulan"
              disabled={bulan <= 1}
              onClick={() => setBulan((b) => b - 1)}
              className="inline-flex size-11 items-center justify-center rounded-full bg-white disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <div className="flex-1 text-center">
              <p className="font-heading text-xl font-bold text-[#101828]" aria-live="polite">
                {bulan} bulan
              </p>
              <p className="text-xs text-[#667085]">
                Bulan {teksBulan(dari, dari + bulan - 1)}, jatuh tempo{' '}
                {formatTanggal(d.jatuh_tempo)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tambah bulan"
              disabled={bulan >= MAKS_BULAN}
              onClick={() => setBulan((b) => b + 1)}
              className="inline-flex size-11 items-center justify-center rounded-full bg-white disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <div className="space-y-2.5">
            <BarisNilai label="Tagihan" nilai={pratinjau ? formatRupiah(tagihanBunga) : '…'} />
            <BarisNilai
              label="Jatuh tempo baru"
              nilai={tempoBaru ? formatTanggal(tempoBaru) : '…'}
            />
          </div>
          <p className="flex items-center gap-2.5 rounded-xl bg-[#f5f7f6] px-3.5 py-3 text-sm text-[#101828]">
            <Info className="size-4 shrink-0 text-[#667085]" aria-hidden />
            Bulan tertua dibayar lebih dulu.
          </p>
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Batal"
          onKiri={() => ke('pilih')}
          utama="Lanjut"
          nonaktif={!pratinjau}
          onUtama={() => ke('bunga')}
        />
      ),
    });
  }

  // S-19 / S-19t — cara bayar bunga
  if (langkah === 'bunga') {
    const siap = !!pratinjau && (metode === 'tunai' ? uang >= tagihanBunga : siapTransfer(isi));
    return panel({
      kembali: 'Kembali',
      onKembali: () => ke('bulan'),
      langkah: tahapBunga,
      aktif: 2,
      chip: `Tagihan ${formatRupiah(tagihanBunga)}`,
      children: (
        <>
          <PilihMetode nilai={metode} onUbah={setMetode} />
          {metode === 'tunai' ? (
            <>
              <InputRupiah id="uang-bunga" label="Uang diterima" nilai={uang} onUbah={setUang} />
              <Kembalian tagihan={tagihanBunga} uang={uang} tampilTagihan={false} />
            </>
          ) : (
            <IsianTransfer isi={isi} ubah={ubahIsi} rekening={rekening} tagihan={tagihanBunga} />
          )}
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke('bulan')}
          utama={metode === 'tunai' ? 'Lanjut' : 'Lanjut cek bukti'}
          nonaktif={!siap}
          onUtama={() => {
            kunci.current = kunciBaru();
            ke(metode === 'tunai' ? 'cekBunga' : 'cekBukti');
          }}
        />
      ),
    });
  }

  // S-20 — cek & simpan tunai
  if (langkah === 'cekBunga') {
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke('bunga'),
      langkah: tahapBunga,
      aktif: 3,
      tanpaStrip: true,
      children: (
        <>
          {judulLangkah(`Simpan pembayaran bunga ${formatRupiah(tagihanBunga)}?`)}
          <KotakGelap label="Yang akan dicatat" nominal={tagihanBunga}>
            {d.anggota.nama}, bunga bulan {teksBulan(terbayar + 1, terbayar + bulan)}, Tunai
          </KotakGelap>
          <div className="space-y-2.5">
            <BarisNilai label="Uang diterima" nilai={formatRupiah(uang)} />
            <BarisNilai label="Kembalian" nilai={formatRupiah(uang - tagihanBunga)} />
            <BarisNilai
              label="Jatuh tempo baru"
              nilai={<span className="text-[#0b5d2a]">{formatTanggal(tempoBaru)}</span>}
            />
          </div>
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke('bunga')}
          utama="Simpan pembayaran"
          ikonUtama={!proses && <Save className="order-first size-4" aria-hidden />}
          proses={proses}
          onUtama={() =>
            simpan(
              () =>
                bayarBunga(
                  kode,
                  { jumlah_bulan: bulan, nominal: tagihanBunga, uang_diterima: uang },
                  kunci.current,
                ),
              'bunga',
            )
          }
        />
      ),
    });
  }

  // S-20t — cek bukti transfer di tempat
  if (langkah === 'cekBukti') {
    const kembaliKe = jenis === 'tebus' ? 'tebus' : 'bunga';
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke(kembaliKe),
      langkah: jenis === 'tebus' ? tahapTebus : tahapBunga,
      aktif: 3,
      lebar: true,
      children: (
        <CekBukti
          foto={{ url: isi.url }}
          bukti={{
            nominal: isi.nominal,
            rekening: { bank: rek?.nama_bank ?? '', nomor: rek?.nomor_rekening ?? '' },
            tanggal: isi.tanggal,
            pengirim: isi.pengirim,
            noRef: isi.noRef,
          }}
          sistem={{
            nominal: tagihan,
            rekening: { bank: rek?.nama_bank ?? '', nomor: rek?.nomor_rekening ?? '' },
            tanggalGadai: d.tanggal_gadai,
            anggota: d.anggota.nama,
          }}
          labelTerima={jenis === 'tebus' ? 'Lanjut ke serah terima' : 'Terima & simpan'}
          proses={proses}
          galat={galat}
          onTerima={(jam) => {
            if (jenis === 'tebus') {
              setJamMutasi(jam);
              ke('serah');
              return;
            }
            simpan(() => bayarTransfer(kode, formTransfer(jam), kunci.current), 'bunga');
          }}
          onTolak={() => ke('pilih')}
          onMintaUlang={() => {
            ubahIsi({ file: null, url: null });
            ke(kembaliKe);
          }}
        />
      ),
    });
  }

  // S-22 — rincian tebus
  if (langkah === 'rincian') {
    const r = rincianTebus;
    return panel({
      kembali: 'Ganti pilihan',
      onKembali: () => ke('pilih'),
      langkah: tahapTebus,
      aktif: 1,
      chip: 'Tebus barang',
      children: (
        <>
          {judulLangkah('Total tebus, dihitung otomatis')}
          <KotakGelap label="Total tebus" nominal={r.biaya_tebus} />
          <div className="space-y-2.5">
            <BarisNilai label="Pokok pinjaman" nilai={formatRupiah(r.pokok)} />
            <BarisNilai
              label={
                r.bulan_belum_dibayar
                  ? `Bunga bulan ${teksBulan(r.bulan_terbayar + 1, r.bulan_terbayar + r.bulan_belum_dibayar)} (penuh)`
                  : 'Bunga (sudah lunas)'
              }
              nilai={formatRupiah(r.bunga)}
            />
            <BarisNilai label="Denda / biaya admin" nilai={formatRupiah(0)} />
          </div>
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Batal"
          onKiri={() => ke('pilih')}
          utama="Lanjut"
          onUtama={() => ke('tebus')}
        />
      ),
    });
  }

  // S-23 / S-23t — cara bayar tebus
  if (langkah === 'tebus') {
    const siap = metode === 'tunai' ? uang >= totalTebus : siapTransfer(isi);
    return panel({
      kembali: 'Kembali',
      onKembali: () => ke('rincian'),
      langkah: tahapTebus,
      aktif: 2,
      chip: `Total ${formatRupiah(totalTebus)}`,
      children: (
        <>
          <PilihMetode nilai={metode} onUbah={setMetode} />
          {metode === 'tunai' ? (
            <>
              <InputRupiah id="uang-tebus" label="Uang diterima" nilai={uang} onUbah={setUang} />
              <Kembalian tagihan={totalTebus} uang={uang} tampilTagihan={false} />
            </>
          ) : (
            <IsianTransfer isi={isi} ubah={ubahIsi} rekening={rekening} tagihan={totalTebus} />
          )}
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke('rincian')}
          utama={metode === 'tunai' ? 'Lanjut ke serah terima' : 'Lanjut cek bukti'}
          nonaktif={!siap}
          onUtama={() => {
            kunci.current = kunciBaru();
            ubahIsi({ jenis: 'tebus' });
            ke(metode === 'tunai' ? 'serah' : 'cekBukti');
          }}
        />
      ),
    });
  }

  // S-24 — serah terima
  if (langkah === 'serah') {
    const lengkap = SERAH.every(([k]) => serah[k]);
    const balik = metode === 'tunai' ? 'tebus' : 'cekBukti';
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke(balik),
      langkah: tahapTebus,
      aktif: tahapTebus.length - 1,
      tanpaStrip: true,
      children: (
        <>
          <div>
            {judulLangkah('Serah terima barang')}
            <p className="mt-1 text-sm text-[#667085]">Centang ketiganya sebelum menyimpan.</p>
          </div>
          <div className="space-y-2.5">
            {SERAH.map(([k, label]) => (
              <label
                key={k}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-sm font-medium text-[#101828]',
                  serah[k] ? 'border-[#059638] bg-[#e7f6ec]' : 'border-[#e4e7ec] bg-white',
                )}
              >
                <input
                  type="checkbox"
                  checked={!!serah[k]}
                  onChange={(e) => setSerah((s) => ({ ...s, [k]: e.target.checked }))}
                  className="size-5 accent-[#059638]"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#667085]">Yang akan dicatat</p>
              <p className="text-sm text-[#101828]">
                {d.nama_barang} kembali ke {d.anggota.nama}
              </p>
            </div>
            <p className="font-heading text-lg font-bold text-[#101828]">
              {formatRupiah(totalTebus)}
            </p>
          </div>
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke(balik)}
          utama="Lanjut"
          nonaktif={!lengkap}
          onUtama={() => ke('cekTebus')}
        />
      ),
    });
  }

  // S-24c — konfirmasi tebus
  if (langkah === 'cekTebus') {
    return panel({
      kembali: 'Kembali',
      onKembali: () => ke('serah'),
      langkah: tahapTebus,
      aktif: tahapTebus.length,
      tanpaStrip: true,
      children: (
        <>
          {judulLangkah(`Simpan penebusan ${formatRupiah(totalTebus)}?`)}
          <KotakGelap label="Yang akan dicatat" nominal={totalTebus}>
            {d.anggota.nama}, {d.nama_barang}, {metode === 'tunai' ? 'Tunai' : 'Transfer'}
          </KotakGelap>
          <div className="space-y-2.5">
            {metode === 'tunai' && (
              <>
                <BarisNilai label="Uang diterima" nilai={formatRupiah(uang)} />
                <BarisNilai label="Kembalian" nilai={formatRupiah(uang - totalTebus)} />
              </>
            )}
            <BarisNilai label="Serah terima" nilai="Lengkap" />
            <BarisNilai
              label="Status setelah disimpan"
              nilai={<span className="text-[#0b5d2a]">Ditebus, transaksi ditutup</span>}
            />
          </div>
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke('serah')}
          utama="Simpan & tutup transaksi"
          ikonUtama={!proses && <Save className="order-first size-4" aria-hidden />}
          proses={proses}
          onUtama={() =>
            simpan(
              () =>
                metode === 'tunai'
                  ? tebus(
                      kode,
                      {
                        nominal: totalTebus,
                        uang_diterima: uang,
                        serah_terima: { identitas: true, barang: true, kondisi: true },
                      },
                      kunci.current,
                    )
                  : bayarTransfer(kode, formTransfer(jamMutasi, true), kunci.current),
              'tebus',
            )
          }
        />
      ),
    });
  }

  // P5 / P8 — berhasil
  return (
    <PanelBerhasil
      kode={d.kode}
      anggota={d.anggota.nama}
      hasil={hasil}
      tebus={hasil.jenis === 'tebus'}
      kembalian={hasil.kembalian}
      lanjut={adaBerikutnya ? 'Lanjut ke tagihan berikutnya' : 'Kembali ke daftar tagihan'}
      onLanjut={adaBerikutnya ? onBerikutnya : onTutup}
    />
  );
}
