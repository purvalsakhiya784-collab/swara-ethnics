import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { googleLogout } from '@react-oauth/google';
import api, { isJwtExpired } from '../utils/api';

const AuthContext = createContext(null);
const STORAGE_KEY = 'rangoli_auth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed?.token && isJwtExpired(parsed.token)) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [sessionReady, setSessionReady] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return true;
      const parsed = JSON.parse(saved);
      return !parsed?.token || isJwtExpired(parsed.token);
    } catch {
      return true;
    }
  });

  const persistUser = useCallback((userData) => {
    if (userData) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setUser(userData);
  }, []);

  const syncUserProfile = useCallback((profileData) => {
    if (!profileData || typeof profileData !== 'object') return null;
    let nextUser = null;
    setUser((prev) => {
      if (!prev) return prev;
      nextUser = {
        ...prev,
        ...profileData,
        token: prev.token,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
      return nextUser;
    });
    return nextUser;
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = user?.token;
    if (!token) return null;
    try {
      const { data } = await api.get('/auth/profile');
      if (!data || typeof data !== 'object' || !data._id) {
        return user;
      }
      const updated = { ...data, token };
      persistUser(updated);
      return updated;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        persistUser(null);
        return null;
      }
      return user;
    }
  }, [user, persistUser]);

  useEffect(() => {
    if (user?.token) {
      refreshProfile().finally(() => setSessionReady(true));
    } else {
      setSessionReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleStorageSync = (event) => {
      if (event.key !== STORAGE_KEY) return;
      try {
        setUser(event.newValue ? JSON.parse(event.newValue) : null);
      } catch {
        setUser(null);
      }
    };
    const handleUnauthorized = () => {
      persistUser(null);
      setSessionReady(true);
    };
    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('swara:auth-unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('swara:auth-unauthorized', handleUnauthorized);
    };
  }, [persistUser]);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      persistUser(data);
      setSessionReady(true);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const googleLogin = async (credential) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/google', { credential });
      persistUser(data);
      setSessionReady(true);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', payload);
      if (data?.token && !data?.requiresEmailVerification) {
        persistUser(data);
        setSessionReady(true);
      }
      return data;
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailOtp = async ({ email, otp }) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-email-otp', { email, otp });
      persistUser(data);
      setSessionReady(true);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const resendEmailOtp = async (email) => {
    const { data } = await api.post('/auth/resend-email-otp', { email });
    return data;
  };

  const logout = () => {
    try {
      googleLogout();
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // ignore if GSI is not initialized
    }
    persistUser(null);
  };

  const saveAddress = async (addressPayload) => {
    const { data } = await api.put('/auth/address', addressPayload);
    if (user) {
      persistUser({ ...user, addresses: data.addresses });
    }
    return data.addresses;
  };

  const updateProfile = async (profilePayload) => {
    const isFormData = typeof FormData !== 'undefined' && profilePayload instanceof FormData;
    const { data } = await api.put(
      '/auth/profile',
      profilePayload,
      isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
    );
    syncUserProfile(data);
    return data;
  };

  const changePassword = async (passwordPayload) => {
    const { data } = await api.put('/auth/password', passwordPayload);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionReady,
        isAuthenticated: Boolean(user?.token),
        isAdmin: user?.role === 'admin',
        login,
        googleLogin,
        register,
        verifyEmailOtp,
        resendEmailOtp,
        logout,
        refreshProfile,
        syncUserProfile,
        saveAddress,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
