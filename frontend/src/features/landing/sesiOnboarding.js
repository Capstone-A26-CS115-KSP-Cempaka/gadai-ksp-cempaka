const KUNCI = 'onboarding-landing';

/** Onboarding tampil sekali per sesi, tidak untuk pengguna yang mengurangi gerak atau membuka tautan #bagian. */
export function perluOnboarding() {
  try {
    return (
      !sessionStorage.getItem(KUNCI) &&
      !window.location.hash &&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

export function tandaiOnboarding() {
  try {
    sessionStorage.setItem(KUNCI, '1');
  } catch {
    /* penyimpanan diblokir: onboarding muncul lagi di kunjungan berikut, tidak apa-apa */
  }
}
