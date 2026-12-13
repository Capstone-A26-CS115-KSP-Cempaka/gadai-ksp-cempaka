import { useState } from 'react';
import { Check, FileText, Info, Loader2, Save, X } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Ringkasan } from '@/features/anggota/Alur';
import { TombolDokumen } from '@/features/anggota/TombolDokumen';
import { formatPersen, formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur, NotaHasil, TombolLanjut } from '../alur';
import { useParameter } from '../useParameter';
import { pill, warna } from '../verifikasi/gaya';
import { BerkasBaris, StripBarang } from './bagian';

const HARI = 86_400_000;
const LANGKAH = ['Cek fisik', 'Kondisi', 'Pinjaman', 'Simpan'];
const lapisKartu = 'mx-auto w-full max-w-155 space-y-4 rounded-3xl bg-white p-5 sm:p-6';
const masukan =
  'w-full min-h-12 rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3.5 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm';

// Figma S-12 Grade kondisi.
const GRADE = [
  ['A', 'Mulus & lengkap'],
  ['B', 'Lecet / kurang aksesori'],
  ['C', 'Cacat ringan'],
];
const persenFaktor = (f) => `${Math.round(f * 100)}%`;

/** Pilihan besar dua tombol (Sesuai / Tidak sesuai). */
function PilihSesuai({ nilai, onPilih }) {
  return (
    <div role="radiogroup" className="grid grid-cols-2 gap-3">
      {[
        [true, 'Sesuai', Check, 'border-[#059638] bg-[#e7f6ec]', 'text-[#059638]'],
        [false, 'Tidak sesuai', X, 'border-[#dc2626] bg-[#fdecec]', 'bg-[#fdecec] text-[#dc2626]'],
      ].map(([v, label, Ikon, aktif, ikon]) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={nilai === v}
          onClick={() => onPilih(v)}
          className={cn(
            'flex min-h-14 items-center gap-3 rounded-2xl border-[1.5px] px-4 text-left font-semibold text-[#101828]',
            nilai === v ? aktif : 'border-[#e4e7ec] bg-white hover:bg-[#f5f7f6]',
          )}
        >
          <span className={cn('flex size-8 items-center justify-center rounded-full', ikon)}>
            <Ikon className="size-4" aria-hidden />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * FR-36 · Figma S-11 cek fisik → S-12 kondisi → S-13 pinjaman (saran BR-31 dari back-end) →
 * S-14 simpan, lalu nota S-15. Tidak sesuai = tolak barang dengan alasan.
 * @param {{ p: object, kembali: object|string, onSelesai: (hasil: object) => void }} props
 */
export function PeninjauanBarang({ p, kembali, onSelesai }) {
  const param = useParameter();
  const [langkah, setLangkah] = useState(1);
  const [sesuai, setSesuai] = useState(true);
  const [dokumen, setDokumen] = useState(null); // true = asli dibawa, false = tidak ada
  const [alasan, setAlasan] = useState('');
  const [grade, setGrade] = useState(null);
  const [pinjaman, setPinjaman] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);
  const [kini] = useState(Date.now);

  const sisaHari = Math.ceil((new Date(p.batas_kedatangan) - kini) / HARI);
  const saran = grade && p.saran?.[grade];
  const nominal = Number(pinjaman.replace(/\D/g, ''));
  // BR-08: batas maks ikut grade kondisi (= saran sistem), sama dengan hitungan back-end.
  const maks = saran?.pinjaman ?? p.pinjaman_maks;
  const diAtasMaks = nominal > maks;
  // Pengajuan online: tidak boleh melebihi yang diminta anggota (back-end menolak dengan 400).
  const lewatDiminta = nominal > p.pinjaman_diminta;
  const pinjamanSah = nominal > 0 && lokasi.trim() && !lewatDiminta && (!diAtasMaks || konfirmasi);
  const alasanBersih = alasan.trim();

  async function kirim(body) {
    setProses(true);
    setGalat('');
    try {
      const data = (await api.post(`/pengajuan/${p.kode}/peninjauan`, body)).data;
      if (data.transaksi) setHasil(data.transaksi);
      onSelesai(data);
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  const strip = (
    <StripBarang
      p={p}
      kanan={
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#fef4e2] px-2.5 py-1 text-xs font-semibold text-[#b45309] sm:inline-flex">
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {sisaHari > 0 ? `Batas datang ${sisaHari} hari lagi` : 'Batas datang hari ini'}
        </span>
      }
    />
  );
  const kepala = (
    <KepalaAlur
      label={langkah === 1 ? 'Daftar pengajuan' : 'Kembali'}
      ke={langkah === 1 ? kembali : undefined}
      onKembali={() => setLangkah(langkah - 1)}
      langkah={LANGKAH}
      aktif={langkah}
    />
  );
  const tombolKembali = (
    <button
      type="button"
      onClick={() => setLangkah(langkah - 1)}
      className={cn(pill, warna.soft, 'max-sm:hidden')}
    >
      Kembali
    </button>
  );

  // S-11 Cek fisik.
  if (langkah === 1)
    return (
      <div className="space-y-4">
        {kepala}
        {strip}
        <section className={lapisKartu}>
          <div>
            <h2 className="font-heading text-xl font-bold text-[#101828]">
              Barang sesuai foto & dokumen?
            </h2>
            <p className="mt-1 text-sm text-[#667085]">
              Bandingkan barang yang dibawa dengan foto pengajuan.
            </p>
          </div>
          <BerkasBaris p={p} tanpaDokumen />
          <PilihSesuai
            nilai={sesuai}
            onPilih={(v) => {
              setSesuai(v);
              setGalat('');
            }}
          />

          {sesuai ? (
            p.dokumen_wajib && (
              <div className="space-y-2.5 rounded-2xl bg-[#f5f7f6] p-3.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#101828]">
                  Dokumen wajib
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-[#667085]">
                    Master Data, {p.jenis}
                  </span>
                </p>
                <div className="flex flex-col gap-2.5 rounded-xl bg-white p-3 sm:flex-row sm:items-center">
                  <span className="flex min-w-0 flex-1 items-center gap-2.5 text-sm text-[#101828]">
                    <FileText className="size-4 shrink-0 text-[#667085]" aria-hidden />
                    {p.dokumen_wajib}
                  </span>
                  <div role="radiogroup" aria-label="Dokumen wajib" className="flex gap-1.5">
                    {[
                      [true, 'Asli dibawa', Check],
                      [false, 'Tidak ada', X],
                    ].map(([v, label, Ikon]) => (
                      <button
                        key={label}
                        type="button"
                        role="radio"
                        aria-checked={dokumen === v}
                        onClick={() => setDokumen(v)}
                        className={cn(
                          'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold',
                          dokumen === v
                            ? v
                              ? 'border-[#059638] bg-[#e7f6ec] text-[#0b5d2a]'
                              : 'border-[#dc2626] bg-[#fdecec] text-[#dc2626]'
                            : 'border-transparent bg-[#f5f7f6] text-[#667085]',
                        )}
                      >
                        <Ikon className="size-3.5" aria-hidden /> {label}
                      </button>
                    ))}
                  </div>
                </div>
                {dokumen === false && (
                  <p className="text-xs text-[#b42318]">
                    Dokumen wajib tidak ada. Pilih Tidak sesuai untuk menolak barang.
                  </p>
                )}
              </div>
            )
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="alasan-tinjau" className="block text-sm font-semibold text-[#101828]">
                Alasan penolakan setelah cek fisik (wajib)
              </label>
              <textarea
                id="alasan-tinjau"
                rows={3}
                maxLength={200}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: Layar retak, tidak sesuai foto pengajuan."
                className={masukan}
              />
              <p className="text-xs text-[#667085]">Tulis alasan minimal 5 karakter.</p>
            </div>
          )}

          {galat && <Alert variant="error">{galat}</Alert>}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#667085]">
              Tidak sesuai, rusak, atau anggota tidak setuju? Pilih Tidak sesuai.
            </p>
            {sesuai ? (
              <TombolLanjut
                disabled={!!p.dokumen_wajib && dokumen !== true}
                onClick={() => setLangkah(2)}
              />
            ) : (
              <button
                type="button"
                onClick={() => kirim({ aksi: 'tolak', alasan: alasanBersih })}
                disabled={alasanBersih.length < 5 || proses}
                className={cn(pill, warna.danger)}
              >
                {proses ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <X className="size-4" aria-hidden />
                )}
                Tolak barang
              </button>
            )}
          </div>
        </section>
      </div>
    );

  // S-12 Kondisi.
  if (langkah === 2)
    return (
      <div className="space-y-4">
        {kepala}
        {strip}
        <section className={lapisKartu}>
          <h2 className="font-heading text-xl font-bold text-[#101828]">Pilih kondisi barang</h2>
          <div role="radiogroup" aria-label="Grade kondisi" className="space-y-2.5">
            <p className="text-sm font-semibold text-[#101828]">Grade kondisi</p>
            {GRADE.map(([g, ket]) => {
              const pilih = grade === g;
              const faktor = p.saran?.[g]?.faktor;
              return (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={pilih}
                  onClick={() => {
                    setGrade(g);
                    setKonfirmasi(false);
                  }}
                  className={cn(
                    'flex min-h-15 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3.5 text-left',
                    pilih ? 'border-[#059638] bg-[#e7f6ec]' : 'border-[#e4e7ec] bg-white',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg font-semibold',
                      pilih ? 'bg-[#0e2a1a] text-[#b6f24a]' : 'bg-[#f5f7f6] text-[#101828]',
                    )}
                  >
                    {g}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#101828]">Grade {g}</span>
                    <span className="block text-xs text-[#667085]">{ket}</span>
                  </span>
                  {faktor != null && (
                    <span className="font-semibold text-[#101828]">{persenFaktor(faktor)}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2.5">
            {tombolKembali}
            <TombolLanjut
              disabled={!grade}
              onClick={() => {
                if (!pinjaman && saran)
                  setPinjaman(String(Math.min(saran.pinjaman, p.pinjaman_diminta)));
                setLangkah(3);
              }}
            />
          </div>
        </section>
      </div>
    );

  // S-13 Pinjaman.
  if (langkah === 3)
    return (
      <div className="space-y-4">
        {kepala}
        {strip}
        <section className={lapisKartu}>
          <h2 className="font-heading text-xl font-bold text-[#101828]">Tentukan pinjaman</h2>
          <div className="space-y-3 rounded-2xl bg-[#f5f7f6] p-3">
            <div className="grid gap-2.5 sm:grid-cols-3">
              {[
                ['Diminta anggota', p.pinjaman_diminta],
                saran && [`Saran sistem, grade ${grade}`, saran.pinjaman, true],
                ['Batas maks.', maks],
              ]
                .filter(Boolean)
                .map(([label, n, sorot]) => (
                  <div
                    key={label}
                    className={cn(
                      'rounded-xl bg-white px-3.5 py-3',
                      sorot && 'border-[1.5px] border-[#059638]',
                    )}
                  >
                    <p className="text-xs text-[#667085]">{label}</p>
                    <p
                      className={cn(
                        'mt-1 font-semibold',
                        sorot ? 'text-[#0b5d2a]' : 'text-[#101828]',
                      )}
                    >
                      {formatRupiah(n)}
                    </p>
                  </div>
                ))}
            </div>
            {saran && p.estimasi_taksiran != null && (
              <p className="px-1 text-xs text-[#667085]">
                Saran = acuan {formatRupiah(p.estimasi_taksiran)} × {persenFaktor(saran.faktor)}{' '}
                kondisi grade {grade} × {p.persen}% pinjaman maks. {p.jenis?.toLowerCase()}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pinjaman" className="block text-sm font-semibold text-[#101828]">
              Pinjaman disetujui *
            </label>
            <div className="flex gap-2.5">
              <input
                id="pinjaman"
                inputMode="numeric"
                value={nominal ? `Rp ${nominal.toLocaleString('id-ID')}` : ''}
                onChange={(e) => {
                  setPinjaman(e.target.value);
                  setKonfirmasi(false);
                }}
                className={cn(masukan, 'font-semibold')}
              />
              {saran && (
                <button
                  type="button"
                  onClick={() => {
                    setPinjaman(String(Math.min(saran.pinjaman, p.pinjaman_diminta)));
                    setKonfirmasi(false);
                  }}
                  className="min-h-12 shrink-0 rounded-xl bg-[#e7f6ec] px-4 text-sm font-semibold text-[#0b5d2a]"
                >
                  Pakai saran
                </button>
              )}
            </div>
            {lewatDiminta ? (
              <p className="text-xs text-destructive">
                Tidak boleh melebihi yang diminta anggota ({formatRupiah(p.pinjaman_diminta)}).
              </p>
            ) : (
              <p className="text-xs text-[#667085]">
                Rentang acuan {formatRupiah(p.pinjaman_min)} – {formatRupiah(p.pinjaman_maks)}
              </p>
            )}
          </div>
          {diAtasMaks && !lewatDiminta && (
            <label className="flex min-h-11 items-start gap-2 rounded-xl bg-[#fff7e6] p-3 text-xs text-[#7a4b00]">
              <input
                type="checkbox"
                checked={konfirmasi}
                onChange={(e) => setKonfirmasi(e.target.checked)}
                className="mt-0.5 size-5 shrink-0"
              />
              Pinjaman melebihi maksimal grade {grade} {formatRupiah(maks)}. Saya yakin dan
              keputusan ini akan dicatat di jejak audit.
            </label>
          )}
          <div className="space-y-1.5">
            <label htmlFor="lokasi" className="block text-sm font-semibold text-[#101828]">
              Lokasi barang *
            </label>
            <input
              id="lokasi"
              maxLength={30}
              value={lokasi}
              onChange={(e) => setLokasi(e.target.value)}
              placeholder="Contoh: Brankas 1, laci 3"
              className={masukan}
            />
          </div>
          <div className="flex justify-end gap-2.5">
            {tombolKembali}
            <TombolLanjut disabled={!pinjamanSah} onClick={() => setLangkah(4)} />
          </div>
        </section>
      </div>
    );

  // S-14 Simpan, lalu nota S-15.
  const bunga = param.bunga_persen != null ? `${formatPersen(param.bunga_persen)} / bulan` : '-';
  return (
    <div className="space-y-4">
      {kepala}
      <section className={lapisKartu}>
        <h2 className="font-heading text-xl font-bold text-[#101828]">
          Simpan transaksi {p.kode}?
        </h2>
        <Ringkasan
          baris={[
            ['Barang', `${p.nama_barang}, ${p.jumlah} ${p.satuan ?? 'unit'}`],
            ['Cek fisik', 'Sesuai'],
            ['Grade kondisi', `${grade}, ${saran ? persenFaktor(saran.faktor) : '-'}`],
            ...(p.dokumen_wajib ? [['Dokumen wajib', `${p.dokumen_wajib}, asli`]] : []),
            ['Lokasi barang', lokasi.trim()],
            ['Pinjaman disetujui', formatRupiah(nominal), 'font-semibold text-[#0b5d2a]'],
            ['Bunga', bunga],
          ]}
        />
        <p className="flex items-start gap-2.5 rounded-xl bg-[#e8f0fe] px-3.5 py-3 text-sm text-[#101828]">
          <Info className="mt-0.5 size-4 shrink-0 text-[#2563eb]" aria-hidden />
          Setelah disimpan, transaksi berstatus Gadai Aktif dan dana diserahkan ke anggota.
        </p>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setLangkah(3)}
            disabled={proses}
            className={cn(pill, warna.soft)}
          >
            Ubah
          </button>
          <button
            type="button"
            onClick={() => {
              setSesuai(false);
              setLangkah(1);
            }}
            disabled={proses}
            className={cn(pill, warna.danger)}
          >
            <X className="size-4" aria-hidden /> Tolak
          </button>
          <button
            type="button"
            onClick={() =>
              kirim({
                aksi: 'simpan',
                pinjaman_disetujui: nominal,
                lokasi_barang: lokasi.trim(),
                grade_kondisi: grade,
                konfirmasi_di_atas_maks: konfirmasi,
              })
            }
            disabled={proses}
            className={cn(pill, warna.lime)}
          >
            {proses ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            Simpan Transaksi
          </button>
        </div>
      </section>

      {hasil && (
        <NotaHasil
          judul={`Transaksi ${hasil.kode} dibuat`}
          chip="Gadai Aktif"
          baris={[
            ['Kode transaksi', hasil.kode, 'font-semibold'],
            ...(hasil.anggota
              ? [['Anggota', `${hasil.anggota.nama}, ${hasil.anggota.kode_anggota}`]]
              : []),
            ['Kode verifikasi', hasil.kode_verifikasi],
            ['Barang', hasil.nama_barang],
            ['Grade kondisi', hasil.grade_kondisi],
            ...(p.dokumen_wajib ? [['Dokumen wajib', `${p.dokumen_wajib}, asli`]] : []),
            ['Lokasi barang', hasil.lokasi_barang],
            ['Pinjaman disetujui', formatRupiah(hasil.pinjaman_disetujui), 'font-semibold'],
            ['Bunga', `${formatPersen(hasil.bunga_persen)} / bulan`],
            ['Tanggal gadai', formatTanggal(hasil.tanggal_gadai)],
            ['Jatuh tempo pertama', formatTanggal(hasil.jatuh_tempo)],
          ]}
          aksi={
            <>
              <div className="flex-1 [&>span]:w-full">
                <TombolDokumen
                  kode={hasil.kode}
                  jenis="surat-gadai"
                  className={cn(pill, 'w-full bg-white text-[#101828] hover:bg-[#f5f7f6]')}
                >
                  Cetak surat gadai
                </TombolDokumen>
              </div>
              <button
                type="button"
                onClick={() => onSelesai({ selesai: true })}
                className={cn(pill, warna.lime, 'flex-1')}
              >
                Kembali ke daftar
              </button>
            </>
          }
        />
      )}
    </div>
  );
}
