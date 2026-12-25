import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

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

const notifyUnauthorized = () => {
  localStorage.removeItem('rangoli_auth');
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
    const raw = localStorage.getItem('rangoli_auth');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.token) {
        if (isJwtExpired(parsed.token)) {
          notifyUnauthorized();
        } else {
          config.headers.Authorization = `Bearer ${parsed.token}`;
        }
      }
    }
    const guestId = localStorage.getItem('swara_guest_id');
    if (guestId) {
      config.headers['X-Guest-Id'] = guestId;
    }
  } catch {
    localStorage.removeItem('rangoli_auth');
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
