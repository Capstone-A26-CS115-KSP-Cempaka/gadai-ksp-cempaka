import Joi from 'joi';

const pesan = (teks) => ({
  'any.required': teks,
  'string.base': teks,
  'string.empty': teks,
  'string.min': teks,
  'string.max': teks,
});

export const loginBody = Joi.object({
  username: Joi.string()
    .trim()
    .min(3)
    .max(50)
    .required()
    .messages(pesan('Nama pengguna wajib diisi.')),
  password: Joi.string().min(1).max(72).required().messages(pesan('Kata sandi wajib diisi.')),
});

export const ubahKataSandiBody = Joi.object({
  kata_sandi_lama: Joi.string()
    .min(1)
    .max(72)
    .required()
    .messages(pesan('Kata sandi lama wajib diisi.')),
  kata_sandi_baru: Joi.string()
    .min(8)
    .max(72)
    .required()
    .messages(pesan('Kata sandi baru minimal 8 karakter, maksimal 72.')),
});

export const pinBody = Joi.object({
  pin: Joi.string()
    .pattern(/^\d{6}$/)
    .required()
    .messages({ '*': 'PIN harus 6 digit angka.' }),
});
