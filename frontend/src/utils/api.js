import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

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
        config.headers.Authorization = `Bearer ${parsed.token}`;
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
      localStorage.removeItem('rangoli_auth');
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
