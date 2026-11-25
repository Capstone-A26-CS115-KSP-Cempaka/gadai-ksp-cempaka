import { useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatPersen, formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';

const masukan =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm';

/**
 * FR-36: cek fisik di kantor (pengajuan Diterima) → Simpan membuat transaksi GD, atau Tolak.
 * Setelah tersimpan menampilkan ringkasan siap cetak.
 * Gadai langsung (FR-06) memakai panel yang sama dengan `simpan` sendiri dan tanpa Tolak.
 * @param {{ pengajuan: { kode?: string, pinjaman_diminta: number, pinjaman_min: number, pinjaman_maks: number },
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
    <div className="space-y-3 border-t border-[#e4e7ec] pt-4">
      <h3 className="font-heading font-bold text-[#101828]">Peninjauan barang di kantor</h3>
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
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            <label htmlFor="pinjaman" className="block text-xs font-semibold text-[#101828]">
              Pinjaman disetujui (Rp)
            </label>
            <input
              id="pinjaman"
              inputMode="numeric"
              value={nominal ? nominal.toLocaleString('id-ID') : ''}
              onChange={(e) => {
                setPinjaman(e.target.value);
                setKonfirmasi(false);
              }}
              className={masukan}
            />
            <p className="text-xs text-[#667085]">
              Rentang acuan {formatRupiah(pengajuan.pinjaman_min)} –{' '}
              {formatRupiah(pengajuan.pinjaman_maks)}
            </p>
            {lewatDiminta && (
              <p className="text-xs text-destructive">
                Tidak boleh melebihi yang diminta anggota (
                {formatRupiah(pengajuan.pinjaman_diminta)}).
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
              Pinjaman melebihi maksimal {formatRupiah(pengajuan.pinjaman_maks)}. Saya yakin dan
              keputusan ini akan dicatat di jejak audit.
            </label>
          )}
          <div className="space-y-1.5">
            <label htmlFor="lokasi" className="block text-xs font-semibold text-[#101828]">
              Lokasi barang (wajib)
            </label>
            <input
              id="lokasi"
              maxLength={30}
              value={lokasi}
              onChange={(e) => setLokasi(e.target.value)}
              placeholder="Contoh: Rak A-03"
              className={masukan}
            />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-[#101828]">Grade kondisi</legend>
            <div className="flex gap-1.5">
              {['A', 'B', 'C'].map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={grade === g}
                  onClick={() => setGrade(g)}
                  className={cn(
                    'size-11 rounded-full text-sm font-semibold',
                    grade === g ? warna.gelap : 'bg-[#f5f7f6] text-[#667085]',
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {galat && <Alert variant="error">{galat}</Alert>}

      <div className={cn('grid gap-2.5', bisaTolak && 'grid-cols-2')}>
        {bisaTolak && (
          <button
            onClick={() => setTolak(!tolak)}
            disabled={proses}
            className={cn(pill, warna.soft)}
          >
            {tolak ? 'Batal' : 'Tolak'}
          </button>
        )}
        {tolak ? (
          <button
            onClick={() => kirim({ aksi: 'tolak', alasan: alasan.trim() })}
            disabled={alasan.trim().length < 5 || proses}
            className={cn(pill, warna.danger, 'px-3')}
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
            className={cn(pill, warna.lime, 'px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan & Buat Gadai
          </button>
        )}
      </div>
    </div>
  );
}
