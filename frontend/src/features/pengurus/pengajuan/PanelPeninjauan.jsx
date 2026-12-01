import { useState } from 'react';
import { Check, Loader2, Printer } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatPersen, formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';

const masukan =
  'w-full min-h-12 rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm';

// Figma "05 Peninjauan Barang" → Grade Kondisi.
const GRADE = [
  ['A', 'Mulus & lengkap'],
  ['B', 'Lecet / kurang aksesori'],
  ['C', 'Cacat ringan'],
];

const persenFaktor = (f) => `${Math.round(f * 100)}%`;

/** Judul bernomor "2 Cek fisik barang" / "3 Tentukan pinjaman". */
const Langkah = ({ no, children }) => (
  <h3 className="flex items-center gap-2.5 font-heading text-base font-bold text-[#101828]">
    <span className="flex size-6 items-center justify-center rounded-full bg-[#0e2a1a] font-sans text-xs font-semibold text-[#99ff00]">
      {no}
    </span>
    {children}
  </h3>
);

/**
 * FR-36 · Figma "05 Peninjauan Barang": cek fisik (sesuai? grade A/B/C) → tentukan pinjaman
 * (saran sistem BR-31 dari back-end bila ada) → Simpan membuat transaksi GD, atau Tolak.
 * Setelah tersimpan menampilkan ringkasan siap cetak.
 * Gadai langsung (FR-06) memakai panel yang sama dengan `simpan` sendiri, tanpa Tolak & tanpa saran.
 * @param {{ pengajuan: { kode?: string, pinjaman_diminta: number, pinjaman_min: number,
 *   pinjaman_maks: number, saran?: Record<'A'|'B'|'C', { faktor: number, pinjaman: number }>,
 *   estimasi_taksiran?: number, persen?: number, jenis?: string },
 *   onSelesai: Function, simpan?: (body: object) => Promise<{ transaksi: object|null }>, bisaTolak?: boolean }} p
 */
export function PanelPeninjauan({ pengajuan, onSelesai, simpan, bisaTolak = true }) {
  const [pinjaman, setPinjaman] = useState(String(pengajuan.pinjaman_diminta));
  const [lokasi, setLokasi] = useState('');
  const [grade, setGrade] = useState('A');
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);

  const saran = pengajuan.saran?.[grade];
  const nominal = Number(pinjaman.replace(/\D/g, ''));
  const diAtasMaks = nominal > pengajuan.pinjaman_maks;
  // Pengajuan online: tidak boleh melebihi yang diminta anggota (back-end menolak dengan 400).
  const lewatDiminta = !simpan && nominal > pengajuan.pinjaman_diminta;
  const bisaSimpan = nominal > 0 && lokasi.trim() && !lewatDiminta && (!diAtasMaks || konfirmasi);

  async function kirim(body) {
    setProses(true);
    setGalat('');
    try {
      const data = simpan
        ? await simpan(body)
        : (await api.post(`/pengajuan/${pengajuan.kode}/peninjauan`, body)).data;
      if (data.transaksi) setHasil(data.transaksi);
      onSelesai(data);
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  if (hasil) {
    const baris = [
      ['Kode transaksi', hasil.kode],
      ...(hasil.anggota
        ? [['Anggota', `${hasil.anggota.nama} · ${hasil.anggota.kode_anggota}`]]
        : []),
      ['Kode verifikasi', hasil.kode_verifikasi],
      ['Barang', hasil.nama_barang],
      ['Grade kondisi', hasil.grade_kondisi],
      ['Lokasi barang', hasil.lokasi_barang],
      ['Pinjaman disetujui', formatRupiah(hasil.pinjaman_disetujui)],
      [`Bunga ${formatPersen(hasil.bunga_persen)} / bulan`, formatRupiah(hasil.bunga_per_bulan)],
      ['Tanggal gadai', formatTanggal(hasil.tanggal_gadai)],
      ['Jatuh tempo pertama', formatTanggal(hasil.jatuh_tempo)],
    ];
    return (
      <div className="space-y-3">
        <Alert variant="success">Transaksi {hasil.kode} dibuat. Status: Gadai Aktif.</Alert>
        <dl className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec] text-sm">
          {baris.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 px-3 py-2">
              <dt className="text-[#667085]">{k}</dt>
              <dd className="text-right font-semibold text-[#101828]">{v}</dd>
            </div>
          ))}
        </dl>
        <button onClick={() => window.print()} className={cn(pill, warna.gelap, 'w-full')}>
          <Printer className="size-4" aria-hidden /> Cetak ringkasan
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <Langkah no={2}>Cek fisik barang</Langkah>
      {bisaTolak && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-[#101828]">Barang sesuai foto & dokumen?</p>
          {[
            [false, 'Sesuai'],
            [true, 'Tidak sesuai'],
          ].map(([nilai, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={tolak === nilai}
              onClick={() => {
                setTolak(nilai);
                setGalat('');
              }}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
                tolak === nilai
                  ? nilai
                    ? 'bg-[#fdecec] text-[#dc2626]'
                    : 'bg-[#e7f6ec] text-[#059638]'
                  : 'bg-[#f5f7f6] text-[#667085]',
              )}
            >
              {tolak === nilai && !nilai && <Check className="size-3.5" aria-hidden />}
              {label}
            </button>
          ))}
        </div>
      )}

      {tolak ? (
        <div className="space-y-1.5">
          <label htmlFor="alasan-tinjau" className="block text-xs font-semibold text-[#101828]">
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
          {alasan.trim().length < 5 && (
            <p className="text-xs text-[#667085]">Tulis alasan minimal 5 karakter.</p>
          )}
        </div>
      ) : (
        <>
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-[#101828]">Kondisi barang</legend>
            <div className="grid grid-cols-3 gap-2.5">
              {GRADE.map(([g, ket]) => {
                const pilih = grade === g;
                const faktor = pengajuan.saran?.[g]?.faktor;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={pilih}
                    onClick={() => setGrade(g)}
                    className={cn(
                      'flex min-h-11 flex-col gap-1 rounded-2xl px-3 py-2.5 text-left',
                      pilih
                        ? 'border-[1.5px] border-[#059638] bg-[#e7f6ec]'
                        : 'border border-[#e4e7ec] bg-[#f5f7f6]',
                    )}
                  >
                    <span className="flex w-full items-center gap-1.5">
                      <span
                        className={cn(
                          'flex size-5.5 items-center justify-center rounded-full text-xs font-semibold',
                          pilih ? 'bg-[#059638] text-white' : 'bg-white text-[#101828]',
                        )}
                      >
                        {g}
                      </span>
                      {faktor != null && (
                        <span
                          className={cn(
                            'ml-auto text-xs font-semibold',
                            pilih ? 'text-[#0b5d2a]' : 'text-[#667085]',
                          )}
                        >
                          {persenFaktor(faktor)}
                        </span>
                      )}
                    </span>
                    <span className="text-xs font-medium text-[#101828]">{ket}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <Langkah no={3}>Tentukan pinjaman</Langkah>
          {saran && (
            <div className="flex flex-wrap items-center gap-3.5 rounded-2xl bg-[#0e2a1a] px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white/75">Saran sistem · grade {grade}</p>
                <p className="font-heading text-2xl font-bold tracking-[-0.4px] text-[#99ff00]">
                  {formatRupiah(saran.pinjaman)}
                </p>
                {pengajuan.estimasi_taksiran != null && (
                  <p className="text-xs font-medium text-white/70">
                    Acuan {formatRupiah(pengajuan.estimasi_taksiran)} × {persenFaktor(saran.faktor)}{' '}
                    kondisi × {pengajuan.persen}% {pengajuan.jenis?.toLowerCase()}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-white/70">Batas maks.</p>
                <p className="text-sm font-semibold text-white">
                  {formatRupiah(pengajuan.pinjaman_maks)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinjaman(String(Math.min(saran.pinjaman, pengajuan.pinjaman_diminta)));
                  setKonfirmasi(false);
                }}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-white/12 px-4 text-xs font-semibold text-white hover:bg-white/20 sm:w-auto"
              >
                Pakai saran
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="pinjaman" className="block text-xs font-semibold text-[#101828]">
                Pinjaman disetujui *
              </label>
              <input
                id="pinjaman"
                inputMode="numeric"
                value={nominal ? `Rp ${nominal.toLocaleString('id-ID')}` : ''}
                onChange={(e) => {
                  setPinjaman(e.target.value);
                  setKonfirmasi(false);
                }}
                className={cn(masukan, 'font-heading font-bold')}
              />
              {lewatDiminta ? (
                <p className="text-xs text-destructive">
                  Tidak boleh melebihi yang diminta anggota (
                  {formatRupiah(pengajuan.pinjaman_diminta)}).
                </p>
              ) : (
                <p className="text-xs text-[#667085]">
                  Rentang acuan {formatRupiah(pengajuan.pinjaman_min)} –{' '}
                  {formatRupiah(pengajuan.pinjaman_maks)}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="lokasi" className="block text-xs font-semibold text-[#101828]">
                Lokasi barang *
              </label>
              <input
                id="lokasi"
                maxLength={30}
                value={lokasi}
                onChange={(e) => setLokasi(e.target.value)}
                placeholder="Contoh: Brankas 1 · laci 3"
                className={masukan}
              />
            </div>
          </div>
          {diAtasMaks && !lewatDiminta && (
            <label className="flex min-h-11 items-start gap-2 rounded-xl bg-[#fff7e6] p-3 text-xs text-[#7a4b00]">
              <input
                type="checkbox"
                checked={konfirmasi}
                onChange={(e) => setKonfirmasi(e.target.checked)}
                className="mt-0.5 size-5 shrink-0"
              />
              Pinjaman melebihi maksimal {formatRupiah(pengajuan.pinjaman_maks)}. Saya yakin dan
              keputusan ini akan dicatat di jejak audit.
            </label>
          )}
        </>
      )}

      <div className="flex-1" />
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        {bisaTolak && !tolak && (
          <p className="text-xs font-medium text-[#667085] sm:flex-1">
            Tidak sesuai, rusak, atau anggota tidak setuju? Pilih Tidak sesuai.
          </p>
        )}
        {tolak ? (
          <button
            onClick={() => kirim({ aksi: 'tolak', alasan: alasan.trim() })}
            disabled={alasan.trim().length < 5 || proses}
            className={cn(pill, warna.danger, 'sm:ml-auto')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Tolak Barang
          </button>
        ) : (
          <button
            onClick={() =>
              kirim({
                aksi: 'simpan',
                pinjaman_disetujui: nominal,
                lokasi_barang: lokasi.trim(),
                grade_kondisi: grade,
                konfirmasi_di_atas_maks: konfirmasi,
              })
            }
            disabled={!bisaSimpan || proses}
            className={cn(pill, warna.lime, !bisaTolak && 'w-full')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan Transaksi
          </button>
        )}
      </div>
    </div>
  );
}
