import { useState } from 'react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { PilihanBulat } from '../PilihanBulat';
import { cn } from '@/lib/utils';

/**
 * Riwayat pembayaran singkat (FR-14): bulan terbayar, total bunga terbayar, daftar kuitansi.
 * Pembayaran batal tetap tampil tetapi tidak dihitung (sama dengan back-end).
 */
export function RiwayatSingkat({ d }) {
  const urut = [...d.pembayaran].sort((a, b) => b.tanggal_bayar.localeCompare(a.tanggal_bayar));
  return (
    <div className="space-y-2 rounded-xl bg-[#f5f7f6] p-3 text-xs">
      <dl className="grid grid-cols-3 gap-2">
        {[
          ['Bulan terbayar', d.ringkasan.bulan_terbayar],
          ['Tertunggak', `${d.ringkasan.bulan_tertunggak} bulan`],
          ['Total bunga terbayar', formatRupiah(d.ringkasan.total_bunga_terbayar)],
        ].map(([l, v]) => (
          <div key={l} className="min-w-0">
            <dt className="text-[#667085]">{l}</dt>
            <dd className="font-semibold wrap-break-word text-[#101828]">{v}</dd>
          </div>
        ))}
      </dl>
      {urut.length === 0 ? (
        <p className="text-[#667085]">Belum ada pembayaran bunga.</p>
      ) : (
        <ul className="divide-y divide-[#e4e7ec]">
          {urut.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 py-1.5">
              <span className="font-semibold text-[#0b5d2a]">{p.kuitansi}</span>
              <span className="text-[#667085]">{formatTanggal(p.tanggal_bayar)}</span>
              <span className="flex-1">
                bulan{' '}
                {p.bulan_dari === p.bulan_sampai
                  ? p.bulan_dari
                  : `${p.bulan_dari}–${p.bulan_sampai}`}
              </span>
              <span
                className={cn('font-medium', p.status === 'batal' && 'text-[#dc2626] line-through')}
              >
                {formatRupiah(p.nominal)}
              </span>
              {p.status === 'batal' && <span className="text-[#dc2626]">Dibatalkan</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Koreksi data transaksi salah input (FR-12) lewat PATCH /transaksi/:kode. Alasan wajib;
 * pinjaman hanya bisa dikoreksi sebelum ada pembayaran valid (back-end menolak 409).
 */
export function ModalKoreksi({ d, onTutup, onTersimpan }) {
  const [isi, setIsi] = useState({
    pinjaman: String(d.pinjaman),
    deskripsi: d.deskripsi ?? '',
    lokasi: d.lokasi_barang ?? '',
    grade: d.grade_kondisi ?? 'A',
    alasan: '',
  });
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const ubah = (k) => (e) => setIsi((s) => ({ ...s, [k]: e.target.value }));

  const pinjaman = Number(isi.pinjaman.replace(/\D/g, ''));
  const body = {};
  if (pinjaman && pinjaman !== d.pinjaman) body.pinjaman_disetujui = pinjaman;
  if (isi.deskripsi.trim() !== (d.deskripsi ?? '')) body.deskripsi = isi.deskripsi.trim();
  if (isi.lokasi.trim() !== (d.lokasi_barang ?? '')) body.lokasi_barang = isi.lokasi.trim();
  if (isi.grade !== d.grade_kondisi) body.grade_kondisi = isi.grade;
  const adaUbahan = Object.keys(body).length > 0;
  const bisa = adaUbahan && isi.alasan.trim().length >= 5;

  async function simpan() {
    setProses(true);
    setGalat('');
    try {
      await api.patch(`/transaksi/${d.kode}`, {
        ...body,
        alasan: isi.alasan.trim(),
        ...(konfirmasi && { konfirmasi_di_atas_maks: true }),
      });
      onTersimpan();
    } catch (e) {
      const detail = e.response?.data?.error?.details?.[0];
      if (detail?.field === 'konfirmasi_di_atas_maks') setKonfirmasi(false);
      setGalat(detail?.message ?? e.message);
      setProses(false);
    }
  }

  const kolom = 'w-full rounded-xl border border-[#e4e7ec] px-3 py-2.5 text-base sm:text-sm';
  return (
    <Modal judul={`Koreksi ${d.kode}`} onTutup={onTutup}>
      <div className="mt-3 space-y-3 text-left text-xs font-semibold text-[#101828]">
        <label className="block space-y-1">
          Pinjaman disetujui
          <input
            inputMode="numeric"
            value={pinjaman ? `Rp ${pinjaman.toLocaleString('id-ID')}` : ''}
            onChange={ubah('pinjaman')}
            className={kolom}
          />
          <span className="block font-normal text-[#667085]">
            Hanya bisa diubah sebelum ada pembayaran bunga.
          </span>
        </label>
        <label className="block space-y-1">
          Deskripsi barang
          <textarea
            rows={2}
            maxLength={500}
            value={isi.deskripsi}
            onChange={ubah('deskripsi')}
            className={kolom}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            Lokasi barang
            <input maxLength={30} value={isi.lokasi} onChange={ubah('lokasi')} className={kolom} />
          </label>
          <div className="space-y-1">
            <p>Grade kondisi</p>
            <PilihanBulat
              label="Grade kondisi"
              penuh
              saringan={false}
              value={isi.grade}
              onChange={(v) => setIsi((s) => ({ ...s, grade: v }))}
              pilihan={['A', 'B', 'C'].map((g) => ({ nilai: g, label: g }))}
            />
          </div>
        </div>
        <label className="block space-y-1">
          Alasan koreksi (wajib, minimal 5 karakter)
          <textarea
            rows={2}
            maxLength={200}
            value={isi.alasan}
            onChange={ubah('alasan')}
            className={kolom}
          />
        </label>
        {galat && <Alert variant="error">{galat}</Alert>}
        {galat.includes('Centang konfirmasi') && (
          <label className="flex items-start gap-2 font-normal">
            <input
              type="checkbox"
              checked={konfirmasi}
              onChange={(e) => setKonfirmasi(e.target.checked)}
              className="mt-0.5 size-5"
            />
            Saya yakin pinjaman di atas maksimal; dicatat di jejak audit.
          </label>
        )}
        <p className="font-normal text-[#667085]">Nilai lama dan baru dicatat di jejak audit.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onTutup} disabled={proses}>
            Batal
          </Button>
          <Button onClick={simpan} disabled={!bisa} loading={proses}>
            Simpan koreksi
          </Button>
        </div>
      </div>
    </Modal>
  );
}
