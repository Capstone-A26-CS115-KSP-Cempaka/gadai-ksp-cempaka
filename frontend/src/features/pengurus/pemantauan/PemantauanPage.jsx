import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { LencanaRisiko, TandaPenanda } from './Lencana';
import { DaftarLelang } from './DaftarLelang';
import { ModalDetail } from './ModalDetail';
import { ModalKontak } from './ModalKontak';
import { AlurLelang } from './Lelang';
import { keteranganPenanda } from './kontak';
import { halamanDariUrl, jumlahHalaman, PER_HALAMAN } from './halaman';
import { Paginasi } from './Paginasi';
import { pilihanRisiko, RISIKO, ringkasPrediksi, tanggalPendek } from './prediksi';
import { PilihanBulat } from '../PilihanBulat';
import { SaringanGadai } from '../SaringanGadai';
import { PilBagian } from './PilBagian';
import { BAGIAN_LELANG, bacaPenanda, GRUP, namaPenanda, saringGrup, SEGMEN } from './segmen';

const KOLOM =
  'lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.15fr)_148px] lg:items-center lg:gap-4';
// Dropdown filter setinggi bar tab (52 px), huruf sama persis dengan tab yang tidak aktif.
const DROPDOWN = 'min-h-13 text-xs font-semibold text-[#667085]';

const ambilPemantauan = (params) => api.get('/pemantauan', { params }).then((r) => r.data);

/** Kerangka baris saat data dimuat. */
function BarisMemuat() {
  return (
    <ul className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-4 px-4 py-4">
          <span className="h-4 w-24 rounded-full bg-[#f2f4f7]" />
          <span className="h-4 flex-1 rounded-full bg-[#f2f4f7]" />
          <span className="hidden h-4 w-32 rounded-full bg-[#f2f4f7] sm:block" />
          <span className="h-8 w-24 rounded-full bg-[#f2f4f7]" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Isi kolom Prediksi (FR-19): lencana Tinggi/Sedang/Rendah + kesimpulan ("Kemungkinan besar akan telat bayar.")
 * diikuti alasan singkat, tanpa persen.
 * Risiko tinggi mendapat rekomendasi "Hubungi anggota sebelum …" yang membuka pop up kontak.
 */
function SelPrediksi({ prediksi, nama, onHubungi }) {
  const r = ringkasPrediksi(prediksi);
  if (!r) return <p className="text-xs text-[#667085]">Belum ada prediksi</p>;
  return (
    <div className="flex flex-col items-start gap-1.5">
      {/* Latar lencana digeser ke kiri sebesar padding-nya, supaya teks "Tinggi" lurus dengan
          kalimat di bawahnya. */}
      <LencanaRisiko label={prediksi.label_risiko} kelas="-ml-2.5 px-2.5" />
      <p className="text-xs leading-[18px] text-[#667085]">
        <span className="font-semibold text-[#101828]">
          {r.kesimpulan}
          {r.alasan && '.'}
        </span>
        {r.alasan && ` ${r.alasan}`}
      </p>
      {r.aksi && (
        <button
          type="button"
          onClick={onHubungi}
          aria-label={`${r.aksi}: lihat nomor HP ${nama}`}
          className="-my-2.5 inline-flex min-h-11 items-center text-left text-xs font-semibold text-[#0b5d2a] hover:underline"
        >
          {/* Panah ikut baris terakhir teks saat terlipat di layar sempit. */}
          <span>
            {r.aksi}
            <ChevronRight className="ml-0.5 inline size-3.5 align-[-3px]" aria-hidden />
          </span>
        </button>
      )}
    </div>
  );
}

/**
 * FR-18 · Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, lelang + filter.
 * FR-19 · Prediksi risiko jatuh tempo berikutnya dari ai-service: label + alasan singkat di kolom
 * Prediksi, filter risiko (?risiko=), dan untuk risiko tinggi rekomendasi "Hubungi anggota
 * sebelum …" yang membuka pop up nomor HP anggota. "Lihat detail" (atau klik kode GD) membuka pop up
 * proses gadai + prediksi. Tab Jatuh tempo dan Batas lelang punya filter kecil Mendekati / Melewati
 * (lihat segmen.js).
 * Lelang dua langkah (FR-21): "Lelang barang" di pop up gadai yang melewati batas → status Dilelang,
 * gadai pindah ke tab Lelang bagian Dilelang; di sana "Tandai terjual" membuka alur S-32/S-32b →
 * status Terjual (bagian Terjual).
 */
export function PemantauanPage() {
  const [params, setParams] = useSearchParams();
  const penanda = params.get('penanda') ?? '';
  const cari = params.get('cari') ?? '';
  const risiko = params.get('risiko') ?? '';
  const jenis = params.get('jenis') ?? '';
  const bagian = params.get('bagian') === 'terjual' ? 'terjual' : 'dilelang';
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [terjual, setTerjual] = useState(null); // gadai dilelang yang sedang ditandai terjual
  const [pesan, setPesan] = useState(null); // gadai yang baru dimasukkan ke lelang
  const [kontak, setKontak] = useState(null); // gadai yang anggotanya sedang dihubungi
  const [detail, setDetail] = useState(null); // gadai yang detailnya sedang dibuka
  const [segar, setSegar] = useState(0);
  const [jumlahLelang, setJumlahLelang] = useState(null); // { dilelang, terjual }
  const { tab, sub } = bacaPenanda(penanda);
  const modeLelang = tab === 'dilelang';
  useJudul(
    terjual ? 'Tandai Terjual' : 'Pemantauan',
    terjual
      ? `${terjual.kode}, ${terjual.anggota.nama}, ${terjual.nama_barang}`
      : 'Pembayaran gadai aktif dan barang lelang, paling mendesak di atas',
  );

  // Kunci muat ulang memakai tab, bukan filter kecil: ganti Mendekati/Melewati tidak memuat ulang.
  const kunci = `${tab}|${risiko}|${cari}|${jenis}`;
  const refDaftar = useRef(null);
  const refPesan = useRef(null);
  // Pesan "masuk lelang" ada di atas halaman: gulir ke sana setelah pop up tertutup (di HP
  // halaman masih di posisi baris tadi).
  useEffect(() => {
    if (pesan) refPesan.current?.scrollIntoView({ block: 'nearest' });
  }, [pesan]);
  useEffect(() => {
    if (modeLelang) return undefined; // tab Lelang memuat daftarnya sendiri
    let usang = false;
    const k = `${tab}|${risiko}|${cari}|${jenis}`;
    ambilPemantauan({
      risiko: risiko || undefined,
      cari: cari || undefined,
      jenis_barang_id: jenis || undefined,
    }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [tab, risiko, cari, jenis, segar, modeLelang]);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    if (k === 'penanda') p.delete('bagian'); // bagian hanya berlaku di tab Lelang
    setParams(p, { replace: true });
  };
  // Di tab Lelang, tab & bagiannya adalah tampilan, bukan filter: yang dihapus hanya cari & jenis.
  const hapusFilter = () => {
    setKata('');
    if (!modeLelang) return setParams({}, { replace: true });
    const p = new URLSearchParams(params);
    for (const k of ['cari', 'jenis', 'hal']) p.delete(k);
    setParams(p, { replace: true });
  };
  const adaFilter = modeLelang ? Boolean(cari || jenis) : Boolean(tab || risiko || cari || jenis);
  const ringkasan = kini?.d?.ringkasan ?? hasil?.d?.ringkasan;
  const semua = kini?.d?.data ?? [];
  const { isiGrup, daftar, jumlah: jumlahSub } = saringGrup(semua, tab, sub);
  // Halaman ada di URL (?hal=) supaya tombol kembali dari halaman pembayaran tetap di halaman yang sama.
  const halaman = modeLelang
    ? halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER)
    : halamanDariUrl(params.get('hal'), jumlahHalaman(daftar.length));
  const barisHalaman = daftar.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };

  // Angka di tab yang sedang aktif: isi tab setelah saringan lain, sebelum filter kecil.
  const jumlahTab = modeLelang
    ? jumlahLelang && jumlahLelang.dilelang + jumlahLelang.terjual
    : kini?.d && isiGrup.length;

  // Kalimat filter yang sedang aktif, mis. "Melewati jatuh tempo, prediksi tinggi, "budi"".
  const keteranganFilter = [
    namaPenanda(tab, sub),
    !modeLelang && RISIKO[risiko] && `prediksi ${RISIKO[risiko].label.toLowerCase()}`,
    !modeLelang && risiko === 'belum_ada' && 'belum ada prediksi',
    jenis && 'jenis barang',
    cari && `"${cari}"`,
  ]
    .filter(Boolean)
    .join(', ');

  const kosongEl = (
    <div className="space-y-3 rounded-2xl border border-dashed border-[#e4e7ec] px-4 py-8 text-center">
      <p className="text-sm font-semibold text-[#101828]">
        {adaFilter
          ? 'Tidak ada gadai yang cocok'
          : modeLelang
            ? 'Belum ada barang lelang'
            : 'Belum ada gadai'}
      </p>
      <p className="text-sm text-[#667085]">
        {modeLelang && !adaFilter
          ? bagian === 'terjual'
            ? 'Belum ada barang lelang yang terjual.'
            : 'Belum ada barang yang sedang dilelang.'
          : adaFilter
            ? `Belum ada gadai untuk filter ${keteranganFilter}.`
            : 'Belum ada gadai aktif saat ini.'}
      </p>
      {adaFilter && (
        <button type="button" onClick={hapusFilter} className={cn(pill, warna.soft)}>
          Hapus filter
        </button>
      )}
    </div>
  );

  // Tandai terjual membuka alur satu halaman penuh (Figma S-32/S-32b), bukan pop up.
  if (terjual)
    return (
      <AlurLelang
        t={terjual}
        onTutup={() => setTerjual(null)}
        onSelesai={() => {
          setTerjual(null);
          setSegar((n) => n + 1);
        }}
      />
    );

  // Setelah masuk lelang: buka tab Lelang bagian Dilelang.
  const bukaLelang = () => {
    setPesan(null);
    setParams({ penanda: 'dilelang' }, { replace: true });
  };

  return (
    <div className="space-y-4">
      {/* Satu baris filter: tab penanda + prediksi + jenis barang + pencarian. Bila tidak muat,
          kotak cari turun ke baris baru (tidak menyempit sampai teksnya terpotong). */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 lg:mx-0 lg:w-auto lg:px-0">
          <div className="flex w-max gap-1 rounded-full bg-white p-1">
            {SEGMEN.map(([nilai, label]) => {
              const aktif = tab === nilai;
              return (
                <button
                  key={nilai || 'semua'}
                  type="button"
                  onClick={() => ubah('penanda', nilai)}
                  aria-pressed={aktif}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
                    aktif ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-[#f5f7f6]',
                  )}
                >
                  {label}
                  {aktif && (
                    <span className="rounded-full bg-[#99ff00] px-1.5 text-[#0e2a1a]">
                      {jumlahTab ?? '–'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        {/* Prediksi tidak berlaku untuk barang yang sudah dilelang. */}
        {!modeLelang && (
          <PilihanBulat
            label="Prediksi risiko"
            value={risiko}
            onChange={(v) => ubah('risiko', v)}
            kelas={DROPDOWN}
            pilihan={pilihanRisiko(ringkasan, risiko).map(([nilai, label]) => ({ nilai, label }))}
          />
        )}
        <SaringanGadai jenis={jenis} onJenis={(v) => ubah('jenis', v)} kelas={DROPDOWN} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="flex w-full gap-2 sm:w-auto sm:min-w-72 sm:flex-1"
        >
          <label className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white pl-4.5">
            <Search className="size-4.5 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari kode GD, barang, nama, atau kode anggota</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={100}
              placeholder="Cari nama, kode GD, barang"
              className="w-full min-w-0 bg-transparent pr-4 text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'h-13 px-6')}>
            Cari
          </button>
        </form>
      </div>

      {pesan && (
        // Di HP header menempel di atas: beri jarak supaya pesan tidak tertutup saat digulir ke sini.
        <div ref={refPesan} className="scroll-mt-20 lg:scroll-mt-4">
          <Alert
            variant="success"
            className="relative rounded-2xl py-2 pr-12 sm:flex sm:items-center sm:gap-3"
          >
            <p className="py-1.5 sm:flex-1">
              <span className="font-semibold">{pesan.kode}</span> masuk lelang. Statusnya Dilelang
              dan tidak bisa dibayar atau ditebus lagi.
            </p>
            {!modeLelang && (
              <button
                type="button"
                onClick={bukaLelang}
                className="-my-1 inline-flex min-h-11 items-center gap-1 font-semibold whitespace-nowrap underline-offset-2 hover:underline"
              >
                Buka tab Lelang <ChevronRight className="size-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPesan(null)}
              aria-label="Tutup pesan"
              className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full hover:bg-black/5 max-sm:top-1 max-sm:translate-y-0"
            >
              <X className="size-4" aria-hidden />
            </button>
          </Alert>
        </div>
      )}

      <section ref={refDaftar} className={cn(kartu, 'scroll-mt-4 space-y-3')}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-base font-bold text-[#101828]">
            {modeLelang ? 'Barang dilelang' : 'Daftar prioritas'}
          </h2>
          {/* Filter kecil di kanan judul (di HP turun ke baris sendiri). */}
          {GRUP[tab] && (
            <div className="w-full sm:ml-auto sm:w-auto">
              <PilBagian
                label={`Saring ${SEGMEN.find(([k]) => k === tab)[1].toLowerCase()}`}
                nilai={sub}
                onPilih={(v) => ubah('penanda', v || tab)}
                pilihan={[
                  { nilai: '', label: 'Semua', jumlah: kini?.d ? isiGrup.length : null },
                  ...GRUP[tab].map(([nilai, label]) => ({
                    nilai,
                    label,
                    jumlah: kini?.d ? jumlahSub[nilai] : null,
                  })),
                ]}
              />
            </div>
          )}
          {modeLelang && (
            <div className="w-full sm:ml-auto sm:w-auto">
              <PilBagian
                label="Bagian lelang"
                nilai={bagian}
                onPilih={(b) => ubah('bagian', b === 'terjual' ? b : '')}
                pilihan={BAGIAN_LELANG.map(([nilai, label]) => ({
                  nilai,
                  label,
                  jumlah: jumlahLelang?.[nilai],
                }))}
              />
            </div>
          )}
        </div>

        {modeLelang ? (
          <DaftarLelang
            bagian={bagian}
            cari={cari}
            jenis={jenis}
            halaman={halaman}
            onHalaman={gantiHalaman}
            onJumlah={setJumlahLelang}
            onDetail={setDetail}
            onTerjual={setTerjual}
            segar={segar}
            kosong={kosongEl}
          />
        ) : (
          <>
            {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
            {!kini && <BarisMemuat />}
            {kini?.d && daftar.length === 0 && kosongEl}

            {daftar.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
                <div
                  className={cn(
                    KOLOM,
                    'hidden h-10 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085]',
                  )}
                  aria-hidden
                >
                  <span>GADAI</span>
                  <span>ANGGOTA</span>
                  <span>PREDIKSI</span>
                  <span className="whitespace-nowrap">STATUS PEMBAYARAN</span>
                  <span />
                </div>
                <ul className="divide-y divide-[#e4e7ec]">
                  {barisHalaman.map((t) => {
                    const ket = keteranganPenanda(t, tanggalPendek(t.jatuh_tempo));
                    return (
                      <li key={t.kode} className="px-4 py-3 hover:bg-[#fafbfa]">
                        <div className={cn(KOLOM, 'flex flex-col gap-3')}>
                          {/* Gadai */}
                          <div className="flex min-w-0 flex-col items-start gap-0.5">
                            <button
                              type="button"
                              onClick={() => setDetail(t)}
                              aria-label={`Lihat detail ${t.kode}`}
                              className="-my-1 inline-flex min-h-8 items-center text-left text-sm font-semibold text-[#0b5d2a] hover:underline"
                            >
                              {t.kode}
                            </button>
                            <p
                              className="max-w-full truncate text-xs text-[#667085]"
                              title={t.nama_barang}
                            >
                              {t.nama_barang}
                            </p>
                            {t.ada_bukti_menunggu && (
                              <span className="mt-1 inline-block rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#3538cd]">
                                Bukti transfer menunggu
                              </span>
                            )}
                          </div>
                          {/* Anggota */}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#101828]">
                              {t.anggota.nama}
                            </p>
                            <p className="text-xs text-[#667085]">
                              {t.anggota.kode_anggota ?? '-'}, {formatRupiah(t.pinjaman)}
                            </p>
                          </div>
                          {/* Prediksi: perkiraan jatuh tempo berikutnya */}
                          <div className="min-w-0">
                            <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                              PREDIKSI
                            </p>
                            <SelPrediksi
                              prediksi={t.prediksi}
                              nama={t.anggota.nama}
                              onHubungi={() => setKontak(t)}
                            />
                          </div>
                          {/* Status pembayaran: kondisi sekarang (teks berwarna, beda dari lencana Prediksi) */}
                          <div className="min-w-0">
                            <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                              STATUS PEMBAYARAN
                            </p>
                            <TandaPenanda penanda={t.penanda} keterangan={ket.teks} />
                          </div>
                          {/* Aksi */}
                          <div className="flex items-center lg:justify-end">
                            <button
                              type="button"
                              onClick={() => setDetail(t)}
                              className={cn(
                                warna.lime,
                                'inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3.5 text-xs font-semibold whitespace-nowrap lg:w-37 lg:flex-none',
                              )}
                            >
                              Lihat detail
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {daftar.length > 0 && (
              <Paginasi halaman={halaman} jumlah={daftar.length} onGanti={gantiHalaman} />
            )}
          </>
        )}
      </section>

      {detail && (
        <ModalDetail
          t={detail}
          onTutup={() => setDetail(null)}
          onHubungi={() => {
            setDetail(null);
            setKontak(detail);
          }}
          onMasukLelang={() => {
            setDetail(null);
            setPesan({ kode: detail.kode });
            setSegar((n) => n + 1);
          }}
          onTerjual={() => {
            setDetail(null);
            setTerjual(detail);
          }}
        />
      )}
      {kontak && <ModalKontak t={kontak} onTutup={() => setKontak(null)} />}
    </div>
  );
}
