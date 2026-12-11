// Galat yang sengaja dilempar dari service/controller.
// Ditangkap middleware errorHandler dan dikirim dalam format seragam.
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) {
    return new AppError(400, 'VALIDASI_GAGAL', message, details);
  }

  static unauthorized(message = 'Silakan masuk terlebih dahulu.') {
    return new AppError(401, 'BELUM_MASUK', message);
  }

  static forbidden(message = 'Anda tidak memiliki akses ke fitur ini.') {
    return new AppError(403, 'AKSES_DITOLAK', message);
  }

  static notFound(message = 'Data tidak ditemukan.') {
    return new AppError(404, 'TIDAK_DITEMUKAN', message);
  }

  static conflict(message) {
    return new AppError(409, 'KONFLIK', message);
  }

  /** ai-service mati, lambat (> 8 detik), atau balasannya rusak (NFR-09). */
  static aiGagal(message) {
    return new AppError(503, 'LAYANAN_AI_GAGAL', message);
  }
}
