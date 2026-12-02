import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Lock,
  MessageSquareText,
  MessageSquareShare,
  Phone,
  RotateCcw,
  SendHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { kirimPesan, teruskanKeluhan } from '@/api/asisten';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { useJudul } from '../useJudul';

/**
 * A13 Asisten: obrolan tentang ketentuan gadai dan status milik sendiri (FR-26, FR-27).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Jawaban keluhan memunculkan "Teruskan ke Pengurus"; keluhan baru diteruskan setelah anggota
 * menekannya (FR-29, keputusan review #47).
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
const CHIP = [
  [
    'Ketentuan gadai',
    [
      ['Arti bunga 8%', 'Apa arti bunga 8%?'],
      ['Masa gadai', 'Berapa lama masa gadai?'],
      ['Persentase pinjaman', 'Berapa persen pinjaman dari nilai taksiran?'],
      ['Jenis barang diterima', 'Barang apa saja yang bisa digadaikan?'],
      ['Cara tebus & bayar', 'Bagaimana cara menebus barang dan membayar bunga?'],
      ['Aturan lelang', 'Bagaimana aturan lelang?'],
    ],
  ],
  [
    'Status transaksi',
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
  typeof s === 'string' ? s : [s?.kode, s?.judul].filter(Boolean).join(' · ');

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
        <p className="wrap-break-word whitespace-pre-line">
          {ketik != null ? (
            <>
              <span className="sr-only">{p.teks}</span>
              <span aria-hidden>{p.teks.slice(0, ketik)}</span>
            </>
          ) : saya || p.galat ? (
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
        {p.diteruskan && (
          <p className="mt-2 text-xs font-semibold text-success">Sudah diteruskan ke Pengurus</p>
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
  const [menunggu, setMenunggu] = useState(false);
  const [kontak, setKontak] = useState(false);
  const [diteruskan, setDiteruskan] = useState(null);
  const layar = useRef(null);
  const nomor = useRef(1);

  useEffect(() => {
    layar.current.scrollTop = layar.current.scrollHeight;
  }, [pesan, menunggu]);

  useEffect(() => {
    if (hurufSapaan >= SAPAAN.length) return;
    const t = setTimeout(
      () => setHurufSapaan((n) => Math.min(SAPAAN.length, Math.max(0, n) + HURUF_PER_LANGKAH)),
      hurufSapaan < 0 ? JEDA_TITIK : JEDA_HURUF,
    );
    return () => clearTimeout(t);
  }, [hurufSapaan]);

  const tambah = (isi) =>
    setPesan((lama) => [...lama, { id: nomor.current++, waktu: new Date(), ...isi }]);

  const tanya = async (isi) => {
    setMenunggu(true);
    try {
      const j = await kirimPesan({ sesi_id: sesiId, pesan: isi });
      if (!j?.jawaban || j.fallback) throw new Error(SIBUK);
      tambah({
        dari: 'asisten',
        teks: j.jawaban,
        sumber: j.sumber,
        keluhan: j.intent === 'keluhan' && !!j.percakapan_id,
        percakapanId: j.percakapan_id,
        pertanyaan: isi,
      });
    } catch (err) {
      // Galat yang bisa diperbaiki anggota ditampilkan apa adanya; sisanya dianggap sibuk.
      const teksGalat = [400, 403, 429].includes(err.status) ? err.message : SIBUK;
      tambah({ dari: 'asisten', teks: teksGalat, galat: true, ulangi: isi });
    } finally {
      setMenunggu(false);
    }
  };

  const ubahPesan = (id, isi) =>
    setPesan((lama) => lama.map((x) => (x.id === id ? { ...x, ...isi } : x)));

  const teruskan = async (p) => {
    ubahPesan(p.id, { meneruskan: true });
    try {
      await teruskanKeluhan(p.percakapanId);
      ubahPesan(p.id, { keluhan: false, meneruskan: false, diteruskan: true });
      setDiteruskan(p.pertanyaan);
    } catch (err) {
      ubahPesan(p.id, { meneruskan: false });
      tambah({ dari: 'asisten', teks: err.message || SIBUK, galat: true });
    }
  };

  const kirim = (isi) => {
    const bersih = isi.trim();
    if (!bersih || menunggu) return;
    setHurufSapaan(SAPAAN.length); // anggota tidak perlu menunggu sapaan selesai diketik
    tambah({ dari: 'saya', teks: bersih });
    setTeks('');
    tanya(bersih);
  };

  const terakhir = pesan.at(-1);

  return (
    <section className="grid gap-4 lg:h-[calc(100dvh-7rem)] lg:min-h-120 lg:grid-cols-[300px_1fr]">
      {/* Ponsel: chip di atas, obrolan satu layar, kontak di bawah. Laptop: semuanya satu panel kiri. */}
      <aside className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:rounded-3xl lg:bg-background lg:p-5">
        <div className="min-w-0 space-y-2 rounded-3xl bg-background p-4 lg:space-y-4 lg:p-0">
          {CHIP.map(([judul, isi]) => (
            <div key={judul}>
              <h2 className="text-sm font-bold">{judul}</h2>
              <div className="mt-1 flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:mt-2 lg:overflow-visible lg:pb-0">
                {isi.map(([label, tanyaan]) => (
                  <button
                    key={label}
                    type="button"
                    disabled={menunggu}
                    onClick={() => kirim(tanyaan)}
                    className="min-h-9 shrink-0 rounded-full bg-muted px-3 text-xs font-semibold hover:bg-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="order-last space-y-3 rounded-3xl bg-background p-4 lg:order-0 lg:mt-auto lg:p-0">
          <p className="flex gap-2 rounded-xl bg-muted p-3 text-xs">
            <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            Asisten hanya membaca data milik Anda. Keluhan diteruskan ke Pengurus.
          </p>
          <Button
            variant="secondary"
            className="w-full rounded-full"
            onClick={() => setKontak(true)}
          >
            Hubungi Pengurus
          </Button>
        </div>
      </aside>

      <div className="flex h-[calc(100dvh-18rem)] min-h-80 min-w-0 flex-col rounded-3xl bg-background p-3 sm:p-4 lg:h-auto lg:min-h-0">
        <div className="flex items-center gap-3 pb-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary">
            <MessageSquareText className="size-5 text-primary" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-bold">Asisten KSP Cempaka</p>
            <p className="text-xs text-muted-foreground">Menjawab ketentuan & status gadai Anda</p>
          </div>
        </div>

        <ul
          ref={layar}
          role="log"
          aria-label="Percakapan"
          aria-busy={menunggu}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-2xl bg-muted p-3 sm:p-4"
        >
          {pesan.map((p) => {
            // Tombol hanya di pesan terakhir, supaya pilihan lama tidak bisa ditekan lagi.
            const bisa = p === terakhir && !menunggu;
            const sapaanDiketik = p.id === 0 && hurufSapaan < SAPAAN.length;
            if (sapaanDiketik && hurufSapaan < 0) return <Mengetik key={p.id} />;
            return (
              <Gelembung
                key={p.id}
                p={p}
                ketik={sapaanDiketik ? hurufSapaan : undefined}
                onUlangi={bisa && p.ulangi ? () => tanya(p.ulangi) : undefined}
                onTeruskan={bisa && p.keluhan ? () => teruskan(p) : undefined}
                onTolak={() => ubahPesan(p.id, { keluhan: false })}
              />
            );
          })}
          {menunggu && <Mengetik />}
        </ul>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            kirim(teks);
          }}
          className="mt-3 flex items-center gap-2 rounded-full border border-border p-1.5 pl-4 focus-within:ring-2 focus-within:ring-ring"
        >
          <label htmlFor="pertanyaan" className="sr-only">
            Tulis pertanyaan
          </label>
          <input
            id="pertanyaan"
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            maxLength={MAKS_PESAN}
            placeholder="Tulis pertanyaan…"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Kirim"
            disabled={!teks.trim() || menunggu}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
          >
            <SendHorizontal className="size-5" aria-hidden />
          </button>
        </form>
      </div>

      {diteruskan && (
        <Modal
          judul="Diteruskan ke Pengurus"
          ikon={MessageSquareShare}
          onTutup={() => setDiteruskan(null)}
        >
          <p className="mt-2 text-sm text-muted-foreground">
            Keluhan Anda sudah diteruskan. Pengurus akan menindaklanjuti langsung di kantor atau
            menghubungi Anda.
          </p>
          <dl className="mt-4 rounded-xl bg-muted p-4 text-left text-sm">
            <dt className="text-muted-foreground">Keluhan</dt>
            <dd className="mt-1 line-clamp-3 font-semibold wrap-break-word">{diteruskan}</dd>
          </dl>
          <Button className="mt-5 w-full rounded-full" onClick={() => setDiteruskan(null)}>
            Kembali ke chat
          </Button>
        </Modal>
      )}
      {kontak && (
        <Modal judul="Hubungi Pengurus" ikon={Phone} onTutup={() => setKontak(false)}>
          <p className="mt-2 text-sm text-muted-foreground">
            Datang ke kantor koperasi untuk bertanya atau menyampaikan keluhan.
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
          <Button className="mt-5 w-full rounded-full" onClick={() => setKontak(false)}>
            Mengerti
          </Button>
        </Modal>
      )}
    </section>
  );
}
