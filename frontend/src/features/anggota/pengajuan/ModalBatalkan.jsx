import { useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { batalkanPengajuan } from '@/api/pengajuan';

/**
 * Figma "A Modal — Batalkan Pengajuan" (FR-35). Penanggung jawab: Hafizh.
 * @param {{ pengajuan: { kode: string, nama_barang: string }, onTutup: () => void,
 *   onBerhasil: () => void }} props
 */
export function ModalBatalkan({ pengajuan, onTutup, onBerhasil }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState(null);

  const batalkan = async () => {
    setProses(true);
    setGalat(null);
    try {
      await batalkanPengajuan(pengajuan.kode);
      onBerhasil();
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };

  return (
    <Modal
      judul="Batalkan pengajuan?"
      ikon={CircleAlert}
      kelasIkon="bg-destructive/10 text-destructive"
      onTutup={proses ? undefined : onTutup}
    >
      <p className="mt-2 text-sm text-muted-foreground">
        {pengajuan.kode} · {pengajuan.nama_barang}. Pengajuan yang dibatalkan tidak bisa diproses
        lagi, tapi Anda boleh mengajukan ulang.
      </p>
      {galat && (
        <Alert variant="error" className="mt-4 text-left">
          {galat}
        </Alert>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="outline" className="rounded-full" onClick={onTutup} disabled={proses}>
          Tidak
        </Button>
        <Button variant="destructive" className="rounded-full" onClick={batalkan} loading={proses}>
          Ya, batalkan
        </Button>
      </div>
    </Modal>
  );
}
