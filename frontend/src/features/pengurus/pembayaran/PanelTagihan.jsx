import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, FileText, Gem, Minus, Plus } from 'lucide-react';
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
import { PilihTanggal } from '../PilihTanggal';
import { selisihHari, teksBulan } from './hitung';

/**
 * Panel samping satu tagihan (Figma P2–P8, P3t, P4t): pilih aksi → bayar bunga / tebus → cek →
 * simpan → berhasil. Semua nominal dihitung ulang dan divalidasi server; panel mengirim nominal
 * yang dilihat pengurus agar tagihan yang berubah ditolak (409). Penanggung jawab: Daniel.
 */

const MAKS_BULAN = 12;
const MAKS_FOTO = 2 * 1024 * 1024;
const SERAH = [
  ['identitas', 'Identitas anggota dicocokkan'],
  ['barang', 'Barang diambil dari gudang'],
  ['kondisi', 'Anggota memeriksa kondisi barang'],
];

/** Kartu pilihan P2 (Bayar bunga / Tebus barang). */
function KartuPilihan({ ikon: Ikon, judul, sub, nominal, onPilih, nonaktif }) {
  return (
    <button
      type="button"
      onClick={onPilih}
      disabled={nonaktif}
      className="flex min-h-20 w-full items-center gap-3 rounded-2xl border-[1.5px] border-[#e4e7ec] bg-[#f5f7f6] px-4 py-3 text-left hover:border-[#059638] disabled:opacity-60"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#0e2a1a]">
        <Ikon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-base font-bold text-[#101828]">{judul}</span>
        <span className="block text-xs text-[#667085]">{sub}</span>
      </span>
      <span className="text-sm font-semibold text-[#101828]">{formatRupiah(nominal)}</span>
      <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
    </button>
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
        <select
          id="rekening"
          value={isi.rekeningId}
          onChange={(e) => ubah({ rekeningId: e.target.value })}
          className={masukan}
        >
          {!rekening && <option value="">Memuat rekening…</option>}
          {rekening?.length === 0 && <option value="">Belum ada rekening aktif</option>}
          {rekening?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nama_bank} {r.nomor_rekening} · {r.atas_nama}
            </option>
          ))}
        </select>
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
            className={masukan}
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
 *   onBerikutnya: () => void, adaBerikutnya: boolean }} props
 */
export function PanelTagihan({ kode, onTutup, onTersimpan, onBerikutnya, adaBerikutnya }) {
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
        setBulan(Math.max(1, t.ringkasan.bulan_tertunggak));
      },
      (e) => !batal && setGalatMuat(e.message),
    );
    return () => {
      batal = true;
    };
  }, [kode, versi]);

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
    ['tebus', 'serah'].includes(langkah) || (langkah === 'cekBukti' && isi.jenis === 'tebus')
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
    ke(j === 'tebus' ? 'tebus' : 'bunga');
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
            ? `${d.anggota.nama} · ${d.nama_barang} ditebus`
            : `${d.anggota.nama} · bunga bulan ${teksBulan(h.bulan_dari, h.bulan_sampai)} dibayar`,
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
        judul: `${d.kode} · ${d.anggota.nama}`,
        sub: `${d.nama_barang} · pokok ${formatRupiah(d.pinjaman)}`,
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
          Transaksi berstatus {d.status === 'ditebus' ? 'Ditebus' : 'Dilelang'}; tidak ada tagihan.
        </Alert>
      ),
    });
  }

  // P2 — pilih aksi
  if (langkah === 'pilih') {
    const lewat = selisihHari(hariIniWib(), d.jatuh_tempo);
    return panel({
      children: (
        <>
          <p className="text-xs font-semibold text-[#101828]">Pilih yang dibayar</p>
          {d.bukti_menunggu && (
            <Alert variant="info">
              Ada bukti transfer {d.bukti_menunggu.kode} menunggu verifikasi.{' '}
              <Link to="/pengurus/pembayaran?tab=verifikasi" className="font-semibold underline">
                Periksa di tab Verifikasi transfer
              </Link>{' '}
              sebelum mencatat pembayaran lain.
            </Alert>
          )}
          <KartuPilihan
            ikon={FileText}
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
          <p
            className={cn(
              'rounded-xl px-3 py-2.5 text-xs',
              lewat > 0 ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#f5f7f6] text-[#667085]',
            )}
          >
            {lewat > 0
              ? `Terlambat ${lewat} hari, tanpa denda`
              : `Jatuh tempo ${formatTanggal(d.jatuh_tempo)}, ${-lewat} hari lagi`}
          </p>
          <p className="text-xs font-semibold text-[#101828]">Riwayat pembayaran</p>
          <RiwayatSingkat d={d} />
          <button
            type="button"
            onClick={() => setKoreksi(true)}
            className="min-h-11 rounded-full border border-[#e4e7ec] px-4 text-xs font-semibold text-[#101828] hover:bg-[#f5f7f6]"
          >
            Koreksi data transaksi
          </button>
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

  // P3 / P3t — bayar bunga
  if (langkah === 'bunga') {
    const dari = terbayar + 1;
    const siap = !!pratinjau && (metode === 'tunai' ? uang >= tagihanBunga : siapTransfer(isi));
    return panel({
      kembali: 'Ganti pilihan',
      onKembali: () => ke('pilih'),
      children: (
        <>
          {judulLangkah('Bayar bunga')}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#101828]">Berapa bulan dibayar?</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Kurangi bulan"
                disabled={bulan <= 1}
                onClick={() => setBulan((b) => b - 1)}
                className="inline-flex size-12 items-center justify-center rounded-xl border-[1.5px] border-[#e4e7ec] disabled:opacity-40"
              >
                <Minus className="size-4" />
              </button>
              <div className="flex-1 text-center">
                <p className="font-heading text-2xl font-bold text-[#101828]" aria-live="polite">
                  {bulan} bulan
                </p>
                <p className="text-xs text-[#667085]">
                  Bulan {teksBulan(dari, dari + bulan - 1)}, jatuh tempo baru{' '}
                  {tempoBaru ? formatTanggal(tempoBaru) : '…'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tambah bulan"
                disabled={bulan >= MAKS_BULAN}
                onClick={() => setBulan((b) => b + 1)}
                className="inline-flex size-12 items-center justify-center rounded-xl border-[1.5px] border-[#e4e7ec] disabled:opacity-40"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#667085]">
              Bulan tertua dibayar lebih dulu. Tambah bulan jika anggota bayar di muka.
            </p>
          </div>
          <PilihMetode nilai={metode} onUbah={setMetode} />
          {metode === 'tunai' ? (
            <>
              <InputRupiah id="uang-bunga" label="Uang diterima" nilai={uang} onUbah={setUang} />
              <Kembalian tagihan={tagihanBunga} uang={uang} />
            </>
          ) : (
            <IsianTransfer isi={isi} ubah={ubahIsi} rekening={rekening} tagihan={tagihanBunga} />
          )}
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Batal"
          onKiri={() => ke('pilih')}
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

  // P4 — konfirmasi tunai
  if (langkah === 'cekBunga') {
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke('bunga'),
      children: (
        <>
          {judulLangkah('Cek sebelum simpan')}
          <KotakGelap label="Yang akan dicatat" nominal={tagihanBunga}>
            Bunga bulan {teksBulan(terbayar + 1, terbayar + bulan)}, tunai, {d.anggota.nama}
          </KotakGelap>
          <BarisNilai label="Kembalian" nilai={formatRupiah(uang - tagihanBunga)} />
          <BarisNilai label="Jatuh tempo baru" nilai={formatTanggal(tempoBaru)} />
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke('bunga')}
          utama="Simpan pembayaran"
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

  // P4t — cek bukti transfer di tempat
  if (langkah === 'cekBukti') {
    const kembaliKe = jenis === 'tebus' ? 'tebus' : 'bunga';
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke(kembaliKe),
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

  // P6 — tebus, isi
  if (langkah === 'tebus') {
    const r = rincianTebus;
    const siap = metode === 'tunai' ? uang >= totalTebus : siapTransfer(isi);
    return panel({
      kembali: 'Ganti pilihan',
      onKembali: () => ke('pilih'),
      children: (
        <>
          {judulLangkah('Tebus barang')}
          <KotakGelap label="Total tebus, dihitung otomatis" nominal={r.biaya_tebus}>
            <dl className="space-y-1 text-xs">
              {[
                ['Pokok pinjaman', r.pokok],
                [
                  r.bulan_belum_dibayar
                    ? `Bunga bulan ${teksBulan(r.bulan_terbayar + 1, r.bulan_terbayar + r.bulan_belum_dibayar)} (penuh)`
                    : 'Bunga (sudah lunas)',
                  r.bunga,
                ],
                ['Denda / biaya admin', 0],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt>{k}</dt>
                  <dd className="font-semibold">{formatRupiah(v)}</dd>
                </div>
              ))}
            </dl>
          </KotakGelap>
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
          kiri="Batal"
          onKiri={() => ke('pilih')}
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

  // P7 — serah terima & konfirmasi
  if (langkah === 'serah') {
    const lengkap = SERAH.every(([k]) => serah[k]);
    return panel({
      kembali: 'Ubah isian',
      onKembali: () => ke(metode === 'tunai' ? 'tebus' : 'cekBukti'),
      children: (
        <>
          {judulLangkah('Serah terima barang')}
          <div className="space-y-2">
            {SERAH.map(([k, label]) => (
              <label
                key={k}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-[#f5f7f6] px-3 text-sm font-medium text-[#101828]"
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
          <KotakGelap label="Yang akan dicatat" nominal={totalTebus}>
            {d.nama_barang} kembali ke {d.anggota.nama}. Transaksi ditutup.
          </KotakGelap>
          {!lengkap && (
            <p className="text-xs text-[#667085]">Centang ketiganya sebelum menyimpan.</p>
          )}
          {galat && <Alert variant="error">{galat}</Alert>}
        </>
      ),
      aksi: (
        <TombolAksi
          kiri="Kembali"
          onKiri={() => ke(metode === 'tunai' ? 'tebus' : 'cekBukti')}
          utama="Simpan & tutup transaksi"
          nonaktif={!lengkap}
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
