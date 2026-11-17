import { api } from './axios';

// POST /api/v1/auth/login -> { token, peran, status_akun }
export async function login({ username, password }) {
  const { data } = await api.post('/auth/login', { username, password });
  return data;
}
