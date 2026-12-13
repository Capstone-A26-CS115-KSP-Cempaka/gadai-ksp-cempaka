/**
 * Efek suara splash landing, disintesis dengan Web Audio API (tanpa berkas audio).
 * Browser memblokir suara sebelum pengunjung berinteraksi: konteks audio bisa mulai "suspended".
 * Splash menampilkan tombol "Nyalakan suara" di keadaan itu; pilihan pengunjung diingat.
 */

const KUNCI = 'suara-splash'; // 'nyala' | 'mati'
const VOLUME = 0.35;

export function bacaPilihan() {
  try {
    return localStorage.getItem(KUNCI);
  } catch {
    return null;
  }
}

function simpanPilihan(nilai) {
  try {
    localStorage.setItem(KUNCI, nilai);
  } catch {
    /* penyimpanan diblokir: pilihan tidak diingat, tidak apa-apa */
  }
}

/** Nada pendek: osilator + selubung naik cepat, turun eksponensial. */
function nada(ctx, tujuan, { frek, mulai = 0, lama = 0.25, tipe = 'sine', kuat = 0.5, ke }) {
  const t = ctx.currentTime + mulai;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = tipe;
  osc.frequency.setValueAtTime(frek, t);
  if (ke) osc.frequency.exponentialRampToValueAtTime(ke, t + lama);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(kuat, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + lama);
  osc.connect(g).connect(tujuan);
  osc.start(t);
  osc.stop(t + lama + 0.05);
}

/** Desir: derau putih lewat band-pass yang frekuensinya digeser (dari → ke). */
function desir(ctx, tujuan, { dari, ke, lama, kuat = 0.4 }) {
  const t = ctx.currentTime;
  const panjang = Math.ceil(ctx.sampleRate * lama);
  const buf = ctx.createBuffer(1, panjang, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < panjang; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(dari, t);
  bp.frequency.exponentialRampToValueAtTime(ke, t + lama);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(kuat, t + lama * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + lama);
  src.connect(bp).connect(g).connect(tujuan);
  src.start(t);
}

// Nada pentatonik C mayor (Hz): ceria, tidak pernah sumbang bila bertumpuk.
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;

/** Efek per momen splash; `ctx` dan `out` dari pemutar. */
const EFEK = {
  /** Angka muat melompat (37, 74, 100): ketukan naik. */
  muat: (ctx, out, langkah) => {
    const f = [E5, G5, C6][langkah] ?? C6;
    nada(ctx, out, { frek: f, lama: 0.12, tipe: 'triangle', kuat: 0.35 });
    if (langkah === 2) nada(ctx, out, { frek: f * 1.5, mulai: 0.07, lama: 0.18, kuat: 0.25 });
  },
  /** Bar lime melebar ke samping. */
  melebar: (ctx, out) => desir(ctx, out, { dari: 500, ke: 3500, lama: 0.65, kuat: 0.3 }),
  /** Bar menutup layar: dentum rendah. */
  tutup: (ctx, out) => {
    nada(ctx, out, { frek: 110, ke: 45, lama: 0.45, kuat: 0.7 });
    desir(ctx, out, { dari: 2500, ke: 300, lama: 0.4, kuat: 0.15 });
  },
  /** Huruf "Cempaka" naik bergantian (jeda 70 ms, sama dengan animasi). */
  huruf: (ctx, out) =>
    [C5, D5, E5, G5, A5, C6, E6].forEach((frek, i) =>
      nada(ctx, out, { frek, mulai: i * 0.07, lama: 0.22, tipe: 'triangle', kuat: 0.22 }),
    ),
  /** Logo muncul: lonceng akor C mayor. */
  logo: (ctx, out) =>
    [C6, E6, G6].forEach((frek, i) => {
      nada(ctx, out, { frek, mulai: i * 0.03, lama: 1.6, kuat: 0.22 });
      nada(ctx, out, { frek: frek * 2.01, mulai: i * 0.03, lama: 0.6, kuat: 0.05 });
    }),
  /** Logo terbang ke navbar, landing terbuka. */
  buka: (ctx, out) => desir(ctx, out, { dari: 4000, ke: 400, lama: 0.9, kuat: 0.25 }),
};

/**
 * Pemutar suara splash. `aktif()` = konteks berjalan dan tidak dimatikan pengunjung.
 * @returns {{ mainkan: (nama: string, ...arg: any[]) => void, nyalakan: () => Promise<boolean>,
 *   matikan: () => void, aktif: () => boolean, tutup: () => void }}
 */
export function buatPemutar() {
  const Konteks =
    typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  const ctx = Konteks ? new Konteks() : null;
  let mati = bacaPilihan() === 'mati';
  let out = null;
  if (ctx) {
    out = ctx.createGain();
    out.gain.value = VOLUME;
    out.connect(ctx.destination);
    // Sudah pernah diizinkan / ada interaksi sebelumnya: konteks bisa langsung berjalan.
    if (!mati) ctx.resume().catch(() => {});
  }
  const aktif = () => Boolean(ctx) && !mati && ctx.state === 'running';
  return {
    aktif,
    mainkan(nama, ...arg) {
      if (aktif()) EFEK[nama]?.(ctx, out, ...arg);
    },
    async nyalakan() {
      if (!ctx) return false;
      mati = false;
      simpanPilihan('nyala');
      await ctx.resume().catch(() => {});
      return ctx.state === 'running';
    },
    matikan() {
      mati = true;
      simpanPilihan('mati');
    },
    tutup() {
      // Beri waktu ekor suara terakhir (lonceng/desir) selesai sebelum konteks ditutup.
      if (ctx) setTimeout(() => ctx.close().catch(() => {}), 2000);
    },
  };
}
