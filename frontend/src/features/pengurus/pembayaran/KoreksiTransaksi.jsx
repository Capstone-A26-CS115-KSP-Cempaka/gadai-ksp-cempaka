import { useState } from 'react';
import { Loader2, PencilLine } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { formatRupiah, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';

const masukan =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] disabled:bg-[#f5f7f6] sm:text-sm';

function Isian({ label, htmlFor, children }) {
  return (
    <div className="space-y-1.5 text-left">
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[#101828]">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * FR-12: koreksi data transaksi yang salah input. Pinjaman & tanggal gadai hanya selama belum ada
 * pembayaran valid (back-end menolak 409); data barang boleh kapan saja. Alasan wajib.
 */
export function KoreksiTransaksi({ t, onDikoreksi }) {
  const awal = {
    pinjaman: String(t.pinjaman),
    tanggal: t.tanggal_gadai,
    deskripsi: t.deskripsi,
    lokasi: t.lokasi_barang,
    grade: t.grade_kondisi ?? 'A',
  };
  const [buka, setBuka] = useState(false);
  const [isi, setIsi] = useState(awal);
  const [alasan, setAlasan] = useState('');
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [butuhKonfirmasi, setButuhKonfirmasi] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');

  const sudahBayar = t.ringkasan.bulan_terbayar > 0;
  const nominal = Number(isi.pinjaman.replace(/\D/g, ''));
  const ubah = (k) => (e) => setIsi((s) => ({ ...s, [k]: e.target.value }));

  // Hanya kolom yang berubah yang dikirim.
  const body = {};
  if (nominal !== t.pinjaman) body.pinjaman_disetujui = nominal;
  if (isi.tanggal !== t.tanggal_gadai) body.tanggal_gadai = isi.tanggal;
  if (isi.deskripsi.trim() !== t.deskripsi) body.deskripsi = isi.deskripsi.trim();
  if (isi.lokasi.trim() !== t.lokasi_barang) body.lokasi_barang = isi.lokasi.trim();
  if (isi.grade !== (t.grade_kondisi ?? 'A')) body.grade_kondisi = isi.grade;
  const adaPerubahan = Object.keys(body).length > 0;

  async function simpan() {
    setProses(true);
    setGalat('');
    try {
      const { data } = await api.patch(`/transaksi/${t.kode}`, {
        ...body,
        ...(konfirmasi && { konfirmasi_di_atas_maks: true }),
        alasan: alasan.trim(),
      });
      setPesan(`Data ${t.kode} dikoreksi (${data.data.dikoreksi.length} kolom).`);
      setBuka(false);
      onDikoreksi();
    } catch (e) {
      if (e.details?.[0]?.field === 'konfirmasi_di_atas_maks') setButuhKonfirmasi(true);
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  return (
    <div className="space-y-2">
      {pesan && <Alert variant="success">{pesan}</Alert>}
      <button
        type="button"
        onClick={() => {
          setIsi(awal);
          setAlasan('');
          setKonfirmasi(false);
          setButuhKonfirmasi(false);
          setGalat('');
          setPesan('');
          setBuka(true);
        }}
        className={cn(pill, warna.soft, 'px-4')}
      >
        <PencilLine className="size-4" aria-hidden /> Koreksi data
      </button>

      {buka && (
        <Modal judul="Koreksi data transaksi" onTutup={proses ? undefined : () => setBuka(false)}>
          <div className="mt-4 max-h-[60dvh] space-y-3 overflow-y-auto">
            {sudahBayar && (
              <Alert variant="info" className="text-left">
                Sudah ada pembayaran, jadi pinjaman dan tanggal gadai tidak bisa dikoreksi. Batalkan
                pembayarannya dulu di tab Riwayat.
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Isian label="Pinjaman disetujui (Rp)" htmlFor="k-pinjaman">
                <input
                  id="k-pinjaman"
                  inputMode="numeric"
                  value={nominal ? nominal.toLocaleString('id-ID') : ''}
                  onChange={ubah('pinjaman')}
                  disabled={sudahBayar}
                  className={masukan}
                />
              </Isian>
              <Isian label="Tanggal gadai" htmlFor="k-tanggal">
                <input
                  id="k-tanggal"
                  type="date"
                  max={hariIniWib()}
                  value={isi.tanggal}
                  onChange={ubah('tanggal')}
                  disabled={sudahBayar}
                  className={masukan}
                />
              </Isian>
            </div>
            <Isian label="Lokasi barang" htmlFor="k-lokasi">
              <input
                id="k-lokasi"
                maxLength={30}
                value={isi.lokasi}
                onChange={ubah('lokasi')}
                className={masukan}
              />
            </Isian>
            <Isian label="Deskripsi barang" htmlFor="k-deskripsi">
              <textarea
                id="k-deskripsi"
                rows={2}
                maxLength={500}
                value={isi.deskripsi}
                onChange={ubah('deskripsi')}
                className={masukan}
              />
            </Isian>
            <fieldset className="text-left">
              <legend className="mb-1.5 text-xs font-semibold text-[#101828]">Grade kondisi</legend>
              <div className="flex gap-1.5">
                {['A', 'B', 'C'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={isi.grade === g}
                    onClick={() => setIsi((s) => ({ ...s, grade: g }))}
                    className={cn(
                      'size-11 rounded-full text-sm font-semibold',
                      isi.grade === g ? warna.gelap : 'bg-[#f5f7f6] text-[#667085]',
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </fieldset>
            {butuhKonfirmasi && (
              <label className="flex min-h-11 items-start gap-2 rounded-xl bg-[#fff7e6] p-3 text-left text-xs text-[#7a4b00]">
                <input
                  type="checkbox"
                  checked={konfirmasi}
                  onChange={(e) => setKonfirmasi(e.target.checked)}
                  className="mt-0.5 size-5 shrink-0"
                />
                Pinjaman {formatRupiah(nominal)} di atas maksimal acuan. Saya yakin dan keputusan
                ini dicatat di jejak audit.
              </label>
            )}
            <Isian label="Alasan koreksi (wajib)" htmlFor="k-alasan">
              <textarea
                id="k-alasan"
                rows={2}
                maxLength={200}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Contoh: salah ketik nominal saat input"
                className={masukan}
              />
            </Isian>
            {galat && (
              <Alert variant="error" className="text-left">
                {galat}
              </Alert>
            )}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBuka(false)}
              disabled={proses}
              className={cn(pill, warna.soft, 'px-3')}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={simpan}
              disabled={proses || !adaPerubahan || alasan.trim().length < 5 || !(nominal > 0)}
              className={cn(pill, warna.lime, 'px-3')}
            >
              {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan koreksi
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
