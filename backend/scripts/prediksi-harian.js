// Jalankan pekerjaan harian prediksi tunggakan sekali, sekarang juga (mis. pengisian pertama setelah
// db:seed, atau bila jadwal 00.30 WIB terlewat). Pemakaian (dari folder backend): npm run prediksi:harian
import { prisma } from '../src/lib/prisma.js';
import { jalankanSekali } from '../src/modules/prediksi/prediksi.jadwal.js';

const hasil = await jalankanSekali();
await prisma.$disconnect();
process.exit(hasil ? 0 : 1);
