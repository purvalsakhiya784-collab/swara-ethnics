import api from './api';

const VISITOR_KEY = 'swara_visitor_id';
const SESSION_KEY = 'swara_session_id';
const ATTRIBUTION_KEY = 'swara_traffic_attribution';

const createId = (prefix) => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const getVisitorId = () => {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const id = createId('vis');
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return createId('vis');
  }
};

const getSessionId = () => {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id = createId('ses');
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return createId('ses');
  }
};

const getAttribution = () => {
  try {
    const existing = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (existing) return JSON.parse(existing);

    const params = new URLSearchParams(window.location.search || '');
    const data = {
      utmSource: params.get('utm_source') || '',
      utmMedium: params.get('utm_medium') || '',
      utmCampaign: params.get('utm_campaign') || '',
      referrer: document.referrer || '',
    };
    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(data));
    return data;
  } catch {
    return { utmSource: '', utmMedium: '', utmCampaign: '', referrer: '' };
  }
};

const sendEvent = (payload) => {
  const visitorId = getVisitorId();
  const sessionId = getSessionId();
  const attribution = getAttribution();

  api
    .post('/analytics/track', {
      ...attribution,
      ...payload,
      visitorId,
      sessionId,
    })
    .catch(() => {});
};

export const trackPageView = (path = '/') => {
  const sessionId = getSessionId();
  sendEvent({
    eventType: 'page_view',
    path,
    dedupeKey: `${sessionId}:pv:${path}`,
  });
};

export const trackProductView = (product) => {
  if (!product?._id) return;
  const sessionId = getSessionId();
  sendEvent({
    eventType: 'product_view',
    productId: product._id,
    productName: product.name || '',
    path: `/product/${product._id}`,
    dedupeKey: `${sessionId}:prod:${product._id}`,
  });
};

export const trackAddToCart = (product) => {
  if (!product?._id) return;
  sendEvent({
    eventType: 'add_to_cart',
    productId: product._id,
    productName: product.name || '',
    path: typeof window !== 'undefined' ? window.location.pathname : '/',
  });
};

export const trackCheckoutStart = () => {
  const sessionId = getSessionId();
  sendEvent({
    eventType: 'checkout_start',
    path: '/checkout',
    dedupeKey: `${sessionId}:chk:${new Date().toISOString().slice(0, 10)}`,
  });
};
