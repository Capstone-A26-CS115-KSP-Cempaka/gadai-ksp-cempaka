import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1>
      <Link to="/masuk" className="font-semibold text-secondary underline">
        Kembali ke halaman masuk
      </Link>
    </main>
  );
}
