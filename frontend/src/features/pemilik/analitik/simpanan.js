/**
 * Simpanan hasil analitik selama halaman terbuka: satu entri per kunci (versi terbaru saja).
 * - versi   : naik tiap pembaruan latar; respons versi lama yang datang terlambat tidak menimpa.
 * - generasi: naik saat halaman ditutup (kosongkan); respons dari halaman lama tidak disimpan.
 * Modul: pemilik/analitik · Penanggung jawab: Patrich
 */
export function buatSimpanan() {
  const isi = new Map(); // kunci -> { versi, data }
  let generasi = 0;
  return {
    generasi: () => generasi,
    /** Entri dengan versi persis sama, atau undefined. */
    ambil(kunci, versi) {
      const x = isi.get(kunci);
      return x && x.versi === versi ? x : undefined;
    },
    /** Entri terakhir apa pun versinya, atau undefined. */
    terakhir: (kunci) => isi.get(kunci),
    /** @returns {boolean} true bila tersimpan */
    simpan(kunci, versi, data, gen) {
      if (gen !== generasi) return false;
      const x = isi.get(kunci);
      if (x && x.versi > versi) return false;
      isi.set(kunci, { versi, data });
      return true;
    },
    hapus: (kunci) => isi.delete(kunci),
    kosongkan() {
      isi.clear();
      generasi += 1;
    },
  };
}
