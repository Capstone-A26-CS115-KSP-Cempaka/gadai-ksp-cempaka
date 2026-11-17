import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { login as loginApi } from '@/api/auth';
import { clearSession, getSession, saveSession } from '@/lib/session';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [sesi, setSesi] = useState(getSession);

  const login = useCallback(async (kredensial) => {
    const data = await loginApi(kredensial);
    saveSession(data);
    setSesi(data);
    return data;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setSesi(null);
  }, []);

  const value = useMemo(() => ({ sesi, login, logout }), [sesi, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react/only-export-components -- hook dipakai bersama provider
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  return ctx;
}
