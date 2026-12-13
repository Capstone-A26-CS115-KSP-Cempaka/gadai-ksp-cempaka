/**
 * Tombol Sebelumnya / Berikutnya, gaya sama dengan Jejak Audit pengurus.
 * Tidak tampil bila hanya ada 1 halaman.
 * @param {{ halaman: number, jumlah: number, onGanti: (h: number) => void }} props
 */
export function Paginasi({ halaman, jumlah, onGanti }) {
  if (jumlah <= 1) return null;
  const kelas =
    'min-h-11 rounded-full border border-border bg-background px-4 font-semibold disabled:opacity-50';
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm">
      <button
        type="button"
        disabled={halaman <= 1}
        onClick={() => onGanti(halaman - 1)}
        className={kelas}
      >
        Sebelumnya
      </button>
      <span className="text-muted-foreground">
        Halaman {halaman} dari {jumlah}
      </span>
      <button
        type="button"
        disabled={halaman >= jumlah}
        onClick={() => onGanti(halaman + 1)}
        className={kelas}
      >
        Berikutnya
      </button>
    </nav>
  );
}
