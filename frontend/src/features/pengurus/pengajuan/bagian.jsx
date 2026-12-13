import { BerkasBarang } from '@/features/anggota/pengajuan/BerkasBarang';
import { inisial, teksBarang } from './teks';

/**
 * Avatar inisial + dua baris teks (Figma S-08 kepala anggota, S-11 strip barang).
 * @param {{ p: object, judul: string, sub: string, kanan?: any }} props
 */
export function KepalaAnggota({ p, judul, sub, kanan }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
        {inisial(p.anggota?.nama_sesuai_ktp)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-[#101828]">{judul}</span>
        <span className="block truncate text-xs text-[#667085]">{sub}</span>
      </span>
      {kanan}
    </div>
  );
}

/** Strip barang di atas kartu peninjauan (Figma S-11..S-14). */
export function StripBarang({ p, kanan }) {
  return (
    <section className="mx-auto w-full max-w-155 rounded-3xl bg-white px-5 py-3.5">
      <KepalaAnggota
        p={p}
        judul={`${p.jenis}, ${teksBarang(p)}`}
        sub={`${p.anggota?.nama_sesuai_ktp}, ${p.anggota?.kode_anggota}, diminta Rp ${Number(p.pinjaman_diminta).toLocaleString('id-ID')}`}
        kanan={kanan}
      />
    </section>
  );
}

/** Foto 1–3 (+ dokumen) sebagai satu baris kotak; komponen modul anggota diatur ukurannya di sini. */
export function BerkasBaris({ p, tanpaDokumen }) {
  if (!p.berkas) return null;
  return (
    // Ukuran paksa hanya untuk kotak foto, bukan <dialog> foto besar yang ikut jadi anak baris.
    <div className="[&>div:first-child]:mt-0 [&>div:first-child]:grid [&>div:first-child]:auto-cols-fr [&>div:first-child]:grid-flow-col [&>div:first-child>*:not(dialog)]:h-20! [&>div:first-child>*:not(dialog)]:w-full!">
      <BerkasBarang
        kode={p.kode}
        foto={p.berkas.foto}
        dokumen={tanpaDokumen ? [] : p.berkas.dokumen}
      />
    </div>
  );
}
