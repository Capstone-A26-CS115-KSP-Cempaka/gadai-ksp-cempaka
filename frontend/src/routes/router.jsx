import { createBrowserRouter } from 'react-router-dom';
import { LoginPage } from '@/features/auth/LoginPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { ProtectedRoute } from './ProtectedRoute';
import { rutePengurus } from '@/features/pengurus/routes';
import { ruteAnggota } from '@/features/anggota/routes';
import { rutePemilik } from '@/features/pemilik/routes';
import { NotFoundPage } from './NotFoundPage';
import { DaftarPage } from '@/features/anggota/DaftarPage';

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> }, // publik: landing page (Figma L01)
  { path: '/masuk', element: <LoginPage /> },
  { path: '/daftar', element: <DaftarPage /> }, // publik: pendaftaran anggota (FR-41)
  { element: <ProtectedRoute peran="pengurus" />, children: [rutePengurus] },
  { element: <ProtectedRoute peran="anggota" />, children: [ruteAnggota] },
  { element: <ProtectedRoute peran="pemilik" />, children: [rutePemilik] },
  { path: '*', element: <NotFoundPage /> },
]);
