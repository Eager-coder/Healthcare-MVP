import { createContext, useContext, useState, useCallback } from 'react';
import api from '../api';

const AuthContext = createContext(null);

function getUserFromStorage() {
  try {
    const raw = sessionStorage.getItem('hc_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getUserFromStorage);
  const [token, setToken] = useState(() => sessionStorage.getItem('hc_token') || null);

  const persistSession = useCallback((payload) => {
    const { token: t, user: u } = payload;
    sessionStorage.setItem('hc_token', t);
    sessionStorage.setItem('hc_user', JSON.stringify(u));
    setToken(t);
    setUser(u);
    return u;
  }, []);

  const requestCode = useCallback(async (email) => {
    const res = await api.post('/auth/request-code', { email });
    return res.data;
  }, []);

  const loginWithCode = useCallback(async (email, code) => {
    const res = await api.post('/auth/verify-code', { email, code });
    const payload = res.data;

    if (payload?.requires_profile) {
      return payload;
    }

    return persistSession(payload);
  }, [persistSession]);

  const finishSignup = useCallback(async (registrationToken, fullName) => {
    const res = await api.post('/auth/complete-signup', {
      registration_token: registrationToken,
      full_name: fullName,
    });

    return persistSession(res.data);
  }, [persistSession]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch {}
    sessionStorage.removeItem('hc_token');
    sessionStorage.removeItem('hc_user');
    setToken(null);
    setUser(null);
  }, []);

  const isAuthenticated = !!token && !!user;

  return (
    <AuthContext.Provider value={{
      user,
      token,
      isAuthenticated,
      requestCode,
      loginWithCode,
      finishSignup,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
