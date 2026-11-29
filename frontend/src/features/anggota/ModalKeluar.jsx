import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/features/auth/AuthContext';

/**
 * Konfirmasi sebelum keluar dari portal anggota: tombol Keluar hanya membuka modal ini,
 * sesi baru dihapus setelah "Ya, keluar" (klik kedua).
 * Modul: anggota · Penanggung jawab: Hafizh
 * @param {{ onTutup: () => void }} props
 */
export function ModalKeluar({ onTutup }) {
  const { logout } = useAuth();
  return (
    <Modal
      judul="Keluar dari portal?"
      ikon={LogOut}
      kelasIkon="bg-destructive/10 text-destructive"
      onTutup={onTutup}
    >
      <p className="mt-2 text-sm text-muted-foreground">
        Anda perlu masuk lagi dengan nama pengguna dan kata sandi untuk membuka portal.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="outline" className="rounded-full" onClick={onTutup}>
          Batal
        </Button>
        <Button variant="destructive" className="rounded-full" onClick={logout}>
          Ya, keluar
        </Button>
      </div>
    </Modal>
  );
}
