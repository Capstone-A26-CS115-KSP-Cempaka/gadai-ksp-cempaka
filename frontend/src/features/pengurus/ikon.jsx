import akun from '@/assets/ikon-pengurus/akun.svg';
import analitik from '@/assets/ikon-pengurus/analitik.svg';
import anggota from '@/assets/ikon-pengurus/anggota.svg';
import asisten from '@/assets/ikon-pengurus/asisten.svg';
import beranda from '@/assets/ikon-pengurus/beranda.svg';
import jam from '@/assets/ikon-pengurus/jam.svg';
import keluar from '@/assets/ikon-pengurus/keluar.svg';
import menu from '@/assets/ikon-pengurus/menu.svg';
import masterData from '@/assets/ikon-pengurus/master-data.svg';
import pemantauan from '@/assets/ikon-pengurus/pemantauan.svg';
import pembayaran from '@/assets/ikon-pengurus/pembayaran.svg';
import pendaftaran from '@/assets/ikon-pengurus/pendaftaran.svg';
import pengajuan from '@/assets/ikon-pengurus/pengajuan.svg';
import peringatan from '@/assets/ikon-pengurus/peringatan.svg';
import permata from '@/assets/ikon-pengurus/permata.svg';
import transaksi from '@/assets/ikon-pengurus/transaksi.svg';
import centang from '@/assets/ikon-pengurus/centang.svg';
import lampu from '@/assets/ikon-pengurus/lampu.svg';
import dompet from '@/assets/ikon-pengurus/dompet.svg';
import file from '@/assets/ikon-pengurus/file.svg';
import kotakMasuk from '@/assets/ikon-pengurus/kotak-masuk.svg';
import kuitansi from '@/assets/ikon-pengurus/kuitansi.svg';
import lonceng from '@/assets/ikon-pengurus/lonceng.svg';
import panahKanan from '@/assets/ikon-pengurus/panah-kanan.svg';
import tambah from '@/assets/ikon-pengurus/tambah.svg';
import tambahOrang from '@/assets/ikon-pengurus/tambah-orang.svg';
import { cn } from '@/lib/utils';

// Ikon SVG dari Figma dipakai sebagai mask supaya warnanya ikut `text-*` (abu → lime saat menu aktif),
// sama seperti ikon lucide: <Ikon className="size-5 text-..." />.
const buat = (src) =>
  function IkonFigma({ className }) {
    const mask = `url("${src}") center / contain no-repeat`;
    return (
      <span
        aria-hidden
        className={cn('inline-block bg-current', className)}
        style={{ mask, WebkitMask: mask }}
      />
    );
  };

export const IkonBeranda = buat(beranda);
export const IkonPengajuan = buat(pengajuan);
export const IkonPembayaran = buat(pembayaran);
export const IkonPemantauan = buat(pemantauan);
export const IkonPendaftaran = buat(pendaftaran);
export const IkonAnggota = buat(anggota);
export const IkonAsisten = buat(asisten);
export const IkonMasterData = buat(masterData);
export const IkonAkun = buat(akun);
export const IkonAnalitik = buat(analitik);
export const IkonTransaksi = buat(transaksi);
export const IkonKeluar = buat(keluar);
export const IkonJam = buat(jam);
export const IkonPeringatan = buat(peringatan);
export const IkonPermata = buat(permata);
export const IkonFile = buat(file);
export const IkonDompet = buat(dompet);
export const IkonKuitansi = buat(kuitansi);
export const IkonCentang = buat(centang);
export const IkonLampu = buat(lampu);
export const IkonTambahOrang = buat(tambahOrang);
export const IkonKotakMasuk = buat(kotakMasuk);
export const IkonPanahKanan = buat(panahKanan);
export const IkonLonceng = buat(lonceng);
export const IkonTambah = buat(tambah);
export const IkonMenu = buat(menu);
