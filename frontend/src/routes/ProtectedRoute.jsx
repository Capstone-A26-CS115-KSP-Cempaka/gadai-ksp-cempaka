import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { berandaPeran } from './paths';

// Halaman hanya bisa dibuka bila sudah login DAN perannya sesuai.
// Catatan: ini hanya untuk tampilan. Hak akses sebenarnya tetap dicek di back-end.
export function ProtectedRoute({ peran }) {
  const { sesi } = useAuth();
  if (!sesi) return <Navigate to="/masuk" replace />;
  if (peran && sesi.peran !== peran) return <Navigate to={berandaPeran(sesi.peran)} replace />;
  return <Outlet />;
}
