import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { hariWib, prediksiHarian } from './prediksi.service.js';

/**
 * Jadwal harian prediksi tunggakan, 00.30 WIB (setelah hari jatuh tempo kemarin selesai).
 * Dijalankan dari server.js saja (bukan app.js), jadi tes tidak ikut menyalakannya.
 * Tanpa paket tambahan: setTimeout ke jadwal berikutnya. Bila server baru menyala dan hari ini
 * belum ada prediksi tersimpan, pekerjaan langsung dijalankan sekali (susulan).
 * shortcut: satu proses server saja; bila kelak lebih dari satu, pindahkan ke penjadwal eksternal.
 */

const JAM = 3_600_000;
const JADWAL_UTC = { jam: 17, menit: 30 }; // 00.30 WIB
const JEDA_SUSULAN_MS = 30_000;

/** Milidetik sampai 00.30 WIB berikutnya. */
export function msSampaiJadwal(sekarang = new Date()) {
  const s = new Date(sekarang);
  const berikut = new Date(
    Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), JADWAL_UTC.jam, JADWAL_UTC.menit),
  );
  if (berikut <= s) berikut.setUTCDate(berikut.getUTCDate() + 1);
  return berikut - s;
}

let sedangJalan = false;

/** Satu putaran pekerjaan harian; putaran yang tumpang tindih dilewati. */
export async function jalankanSekali(sekarang = new Date()) {
  if (sedangJalan) return null;
  sedangJalan = true;
  try {
    const r = await prediksiHarian(sekarang);
    console.log(
      `Prediksi harian: hasil_aktual ${r.hasil_aktual.menunggak} menunggak/${r.hasil_aktual.lancar} lancar, ` +
        `${r.anggota} anggota, ${r.tersimpan} prediksi tersimpan, ${r.gagal} gagal.`,
    );
    return r;
  } catch (err) {
    console.error('Prediksi harian gagal:', err.message);
    return null;
  } finally {
    sedangJalan = false;
  }
}

/** Hari ini (WIB) belum ada prediksi yang dibuat? */
async function belumAdaHariIni(sekarang = new Date()) {
  const awalHari = new Date(hariWib(sekarang).getTime() - 7 * JAM);
  const terakhir = await prisma.prediksiTunggakan.findFirst({
    where: { dibuat_pada: { gte: awalHari } },
    select: { id: true },
  });
  return !terakhir;
}

/** Menyalakan jadwal harian. Tidak aktif saat NODE_ENV=test. */
export function mulaiJadwalPrediksi() {
  if (env.nodeEnv === 'test') return;
  const berikut = () => {
    setTimeout(async () => {
      await jalankanSekali();
      berikut();
    }, msSampaiJadwal()).unref();
  };
  berikut();
  if (!env.aiService.url) {
    console.log(
      'Prediksi tunggakan: AI_SERVICE_URL kosong, hanya hasil_aktual yang diisi tiap hari.',
    );
    return;
  }
  belumAdaHariIni()
    .then((belum) => belum && setTimeout(jalankanSekali, JEDA_SUSULAN_MS).unref())
    .catch((err) => console.error('Cek prediksi hari ini gagal:', err.message));
}
