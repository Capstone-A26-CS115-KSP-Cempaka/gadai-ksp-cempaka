import crypto from 'node:crypto';
import { env } from '../config/env.js';

// Enkripsi berkas KTP dengan AES-256-GCM (NFR-05 / SEC).
// Hasil: [iv 12 byte][authTag 16 byte][data terenkripsi], disimpan sebagai VARBINARY.
const key = () => Buffer.from(env.ktpEncryptionKey, 'hex');

export function encryptBuffer(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

export function decryptBuffer(stored) {
  const iv = stored.subarray(0, 12);
  const tag = stored.subarray(12, 28);
  const data = stored.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

// NIK disimpan sebagai hash, bukan teks asli.
export function hashNik(nik) {
  return crypto.createHmac('sha256', key()).update(nik).digest('hex');
}
