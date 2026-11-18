import logo from '@/assets/logo-ksp-cempaka.png';

/**
 * Logo + nama koperasi di panel hijau (Figma A01, A02).
 * @param {{ subjudul: string }} props mis. "Charta Sejahtera" atau "Portal Anggota"
 */
export function Merek({ subjudul }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white p-2">
        <img src={logo} alt="Logo KSP Cempaka" className="size-full object-contain" />
      </span>
      <span>
        <span className="block font-heading text-lg font-bold text-white">KSP Cempaka</span>
        <span className="block text-sm text-primary">{subjudul}</span>
      </span>
    </div>
  );
}
