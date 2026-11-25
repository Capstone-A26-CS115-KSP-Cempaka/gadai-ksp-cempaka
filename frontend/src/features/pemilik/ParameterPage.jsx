import { DaftarParameter } from '@/features/pengurus/parameter/DaftarParameter';

/** Parameter gadai untuk Pemilik, hanya lihat (FR-05). Modul: pemilik · Penanggung jawab: Hafizh */
export function ParameterPage() {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Parameter Gadai</h1>
        <p className="mt-1 text-muted-foreground">Hanya Pengurus yang dapat mengubah.</p>
      </div>
      <DaftarParameter />
    </section>
  );
}
