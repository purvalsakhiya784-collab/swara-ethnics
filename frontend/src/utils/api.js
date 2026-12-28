import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '/api';
export const AUTH_STORAGE_KEY = 'rangoli_auth';

export const isJwtExpired = (token) => {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp === 'number') {
      return payload.exp * 1000 <= Date.now();
    }
    return false;
  } catch {
    return false;
  }
};

export const clearStoredAuth = () => {
  try {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

export const getStoredAuth = () => {
  try {
    // Remove any legacy localStorage auth so sessions never outlive tab close
    localStorage.removeItem(AUTH_STORAGE_KEY);
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || isJwtExpired(parsed.token)) {
      clearStoredAuth();
      return null;
    }
    if (
      parsed.sessionExpiresAt &&
      new Date(parsed.sessionExpiresAt).getTime() <= Date.now()
    ) {
      clearStoredAuth();
      return null;
    }
    return parsed;
  } catch {
    clearStoredAuth();
    return null;
  }
};

export const setStoredAuth = (userData) => {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    if (userData) {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userData));
    } else {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

const notifyUnauthorized = () => {
  clearStoredAuth();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('swara:auth-unauthorized'));
  }
};

const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  try {
    const parsed = getStoredAuth();
    if (parsed?.token) {
      config.headers.Authorization = `Bearer ${parsed.token}`;
    }
    const guestId = localStorage.getItem('swara_guest_id');
    if (guestId) {
      config.headers['X-Guest-Id'] = guestId;
    }
  } catch {
    clearStoredAuth();
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const status = error?.response?.status;
    if (status === 403 && error?.response?.data?.code === 'TERMS_REQUIRED') {
      window.dispatchEvent(
        new CustomEvent('swara:terms-required', { detail: error.response.data })
      );
    }

    if (
      config &&
      config.method === 'get' &&
      !config._retried &&
      (!error.response || status === 502 || status === 503 || status === 504 || error.code === 'ECONNABORTED')
    ) {
      config._retried = true;
      await new Promise((r) => setTimeout(r, 800));
      return api(config);
    }

    if (status === 401) {
      notifyUnauthorized();
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (err, fallback = 'Something went wrong') => {
  if (err?.code === 'ECONNABORTED') {
    return 'Server is taking longer than expected. Please try again.';
  }
  if (!err?.response && err?.message === 'Network Error') {
    return 'Unable to reach the server. Please check your connection and try again.';
  }
  return err?.response?.data?.message || err?.message || fallback;
};

export default api;
