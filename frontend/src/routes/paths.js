// Alamat beranda tiap peran setelah login.
export const BERANDA = {
  pengurus: '/pengurus',
  anggota: '/anggota',
  pemilik: '/pemilik',
};

export function berandaPeran(peran) {
  return BERANDA[peran] ?? '/masuk';
}
