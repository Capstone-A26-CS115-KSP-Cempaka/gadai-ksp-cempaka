import { AppError } from '../utils/AppError.js';

// Pesan bawaan Joi dalam bahasa Indonesia (NFR-10). Pesan khusus di skema (.messages) tetap dipakai lebih dulu.
const PESAN = {
  'any.required': '{{#label}} wajib diisi.',
  'any.only': '{{#label}} tidak valid.',
  'any.invalid': '{{#label}} tidak valid.',
  'any.unknown': '{{#label}} tidak diizinkan.',
  'string.base': '{{#label}} harus berupa teks.',
  'string.empty': '{{#label}} wajib diisi.',
  'string.min': '{{#label}} minimal {{#limit}} karakter.',
  'string.max': '{{#label}} maksimal {{#limit}} karakter.',
  'string.length': '{{#label}} harus {{#limit}} karakter.',
  'string.pattern.base': 'Format {{#label}} tidak valid.',
  'string.email': 'Format {{#label}} tidak valid.',
  'number.base': '{{#label}} harus berupa angka.',
  'number.integer': '{{#label}} harus bilangan bulat.',
  'number.positive': '{{#label}} harus lebih dari 0.',
  'number.min': '{{#label}} minimal {{#limit}}.',
  'number.max': '{{#label}} maksimal {{#limit}}.',
  'number.unsafe': '{{#label}} terlalu besar.',
  'boolean.base': '{{#label}} harus benar atau salah.',
  'date.base': '{{#label}} harus berupa tanggal.',
  'date.format': 'Format {{#label}} tidak valid.',
  'date.min': '{{#label}} terlalu awal.',
  'date.max': '{{#label}} terlalu jauh.',
  'object.base': 'Data yang dikirim tidak valid.',
  'object.min': 'Isi minimal satu kolom yang diubah.',
  'object.unknown': '{{#label}} tidak diizinkan.',
  'array.base': '{{#label}} harus berupa daftar.',
  'array.min': '{{#label}} minimal {{#limit}} isian.',
  'array.max': '{{#label}} maksimal {{#limit}} isian.',
};

// "nilai_acuan minimal 1." -> "Nilai acuan minimal 1."
const rapikan = (pesan) =>
  pesan.replace(/^[a-z_]+/, (k) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' '));

// Pesan khusus (.messages) di skema atau induknya, termasuk '*', harus menang atas PESAN.
function adaPesanKhusus(schema, path, code) {
  const punya = (s) => {
    const m = s?._preferences?.messages;
    return Boolean(m && (m[code] !== undefined || m['*'] !== undefined));
  };
  let s = schema;
  if (punya(s)) return true;
  for (const key of path) {
    try {
      s = s.extract([key]);
    } catch {
      return false;
    }
    if (punya(s)) return true;
  }
  return false;
}

// Pakai di route: router.post('/', validate({ body: skemaJoi }), controller)
export function validate(schemas) {
  return (req, _res, next) => {
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const opsi = { abortEarly: false, stripUnknown: true };
      const { value, error } = schemas[part].validate(req[part], opsi);
      if (error) {
        // Validasi kedua hanya untuk merender pesan bahasa Indonesia; urutan galatnya sama.
        const indo = schemas[part].validate(req[part], {
          ...opsi,
          messages: PESAN,
          errors: { wrap: { label: false } },
        }).error.details;
        const details = error.details.map((d, i) => ({
          field: d.path.join('.'),
          message: adaPesanKhusus(schemas[part], d.path, d.type)
            ? d.message
            : rapikan(indo[i].message),
        }));
        return next(AppError.badRequest('Data yang dikirim belum sesuai.', details));
      }
      if (part === 'body') req.body = value;
      else req.validated = { ...req.validated, [part]: value };
    }
    return next();
  };
}
