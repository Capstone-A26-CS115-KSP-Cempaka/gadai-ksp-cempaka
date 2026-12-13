import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Headset,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  Send,
  SendHorizontal,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InfoLipat } from '@/components/ui/info-lipat';
import { Modal } from '@/components/ui/modal';
import {
  ambilPesanPengurus,
  kirimPesan,
  kirimPesanPengurus,
  teruskanKePengurus,
} from '@/api/asisten';
import { sisaWaktu } from '@/features/pengurus/waktu';
import { formatTanggal, formatTanggalJam } from '@/lib/format';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { KepalaKonfirmasi, Nota, Ringkasan, SetelahIni, kelasAbu, kelasUtama } from '../Alur';
import { BannerHalaman, Spot } from '../Ilustrasi';
import { useJudul } from '../useJudul';
import { siapkanFoto } from './fotoAsisten';
import { PilihFoto } from './LampiranFoto';

/**
 * A13 Asisten: obrolan tentang ketentuan gadai dan status milik sendiri (FR-26, FR-27).
 * Modul: anggota, penanggung jawab: Hafizh.
 * Tampilan: layar pilih topik dulu, lalu layar percakapan; meneruskan ke Pengurus lewat konfirmasi + nota.
 * Pertanyaan yang tidak bisa dijawab asisten bisa diteruskan ke Pengurus atas persetujuan anggota
 * (FR-29, keputusan review #47): selama sesi terbuka (jam kerja, maks 2 jam) obrolan berpindah ke
 * Pengurus; setelah ditandai selesai atau waktunya habis, anggota kembali ke asisten.
 * Sesi Pengurus: Daniel.
 * Foto (opsional) disimpan sebagai draf di atas kolom tulis dan baru dikirim bersama pertanyaan saat
 * anggota menekan Kirim; hanya untuk Asisten, tidak untuk sesi Pengurus.
 */

/** UUID v4 untuk sesi obrolan. crypto.randomUUID hanya ada di HTTPS/localhost, tidak di http LAN. */
const uuid = () =>
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16),
  );

const SIBUK = 'Asisten sedang sibuk, coba lagi.';
const SAPAAN =
  'Halo, ada yang bisa dibantu? Anda bisa bertanya tentang ketentuan gadai atau status gadai Anda.';
/** Sapaan pembuka "diketik": titik-titik dulu, lalu huruf demi huruf (±1,5 detik). */
const JEDA_TITIK = 800;
const JEDA_HURUF = 30;
const HURUF_PER_LANGKAH = 2;
const MAKS_PESAN = 500;
const MAKS_PESAN_PENGURUS = 1000;
/** Foto paling banyak per kirim (sama dengan backend); setelah terkirim boleh melampirkan lagi. */
const MAKS_FOTO = 2;
const HARI_MS = 86_400_000;

/** Pesan sesi pengurus dalam bentuk gelembung yang sama dengan obrolan asisten. */
const keGelembung = (p) => ({
  id: `p${p.id}`,
  dari: p.dari === 'anggota' ? 'saya' : 'pengurus',
  dariPengurus: p.dari === 'pengurus',
  pengirim: p.pengirim,
  teks: p.isi,
  waktu: new Date(p.dibuat_pada),
});
const TERBUKA = ['menunggu', 'aktif'];
const JEDA_PENGURUS = 5000;
const SESI_SELESAI =
  'Pengurus menandai pertanyaan Anda sudah terjawab. Anda kembali mengobrol dengan Asisten.';
const SESI_HABIS = 'Waktu sesi dengan Pengurus sudah habis. Anda kembali mengobrol dengan Asisten.';
const TOPIK = [
  [
    'Ketentuan gadai',
    'spot-kuitansi',
    [
      ['Berapa bunga yang saya bayar?', 'Berapa bunga yang saya bayar per bulan?'],
      ['Masa gadai', 'Berapa lama masa gadai?'],
      ['Persentase pinjaman', 'Berapa persen pinjaman dari nilai taksiran?'],
      ['Jenis barang diterima', 'Barang apa saja yang bisa digadaikan?'],
    ],
  ],
  [
    'Cara tebus & bayar',
    'spot-dompet',
    [
      ['Cara tebus & bayar', 'Bagaimana cara menebus barang dan membayar bunga?'],
      ['Aturan lelang', 'Bagaimana aturan lelang?'],
    ],
  ],
  [
    'Status transaksi saya',
    'spot-perhiasan',
    [
      ['Sisa tagihan', 'Berapa sisa tagihan saya?'],
      ['Jatuh tempo', 'Kapan jatuh tempo gadai saya?'],
      ['Biaya tebus', 'Berapa biaya tebus gadai saya hari ini?'],
      ['Status pengajuan', 'Bagaimana status pengajuan saya?'],
    ],
  ],
];
const JAM = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});

/** Teks satu sumber jawaban; bentuknya bisa teks biasa atau { kode, judul }. */
const teksSumber = (s) =>
  typeof s === 'string' ? s : [s?.kode, s?.judul].filter(Boolean).join(', ');

/**
 * Jawaban Gemini memakai Markdown ringan: **tebal** jadi tebal, *miring* dan penanda daftar
 * "* " dirapikan. Teks tetap dirender sebagai teks React (tanpa HTML), jadi aman dari skrip.
 */
function TeksJawaban({ teks }) {
  return teks
    .replace(/^\s*[*-]\s+/gm, '• ')
    .split(/(\*\*[^*\n]+\*\*)/)
    .map((bagian, i) =>
      bagian.startsWith('**') && bagian.endsWith('**') ? (
        <strong key={i}>{bagian.slice(2, -2)}</strong>
      ) : (
        bagian.replace(/(^|\s)\*(\S(?:[^*\n]*\S)?)\*(?=\s|[.,!?)]|$)/g, '$1$2')
      ),
    );
}

/**
 * @param {{ ketik?: number }} props `ketik` = jumlah huruf yang sudah tampil saat sapaan sedang diketik.
 *   Pembaca layar langsung mendapat kalimat utuh, bukan per huruf.
 */
function Gelembung({ p, ketik, onUlangi, onTeruskan, onTolak }) {
  const saya = p.dari === 'saya';
  const sumber = (p.sumber ?? []).map(teksSumber).filter(Boolean);
  return (
    <li className={cn('flex flex-col', saya ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[88%] rounded-2xl px-4 py-3 text-sm sm:max-w-[75%]',
          saya ? 'bg-secondary text-white' : 'bg-background',
          p.galat && 'border border-destructive/30 bg-destructive/10 text-destructive',
        )}
      >
        {p.dariPengurus && <p className="mb-1 text-xs font-semibold text-success">Pengurus</p>}
        {p.foto?.length > 0 && (
          <div className="mb-2 flex gap-2">
            {p.foto.map((url, i) => (
              <img
                key={url}
                src={url}
                alt={`Foto ${i + 1} yang Anda lampirkan`}
                className="max-h-48 min-w-0 flex-1 rounded-xl object-cover"
              />
            ))}
          </div>
        )}
        <p className="wrap-break-word whitespace-pre-line">
          {ketik != null ? (
            <>
              <span className="sr-only">{p.teks}</span>
              <span aria-hidden>{p.teks.slice(0, ketik)}</span>
            </>
          ) : saya || p.galat || p.dariPengurus ? (
            p.teks
          ) : (
            <TeksJawaban teks={p.teks} />
          )}
        </p>
        {sumber.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1.5">
            {sumber.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success"
              >
                <BookOpen className="size-3 shrink-0" aria-hidden /> {s}
              </span>
            ))}
          </p>
        )}
        {onTeruskan && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onTeruskan}
              disabled={p.meneruskan}
              className="min-h-9 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              Teruskan ke Pengurus
            </button>
            <button
              type="button"
              onClick={onTolak}
              className="min-h-9 rounded-full bg-muted px-4 text-xs font-semibold hover:bg-border"
            >
              Tidak, terima kasih
            </button>
          </div>
        )}
        {onUlangi && (
          <button
            type="button"
            onClick={onUlangi}
            className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold underline"
          >
            <RotateCcw className="size-3.5" aria-hidden /> Coba lagi
          </button>
        )}
      </div>
      {saya && (
        <span className="mt-1 px-1 text-xs text-muted-foreground">{JAM.format(p.waktu)}</span>
      )}
    </li>
  );
}

function Mengetik() {
  return (
    <li className="flex">
      <span className="flex gap-1 rounded-2xl bg-background px-4 py-4">
        <span className="sr-only">Asisten sedang mengetik</span>
        {[0, 150, 300].map((jeda) => (
          <span
            key={jeda}
            aria-hidden
            style={{ animationDelay: `${jeda}ms` }}
            className="size-2 animate-bounce rounded-full bg-muted-foreground/50 motion-reduce:animate-none"
          />
        ))}
      </span>
    </li>
  );
}

/** Isi modal "Chat dengan Pengurus": tulis pesan pertama, atau info jam kerja bila kantor tutup. */
function FormPengurus({ jamKerja, jamLayanan, onKirim, onTutup }) {
  const [isi, setIsi] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  async function kirim(e) {
    e.preventDefault();
    if (!isi.trim() || proses) return;
    setProses(true);
    setGalat('');
    try {
      await onKirim({ pesan: isi.trim() });
    } catch (err) {
      setGalat(err.message || SIBUK);
      setProses(false);
    }
  }

  return (
    <Modal judul="Chat dengan Pengurus" ikon={Headset} onTutup={onTutup}>
      {jamKerja ? (
        <form onSubmit={kirim} className="mt-2 text-left">
          <p className="text-sm text-muted-foreground">
            Tulis pertanyaan Anda. Pengurus membalas langsung di sini selama paling lama 2 jam, lalu
            Anda kembali ke Asisten.
          </p>
          <label htmlFor="pesan-pengurus" className="mt-4 block text-sm font-semibold">
            Pesan untuk Pengurus
          </label>
          <textarea
            id="pesan-pengurus"
            rows={3}
            value={isi}
            maxLength={MAKS_PESAN_PENGURUS}
            onChange={(e) => setIsi(e.target.value)}
            className="mt-1 w-full resize-none rounded-xl border border-border p-3 text-base focus:ring-2 focus:ring-ring focus:outline-none"
          />
          {galat && <p className="mt-2 text-sm text-destructive">{galat}</p>}
          <Button
            type="submit"
            className="mt-4 w-full rounded-full"
            disabled={!isi.trim() || proses}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Kirim ke Pengurus
          </Button>
        </form>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Pengurus hanya bisa membalas pada jam kerja {jamLayanan}. Silakan coba lagi nanti atau
            datang ke kantor.
          </p>
          <dl className="mt-4 space-y-2 rounded-xl bg-muted p-4 text-left text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Alamat</dt>
              <dd className="text-right font-semibold">{ALAMAT_KANTOR}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">Jam layanan</dt>
              <dd className="text-right font-semibold">{JAM_KANTOR}</dd>
            </div>
          </dl>
          <Button className="mt-5 w-full rounded-full" onClick={onTutup}>
            Mengerti
          </Button>
        </>
      )}
    </Modal>
  );
}

export function AsistenPage() {
  useJudul('Asisten', 'Tanya ketentuan gadai dan status Anda');
  // shortcut: obrolan hilang saat pindah halaman; muat dari server bila endpoint riwayat anggota ada.
  const [sesiId] = useState(uuid);
  const [pesan, setPesan] = useState(() => [
    {
      id: 0,
      dari: 'asisten',
      teks: SAPAAN,
      waktu: new Date(),
    },
  ]);
  // -1 = titik "sedang mengetik"; tanpa animasi (reduce motion) sapaan langsung utuh.
  const [hurufSapaan, setHurufSapaan] = useState(() =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? SAPAAN.length : -1,
  );
  const [teks, setTeks] = useState('');
  // Draf foto [{ blob, url }] maks MAKS_FOTO; shortcut: URL foto terkirim tidak dilepas (hilang saat muat ulang), cukup untuk obrolan singkat.
  const [foto, setFoto] = useState([]);
  const [menunggu, setMenunggu] = useState(false);
  const [formPengurus, setFormPengurus] = useState(false);
  // Layar pilih topik tampil dulu; berpindah ke percakapan setelah anggota bertanya.
  const [topik, setTopik] = useState(true);
  const [hariIni] = useState(() => formatTanggal(new Date()));
  const [konfirmasi, setKonfirmasi] = useState(null); // gelembung yang akan diteruskan
  const [nota, setNota] = useState(null); // { pertanyaan, waktu } setelah berhasil diteruskan
  // { sesi, jam_kerja, jam_layanan } dari GET /asisten/pesan-pengurus
  const [pengurus, setPengurus] = useState(null);
  const idSesiBuka = useRef(null);
  const sesiTerakhir = useRef(null); // sesi terbuka terakhir yang terbaca
  const sudahMuat = useRef(false);
  const layar = useRef(null);
  const nomor = useRef(1);

  const sesiBuka = pengurus?.sesi && TERBUKA.includes(pengurus.sesi.status) ? pengurus.sesi : null;

  useEffect(() => {
    // Layar topik tidak punya daftar percakapan.
    if (layar.current) layar.current.scrollTop = layar.current.scrollHeight;
  }, [pesan, menunggu, sesiBuka?.pesan.length, topik]);

  useEffect(() => {
    if (hurufSapaan >= SAPAAN.length) return;
    const t = setTimeout(
      () => setHurufSapaan((n) => Math.min(SAPAAN.length, Math.max(0, n) + HURUF_PER_LANGKAH)),
      hurufSapaan < 0 ? JEDA_TITIK : JEDA_HURUF,
    );
    return () => clearTimeout(t);
  }, [hurufSapaan]);

  const tambah = useCallback(
    (isi) => setPesan((lama) => [...lama, { id: nomor.current++, waktu: new Date(), ...isi }]),
    [],
  );

  /** Simpan keadaan sesi; sesi yang tadi terbuka lalu tertutup → kembali ke asisten dengan pemberitahuan. */
  const terima = useCallback(
    (d) => {
      const buka = d.sesi && TERBUKA.includes(d.sesi.status) ? d.sesi.id : null;
      // Muat pertama (mis. halaman dimuat ulang): sesi yang tertutup ≤ 24 jam lalu tetap ditampilkan.
      if (!sudahMuat.current && d.sesi && !buka) {
        const tutupPada = new Date(d.sesi.ditangani_pada ?? d.sesi.berakhir_pada).getTime();
        if (Date.now() - tutupPada <= HARI_MS) {
          setHurufSapaan(SAPAAN.length);
          setTopik(false);
          for (const p of d.sesi.pesan ?? []) tambah(keGelembung(p));
          tambah({
            dari: 'asisten',
            teks: d.sesi.status === 'selesai' ? SESI_SELESAI : SESI_HABIS,
          });
        }
      }
      sudahMuat.current = true;
      if (idSesiBuka.current && idSesiBuka.current !== buka) {
        // Isi sesi yang baru tertutup tetap tampil di obrolan asisten, termasuk balasan pengurus.
        const tutup = d.sesi?.id === idSesiBuka.current ? d.sesi : sesiTerakhir.current;
        for (const p of tutup?.pesan ?? []) tambah(keGelembung(p));
        tambah({ dari: 'asisten', teks: d.sesi?.status === 'selesai' ? SESI_SELESAI : SESI_HABIS });
      }
      idSesiBuka.current = buka;
      sesiTerakhir.current = buka ? d.sesi : null;
      setPengurus(d);
    },
    [tambah],
  );
  const muatPengurus = useCallback(
    () => ambilPesanPengurus().then(terima, () => {}), // gagal dibaca: asisten tetap jalan
    [terima],
  );

  useEffect(() => {
    muatPengurus();
  }, [muatPengurus]);
  // Selama sesi terbuka: ambil balasan pengurus & cek waktu habis secara berkala.
  useEffect(() => {
    if (!sesiBuka) return;
    const t = setInterval(muatPengurus, JEDA_PENGURUS);
    return () => clearInterval(t);
  }, [sesiBuka, muatPengurus]);

  const tanya = async (isi, lampiran) => {
    setMenunggu(true);
    try {
      const j = await kirimPesan({ sesi_id: sesiId, pesan: isi }, lampiran);
      if (!j?.jawaban || j.fallback) throw new Error(SIBUK);
      tambah({
        dari: 'asisten',
        teks: j.jawaban,
        sumber: j.sumber,
        // Keluhan langsung ditawari Pengurus; jawaban lain lewat tombol "Chat dengan Pengurus" di atas.
        keluhan: j.intent === 'keluhan' && !!j.percakapan_id,
        percakapanId: j.percakapan_id,
        pertanyaan: isi,
      });
    } catch (err) {
      // Galat yang bisa diperbaiki anggota ditampilkan apa adanya; sisanya dianggap sibuk.
      const teksGalat = [400, 403, 415, 429].includes(err.status) ? err.message : SIBUK;
      tambah({ dari: 'asisten', teks: teksGalat, galat: true, ulangi: isi, ulangiFoto: lampiran });
    } finally {
      setMenunggu(false);
    }
  };

  const ubahPesan = (id, isi) =>
    setPesan((lama) => lama.map((x) => (x.id === id ? { ...x, ...isi } : x)));

  /** Buka sesi Pengurus; galat dilempar ke pemanggil. */
  const bukaPengurus = async (body) => {
    const sesi = await teruskanKePengurus(body);
    terima({ ...pengurus, sesi });
    setFormPengurus(false);
  };

  // Dari gelembung (keluhan atau asisten sibuk): pertanyaannya menjadi pesan pertama.
  const teruskan = async (p) => {
    setKonfirmasi(null);
    ubahPesan(p.id, { meneruskan: true });
    try {
      await bukaPengurus(p.percakapanId ? { percakapan_id: p.percakapanId } : { pesan: p.ulangi });
      ubahPesan(p.id, { keluhan: false, ulangi: undefined, meneruskan: false });
      setNota({ pertanyaan: p.pertanyaan ?? p.ulangi, waktu: new Date() });
    } catch (err) {
      ubahPesan(p.id, { meneruskan: false });
      tambah({ dari: 'asisten', teks: err.message || SIBUK, galat: true });
    }
  };

  const kePengurus = async (isi) => {
    setMenunggu(true);
    try {
      terima({ ...pengurus, sesi: await kirimPesanPengurus(isi) });
    } catch (err) {
      if (err.status === 409)
        await muatPengurus(); // sesi baru saja tertutup → kembali ke asisten
      else tambah({ dari: 'asisten', teks: err.message || SIBUK, galat: true });
    } finally {
      setMenunggu(false);
    }
  };

  const kirim = (isi) => {
    const bersih = isi.trim();
    if (!bersih || menunggu) return;
    setTeks('');
    setTopik(false);
    if (sesiBuka) return kePengurus(bersih);
    setHurufSapaan(SAPAAN.length); // anggota tidak perlu menunggu sapaan selesai diketik
    setFoto([]);
    tambah({ dari: 'saya', teks: bersih, foto: foto.map((f) => f.url) });
    tanya(
      bersih,
      foto.map((f) => f.blob),
    );
  };

  const hapusFoto = (f) => {
    URL.revokeObjectURL(f.url);
    setFoto((lama) => lama.filter((x) => x !== f));
  };

  const opsiFoto = {
    sisa: MAKS_FOTO - foto.length,
    maks: MAKS_FOTO,
    onPilih: (blobs) =>
      setFoto((lama) =>
        [...lama, ...blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))].slice(
          0,
          MAKS_FOTO,
        ),
      ),
    onGalat: (teksGalat) => tambah({ dari: 'asisten', teks: teksGalat, galat: true }),
  };

  // Tempel (Ctrl+V) gambar hasil salin ke kolom pertanyaan = lampirkan foto. Teks biasa tetap ditempel.
  const tempelFoto = (e) => {
    if (sesiBuka) return;
    const berkas = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!berkas.length) return;
    e.preventDefault();
    if (!menunggu) siapkanFoto(berkas, opsiFoto);
  };

  const terakhir = pesan.at(-1);
  const jamKerja = pengurus?.jam_kerja ?? true;
  // Pesan sesi pengurus dalam bentuk gelembung yang sama.
  const pesanPengurus = sesiBuka?.pesan.map(keGelembung);

  const jamLayanan = pengurus?.jam_layanan ?? '07.00–19.00 WIB';
  const layarTopik = topik && !sesiBuka;
  const teksKunci = `Pertanyaan yang tidak bisa dijawab asisten bisa diteruskan ke Pengurus pada jam kerja ${jamLayanan}.`;

  const formTulis = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        kirim(teks);
      }}
      className="flex items-center gap-2"
    >
      {!sesiBuka && (
        <span className="rounded-full border border-border">
          <PilihFoto {...opsiFoto} disabled={menunggu} />
        </span>
      )}
      <label htmlFor="pertanyaan" className="sr-only">
        {sesiBuka ? 'Tulis pesan untuk Pengurus' : 'Tulis pertanyaan'}
      </label>
      <input
        id="pertanyaan"
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
        onPaste={tempelFoto}
        maxLength={sesiBuka ? MAKS_PESAN_PENGURUS : MAKS_PESAN}
        placeholder={sesiBuka ? 'Tulis pesan untuk Pengurus…' : 'Tulis pertanyaan…'}
        autoComplete="off"
        className="min-h-12 min-w-0 flex-1 rounded-full border border-border bg-background px-5 text-base focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-sm"
      />
      <button
        type="submit"
        aria-label="Kirim"
        disabled={!teks.trim() || menunggu}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
      >
        {menunggu && sesiBuka ? (
          <Loader2 className="size-5 animate-spin" aria-hidden />
        ) : (
          <SendHorizontal className="size-5" aria-hidden />
        )}
      </button>
    </form>
  );

  const draftFoto = foto.length > 0 && !sesiBuka && (
    <div className="flex items-center gap-3 rounded-2xl bg-muted p-2">
      {foto.map((f, i) => (
        <div key={f.url} className="relative shrink-0">
          <img src={f.url} alt={`Draf foto ${i + 1}`} className="size-14 rounded-xl object-cover" />
          <button
            type="button"
            aria-label={`Hapus foto ${i + 1}`}
            onClick={() => hapusFoto(f)}
            className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-secondary text-white ring-2 ring-muted after:absolute after:-inset-2.5"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ))}
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
        {foto.length}/{MAKS_FOTO} foto. Tulis pertanyaan Anda, lalu tekan Kirim.
      </p>
    </div>
  );

  const hubungi = (
    <button
      type="button"
      disabled={!!sesiBuka}
      onClick={() => setFormPengurus(true)}
      className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold hover:bg-background disabled:opacity-60"
    >
      <MessageSquareText className="size-4" aria-hidden />
      {sesiBuka ? 'Sedang chat dengan Pengurus' : 'Hubungi Pengurus'}
    </button>
  );

  return (
    <section className="space-y-4">
      {layarTopik ? (
        <>
          <BannerHalaman
            nada="lime"
            label="Asisten"
            judul="Tanya soal gadai, kapan saja"
            deskripsi="Jawaban sesuai ketentuan koperasi, bisa diteruskan ke Pengurus."
            diorama="banner-asisten"
            tombol={{ label: 'Hubungi Pengurus', onClick: () => setFormPengurus(true) }}
          />
          <div className="space-y-5 rounded-3xl bg-background p-5 sm:p-6">
            <div>
              <h2 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">
                Mau tanya tentang apa?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Pilih topik atau langsung tulis pertanyaan. Asisten hanya membaca data milik Anda.
              </p>
            </div>
            <div className="grid items-start gap-3 md:grid-cols-3">
              {TOPIK.map(([judul, spot, isi]) => (
                <div key={judul} className="rounded-2xl bg-muted p-3">
                  <h3 className="flex items-center gap-3 px-1 pb-2 font-sans text-sm font-semibold max-sm:flex-col max-sm:items-start max-sm:gap-2">
                    <Spot nama={spot} />
                    {judul}
                  </h3>
                  <ul className="space-y-2">
                    {isi.map(([label, tanyaan]) => (
                      <li key={label}>
                        <button
                          type="button"
                          disabled={menunggu}
                          onClick={() => kirim(tanyaan)}
                          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-background px-3 text-left text-sm hover:bg-border max-sm:min-h-10 max-sm:font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                        >
                          {label}
                          <ChevronRight className="size-4 shrink-0" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {draftFoto}
            {formTulis}
            {pesan.length > 1 && (
              <button
                type="button"
                onClick={() => setTopik(false)}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#0b5d2a] hover:underline"
              >
                Lanjutkan percakapan <ArrowRight className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </>
      ) : (
        // HP (Figma MSA-51): percakapan layar penuh dengan kepala obrolan sendiri.
        <div className="space-y-4 max-sm:fixed max-sm:inset-0 max-sm:z-40 max-sm:m-0 max-sm:flex max-sm:flex-col max-sm:space-y-0 max-sm:bg-muted">
          <div className="flex min-h-16 items-center gap-3 border-b border-border bg-background px-3 sm:hidden">
            {sesiBuka ? (
              <Link
                to="/anggota"
                aria-label="Kembali ke Beranda"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setTopik(true)}
                aria-label="Kembali ke topik"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
            )}
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-heading text-sm font-bold text-[#99ff00]"
              aria-hidden
            >
              {sesiBuka ? 'P' : 'A'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {sesiBuka ? 'Pengurus KSP Cempaka' : 'Asisten KSP Cempaka'}
              </p>
              <p className="truncate text-xs font-medium text-success" aria-live="polite">
                {sesiBuka
                  ? `${sesiBuka.status === 'menunggu' ? 'Menunggu balasan' : 'Terhubung'}, sisa ${sisaWaktu(sesiBuka.berakhir_pada)}`
                  : 'Online, menjawab otomatis'}
              </p>
            </div>
            <button
              type="button"
              disabled={!!sesiBuka}
              onClick={() => setFormPengurus(true)}
              aria-label="Hubungi Pengurus"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted disabled:opacity-60"
            >
              <MessageSquareText className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
            {sesiBuka ? (
              <p className="flex items-center gap-2 text-sm font-semibold" aria-live="polite">
                <Headset className="size-4 text-[#0b5d2a]" aria-hidden />
                Pengurus KSP Cempaka,{' '}
                {sesiBuka.status === 'menunggu' ? 'menunggu balasan' : 'terhubung'}, sisa{' '}
                {sisaWaktu(sesiBuka.berakhir_pada)}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setTopik(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
              >
                <ChevronLeft className="size-4" aria-hidden /> Topik
              </button>
            )}
            {hubungi}
          </div>
          <div className="flex h-[calc(100dvh-14rem)] min-h-96 flex-col gap-3 rounded-3xl bg-background p-3 max-sm:h-auto max-sm:min-h-0 max-sm:flex-1 max-sm:gap-0 max-sm:rounded-none max-sm:p-0 sm:p-4">
            <ul
              ref={layar}
              role="log"
              aria-label="Percakapan"
              aria-busy={menunggu}
              className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-2xl bg-muted p-3 max-sm:rounded-none sm:p-4"
            >
              <li className="flex justify-center">
                <span className="rounded-full bg-background px-3 py-1 text-xs text-muted-foreground">
                  Hari ini, {hariIni}
                </span>
              </li>
              {sesiBuka
                ? pesanPengurus.map((p) => <Gelembung key={p.id} p={p} />)
                : pesan.map((p) => {
                    // Tombol hanya di pesan terakhir, supaya pilihan lama tidak bisa ditekan lagi.
                    const bisa = p === terakhir && !menunggu;
                    const sapaanDiketik = p.id === 0 && hurufSapaan < SAPAAN.length;
                    if (sapaanDiketik && hurufSapaan < 0) return <Mengetik key={p.id} />;
                    // Ditawari Pengurus: jawaban keluhan, atau asisten sibuk (jam kerja saja).
                    const tawari =
                      bisa && jamKerja && (p.keluhan || (p.galat && p.ulangi && !p.tolak));
                    return (
                      <Gelembung
                        key={p.id}
                        p={p}
                        ketik={sapaanDiketik ? hurufSapaan : undefined}
                        onUlangi={
                          bisa && p.ulangi ? () => tanya(p.ulangi, p.ulangiFoto) : undefined
                        }
                        onTeruskan={tawari ? () => setKonfirmasi(p) : undefined}
                        onTolak={() => ubahPesan(p.id, { keluhan: false, tolak: true })}
                      />
                    );
                  })}
              {menunggu && !sesiBuka && <Mengetik />}
            </ul>
            <div className="space-y-3 max-sm:border-t max-sm:border-border max-sm:bg-background max-sm:px-3 max-sm:py-2.5 max-sm:pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {draftFoto}
              {formTulis}
            </div>
          </div>
        </div>
      )}

      <p className="flex gap-2 px-1 text-xs text-muted-foreground max-sm:hidden">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {teksKunci}
      </p>
      {layarTopik && <InfoLipat>{teksKunci}</InfoLipat>}

      {formPengurus && (
        <FormPengurus
          jamKerja={jamKerja}
          jamLayanan={jamLayanan}
          onKirim={async (body) => {
            await bukaPengurus(body);
            setTopik(false);
          }}
          onTutup={() => setFormPengurus(false)}
        />
      )}

      {konfirmasi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Teruskan pertanyaan ke Pengurus"
            className="w-full max-w-125 space-y-4 rounded-3xl bg-background p-5 sm:p-6"
          >
            <KepalaKonfirmasi
              spot="spot-chat"
              judul="Teruskan pertanyaan ke Pengurus?"
              sub="Cek sekali lagi. Pengurus akan membaca percakapan ini."
            />
            <Ringkasan
              baris={[['Pertanyaan', konfirmasi.pertanyaan ?? konfirmasi.ulangi ?? '-']]}
            />
            <SetelahIni
              butir={[
                'Pengurus membalas langsung di aplikasi',
                'Anda mendapat notifikasi saat ada balasan',
              ]}
            />
            <div className="flex flex-wrap justify-between gap-3">
              <button
                type="button"
                onClick={() => setKonfirmasi(null)}
                className={kelasAbu}
                autoFocus
              >
                Kembali periksa
              </button>
              <button type="button" onClick={() => teruskan(konfirmasi)} className={kelasUtama}>
                <Send className="size-4" aria-hidden /> Teruskan
              </button>
            </div>
          </div>
        </div>
      )}

      {nota && (
        <Nota
          hero="hero-nota-asisten"
          judul="Diteruskan ke Pengurus"
          sub="Tunggu balasan Pengurus di percakapan ini."
          baris={[
            ['Pertanyaan', nota.pertanyaan ?? '-'],
            ['Diteruskan', formatTanggalJam(nota.waktu)],
          ]}
          catatan="Anda mendapat notifikasi saat Pengurus membalas."
          aksi={
            <button
              type="button"
              onClick={() => setNota(null)}
              className={`${kelasUtama} w-full`}
              autoFocus
            >
              Kembali ke chat
            </button>
          }
        />
      )}
    </section>
  );
}
