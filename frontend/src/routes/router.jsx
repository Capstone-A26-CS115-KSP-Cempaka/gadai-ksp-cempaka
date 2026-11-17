import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LoginPage } from '@/features/auth/LoginPage';
import { ProtectedRoute } from './ProtectedRoute';
import { rutePengurus } from '@/features/pengurus/routes';
import { ruteAnggota } from '@/features/anggota/routes';
import { rutePemilik } from '@/features/pemilik/routes';
import { NotFoundPage } from './NotFoundPage';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/masuk" replace /> },
  { path: '/masuk', element: <LoginPage /> },
  { element: <ProtectedRoute peran="pengurus" />, children: [rutePengurus] },
  { element: <ProtectedRoute peran="anggota" />, children: [ruteAnggota] },
  { element: <ProtectedRoute peran="pemilik" />, children: [rutePemilik] },
  { path: '*', element: <NotFoundPage /> },
]);
