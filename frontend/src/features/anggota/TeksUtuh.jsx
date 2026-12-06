import { potongUtuh } from './potongUtuh';

/**
 * Teks dengan kode dokumen, tanggal, "ke-N", dan nominal yang tidak boleh terpecah ke dua baris
 * di layar sempit (Chrome memecah di tanda hubung). Bagian lain tetap bisa turun baris.
 * Modul: anggota, Penanggung jawab: Hafizh
 */

/** @param {{ children: string }} props */
export function TeksUtuh({ children }) {
  return potongUtuh(children).map((s, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {s}
      </span>
    ) : (
      s
    ),
  );
}
