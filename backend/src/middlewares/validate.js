import { AppError } from '../utils/AppError.js';

// Pakai di route: router.post('/', validate({ body: skemaJoi }), controller)
export function validate(schemas) {
  return (req, _res, next) => {
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const { value, error } = schemas[part].validate(req[part], {
        abortEarly: false,
        stripUnknown: true,
      });
      if (error) {
        const details = error.details.map((d) => ({
          field: d.path.join('.'),
          message: d.message,
        }));
        return next(AppError.badRequest('Data yang dikirim belum sesuai.', details));
      }
      if (part === 'body') req.body = value;
      else req.validated = { ...req.validated, [part]: value };
    }
    return next();
  };
}
