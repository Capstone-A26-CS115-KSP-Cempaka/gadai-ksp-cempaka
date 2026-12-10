import { useEffect, useState } from 'react';
import { api } from '@/api/axios';

// Satu permintaan GET /parameter per muat halaman, dibagi semua komponen.
let janji = null;

/**
 * Parameter gadai terkini { kunci: nilai } (FR-05) untuk teks yang mengikuti parameter,
 * mis. ambang jatuh tempo. Kosong ({}) selama memuat atau bila gagal.
 */
export function useParameter() {
  const [nilai, setNilai] = useState({});
  useEffect(() => {
    let usang = false;
    janji ??= api.get('/parameter').then(
      (r) => Object.fromEntries((r.data.data?.parameter ?? []).map((p) => [p.kunci, p.nilai])),
      () => {
        janji = null; // coba lagi di halaman berikutnya
        return {};
      },
    );
    janji.then((p) => !usang && setNilai(p));
    return () => {
      usang = true;
    };
  }, []);
  return nilai;
}

/** Ambang "mendekati jatuh tempo" dalam hari; 7 sampai parameter termuat. */
export const useAmbangHari = () => useParameter().ambang_jatuh_tempo_hari ?? 7;
