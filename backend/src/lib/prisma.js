import { PrismaClient } from '@prisma/client';

// Satu koneksi Prisma untuk seluruh aplikasi.
export const prisma = new PrismaClient();
