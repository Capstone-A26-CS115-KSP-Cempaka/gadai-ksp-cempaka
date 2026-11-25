/**
 * Cetak satu elemen (dokumen kuitansi) di jendela baru supaya sidebar & tombol tidak ikut tercetak.
 * Gaya halaman disalin dari <head>; isi disalin dari DOM yang sudah dirender React (sudah aman).
 * @param {HTMLElement} el
 * @param {string} judul
 * @returns {boolean} false bila pop-up diblokir
 */
export function cetakElemen(el, judul) {
  const w = window.open('', '_blank', 'width=520,height=720');
  if (!w) return false;
  const d = w.document;
  d.title = judul;
  for (const gaya of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    d.head.append(gaya.cloneNode(true));
  }
  d.body.style.cssText =
    'margin:0;padding:24px;display:flex;justify-content:center;background:#fff';
  d.body.append(d.importNode(el, true));
  // shortcut: jeda tetap agar stylesheet & logo termuat; ganti dengan menunggu event load bila hasil cetak masih polos.
  setTimeout(() => {
    w.focus();
    w.print();
  }, 500);
  return true;
}
