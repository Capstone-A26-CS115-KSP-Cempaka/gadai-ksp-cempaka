// Penyimpanan sesi login di browser.
const KEY = 'gadai.sesi';

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}

export function getToken() {
  return getSession()?.token ?? null;
}

export function saveSession(sesi) {
  localStorage.setItem(KEY, JSON.stringify(sesi)); // { token, peran, status_akun }
}

export function clearSession() {
  localStorage.removeItem(KEY);
}
