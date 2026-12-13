import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Copy, Phone } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Lencana, LencanaRisiko } from './Lencana';
import { formatNomorHp, keteranganPenanda, nomorPolos } from './kontak';
import { ringkasPrediksi, tanggalPendek } from './prediksi';

const ambilKontak = (kode) => api.get(`/pemantauan/${kode}/kontak`).then((r) => r.data.data);

function Baris({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-[#667085]">{label}</dt>
      <dd className="min-w-0 text-right font-semibold break-words text-[#101828]">{children}</dd>
    </div>
  );
}

/**
 * Pop up "Hubungi anggota" dari baris Pemantauan (FR-18): nomor HP (bisa disalin), alamat, dan
 * ringkasan gadai yang sedang dilihat. Nomor HP & alamat diambil saat pop up dibuka
 * (GET /pemantauan/:kode/kontak, pengurus saja); sisanya dari baris daftar.
 * @param {{ t: object, onTutup: () => void }} props t = satu item GET /pemantauan
 */
export function ModalKontak({ t, onTutup }) {
  const [hasil, setHasil] = useState(null); // { data } | { galat }
  const [salin, setSalin] = useState(''); // '' | 'ok' | 'gagal'

  useEffect(() => {
    let usang = false;
    ambilKontak(t.kode).then(
      (data) => !usang && setHasil({ data }),
      (e) => !usang && setHasil({ galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [t.kode]);

  // Esc menutup pop up, sama seperti tombol tutup.
  useEffect(() => {
    const tekan = (e) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [onTutup]);

  // Tanda "tersalin" hilang sendiri setelah 2 detik.
  useEffect(() => {
    if (!salin) return undefined;
    const jeda = setTimeout(() => setSalin(''), 2000);
    return () => clearTimeout(jeda);
  }, [salin]);

  const kontak = hasil?.data?.anggota;
  const prediksi = ringkasPrediksi(t.prediksi);
  const ket = keteranganPenanda(t, tanggalPendek(t.jatuh_tempo));

  async function salinNomor() {
    try {
      await navigator.clipboard.writeText(nomorPolos(kontak.nomor_telepon));
      setSalin('ok');
    } catch {
      setSalin('gagal'); // mis. bukan https atau izin ditolak; nomor tetap bisa dipilih manual
    }
  }

  return (
    <Modal
      judul={`Hubungi ${t.anggota.nama}`}
      ikon={Phone}
      kelasIkon="text-[#99ff00]"
      kelas="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onTutup={onTutup}
    >
      <p className="mt-0.5 text-xs text-[#667085]">
        {t.anggota.kode_anggota ?? '-'}, {t.kode}
      </p>

      {hasil?.galat && (
        <div className="mt-5 text-left">
          <Alert variant="error">{hasil.galat}</Alert>
        </div>
      )}

      {!hasil && (
        <div className="mt-5 h-[76px] animate-pulse rounded-2xl bg-[#f2f4f7]" aria-hidden />
      )}

      {kontak && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#0e2a1a] py-3 pr-3 pl-4 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[#F2FFE0]">Nomor HP</p>
            <p className="font-heading text-[22px] leading-7 font-bold tracking-[0.2px] text-[#99ff00] tabular-nums select-all">
              {formatNomorHp(kontak.nomor_telepon)}
            </p>
          </div>
          <button
            type="button"
            onClick={salinNomor}
            aria-label="Salin nomor HP"
            title="Salin nomor HP"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/12 text-[#99ff00] hover:bg-white/20"
          >
            {salin === 'ok' ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
          </button>
        </div>
      )}
      <p
        role="status"
        className={cn(
          'text-xs',
          salin ? 'mt-2' : 'sr-only',
          salin === 'gagal' ? 'text-[#dc2626]' : 'text-[#059638]',
        )}
      >
        {salin === 'ok' && 'Nomor HP tersalin.'}
        {salin === 'gagal' && 'Tidak bisa menyalin otomatis. Pilih nomor lalu salin manual.'}
      </p>

      <dl className="mt-5 space-y-2.5 text-left text-sm">
        {kontak && <Baris label="Alamat">{kontak.alamat}</Baris>}
        <Baris label="Barang">{t.nama_barang}</Baris>
        <Baris label="Status pembayaran">
          <Lencana penanda={t.penanda} />
        </Baris>
        <Baris label={t.bulan_tertunggak > 0 ? 'Belum dibayar' : 'Jatuh tempo'}>
          <span className={ket.telat ? 'text-[#dc2626]' : undefined}>
            {t.bulan_tertunggak > 0 ? ket.teks : formatTanggal(t.jatuh_tempo)}
          </span>
        </Baris>
        {t.bulan_tertunggak > 0 && (
          <Baris label="Jatuh tempo">{formatTanggal(t.jatuh_tempo)}</Baris>
        )}
        <Baris label="Prediksi">
          {prediksi ? (
            <span className="flex flex-col items-end gap-1">
              <LencanaRisiko label={t.prediksi.label_risiko} />
              <span className="text-xs font-normal text-[#667085]">
                <span className="font-semibold text-[#101828]">
                  {prediksi.kesimpulan}
                  {prediksi.alasan && '.'}
                </span>
                {prediksi.alasan && ` ${prediksi.alasan}`}
              </span>
            </span>
          ) : (
            <span className="font-normal text-[#667085]">Belum ada prediksi</span>
          )}
        </Baris>
      </dl>

      {kontak && (
        <Link
          to={`/pengurus/anggota/${kontak.id}`}
          className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#0b5d2a] hover:underline"
        >
          Lihat profil anggota <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </Modal>
  );
}
