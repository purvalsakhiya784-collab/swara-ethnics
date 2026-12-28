import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { googleLogout } from '@react-oauth/google';
import api, {
  API_BASE,
  getStoredAuth,
  setStoredAuth,
} from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredAuth());
  const [loading, setLoading] = useState(false);
  const [sessionReady, setSessionReady] = useState(() => !getStoredAuth()?.token);

  const persistUser = useCallback((userData) => {
    setStoredAuth(userData);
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
        sessionId: prev.sessionId,
        sessionExpiresAt: prev.sessionExpiresAt,
      };
      setStoredAuth(nextUser);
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
      const updated = {
        ...data,
        token,
        sessionId: user?.sessionId || null,
        sessionExpiresAt: user?.sessionExpiresAt || null,
      };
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
    const handleUnauthorized = () => {
      persistUser(null);
      setSessionReady(true);
    };
    const handlePageHide = (event) => {
      if (event.persisted) return;
      const current = getStoredAuth();
      if (!current?.token) return;
      setStoredAuth(null);
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const beaconUrl = `${API_BASE}/auth/logout-beacon`;
        const payload = new Blob(
          [JSON.stringify({ token: current.token, reason: 'tab_close' })],
          { type: 'application/json' }
        );
        navigator.sendBeacon(beaconUrl, payload);
      }
    };
    const handlePageShow = (event) => {
      if (event.persisted && getStoredAuth()?.token) {
        refreshProfile();
      }
    };

    window.addEventListener('swara:auth-unauthorized', handleUnauthorized);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('swara:auth-unauthorized', handleUnauthorized);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [persistUser, refreshProfile]);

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

  const sendRegistrationOtp = async ({ email, name }) => {
    const { data } = await api.post('/auth/send-registration-otp', { email, name });
    return data;
  };

  const verifyRegistrationOtp = async ({ email, otp }) => {
    const { data } = await api.post('/auth/verify-registration-otp', { email, otp });
    return data;
  };

  const register = async (payload) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', payload);
      return data;
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailOtp = async ({ email, otp }) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-email-otp', { email, otp });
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
    const currentToken = user?.token || getStoredAuth()?.token;
    try {
      googleLogout();
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // ignore if GSI is not initialized
    }
    persistUser(null);
    if (currentToken) {
      api
        .post(
          '/auth/logout',
          { reason: 'manual_logout' },
          { headers: { Authorization: `Bearer ${currentToken}` } }
        )
        .catch(() => {});
    }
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
        sendRegistrationOtp,
        verifyRegistrationOtp,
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
