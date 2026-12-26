export const sanitizePhoneInput = (value) =>
  String(value || '')
    .replace(/\D/g, '')
    .slice(0, 10);

const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim();
const BACKEND_ORIGIN = /^https?:\/\//i.test(RAW_API_URL)
  ? RAW_API_URL.replace(/\/api\/?$/i, '').replace(/\/+$/, '')
  : '';

export const optimizeCloudinaryUrl = (url, options = {}) => {
  if (!url || typeof url !== 'string') return '';
  if (!/^https?:\/\/res\.cloudinary\.com\/.+\/image\/upload\//i.test(url)) {
    return url;
  }
  const { width, quality = 'auto' } = options;
  const parts = ['f_auto', `q_${quality}`];
  if (width && Number.isFinite(Number(width))) {
    parts.push(`w_${Math.round(Number(width))}`, 'c_limit');
  }
  const transform = parts.join(',');
  return url.replace(
    /(\/image\/upload\/)(?!f_auto|q_|w_|c_)/i,
    `$1${transform}/`
  );
};

export const resolveImageUrl = (url, options = {}) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const localUploadMatch = trimmed.match(
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/uploads\/.+)$/i
  );
  const normalized = localUploadMatch
    ? localUploadMatch[1]
    : trimmed.replace(/^\/+uploads\/uploads\//i, '/uploads/');

  if (
    /^https?:\/\//i.test(normalized) ||
    normalized.startsWith('data:') ||
    normalized.startsWith('blob:')
  ) {
    return optimizeCloudinaryUrl(normalized, options);
  }

  if (normalized.startsWith('/uploads/')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${normalized}` : normalized;
  }

  if (normalized.startsWith('uploads/')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/${normalized}` : `/${normalized}`;
  }

  return normalized;
};

export const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

export const formatDateDDMMYYYY = (dateInput) => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const getDiscountPercent = (price, mrp) => {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
};

export const getMinMaxPrice = (variants = []) => {
  if (!variants.length) return { min: 0, max: 0 };
  const prices = variants.map((v) => Number(v.price) || 0);
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
};

export const getTotalStock = (variants = []) =>
  variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);

export const AGE_GROUPS = [
  '1-2 Yrs',
  '3-4 Yrs',
  '5-6 Yrs',
  '7-8 Yrs',
  '9-10 Yrs',
  '11-12 Yrs',
];

export const CATEGORIES = [
  'Navratri Special',
  'Wedding & Festive',
  'Cotton Daily',
  'Mirror Work',
  'Designer Silk',
];

export const COLOR_SWATCHES = [
  { name: 'Maroon', hex: '#8B1E3F' },
  { name: 'Red', hex: '#B91C1C' },
  { name: 'Pink', hex: '#BE185D' },
  { name: 'Yellow', hex: '#D97706' },
  { name: 'Orange', hex: '#EA580C' },
  { name: 'Green', hex: '#15803D' },
  { name: 'Blue', hex: '#0F766E' },
];

export const buildWhatsAppOrderUrl = ({
  phone = '919925917011',
  productName,
  ageGroup,
  price,
  orderId,
  order,
  itemsSummary,
  upiId = '',
  siteOrigin = '',
}) => {
  let message = '';
  if (order) {
    const origin =
      siteOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
    const itemLines = (order.items || []).map((item, idx) => {
      const link =
        item.product && origin ? ` (${origin}/product/${item.product})` : '';
      return `${idx + 1}. ${item.name} | Size: ${item.ageGroup} | Qty: ${
        item.quantity
      } × ${formatINR(item.price)} = ${formatINR(
        Number(item.price) * Number(item.quantity)
      )}${link}`;
    });
    const subtotal =
      Number(order.subtotalAmount) ||
      Number(order.totalAmount) + Number(order.discountAmount || 0);
    const discount = Number(order.discountAmount) || 0;
    const shipping = Number(order.shippingAmount) || 0;

    message = [
      `Namaste Swara Ethnics! I have placed an order and would like to pay via UPI/WhatsApp.`,
      ``,
      `Order ID: ${order.orderId}`,
      `Customer: ${order.shippingAddress?.fullName || ''} (${order.shippingAddress?.phone || ''})`,
      ``,
      `Items:`,
      ...itemLines,
      ``,
      `Subtotal: ${formatINR(subtotal)}`,
      discount > 0 ? `Discount: -${formatINR(discount)}` : null,
      `Shipping: ${shipping > 0 ? formatINR(shipping) : 'FREE'}`,
      `Final Payable Amount: ${formatINR(order.totalAmount)}`,
      upiId
        ? `Store UPI ID: ${upiId}`
        : `Please share your UPI / QR details so I can complete payment and submit my UTR.`,
    ]
      .filter((line) => line !== null)
      .join('\n');
  } else if (orderId) {
    message = `Namaste! I placed an order on SwaraEthnics.\nOrder ID: ${orderId}\nItems: ${itemsSummary}\nTotal: ${formatINR(
      price
    )}\nPlease share payment/confirmation details.`;
  } else {
    message = `Namaste! I would like to order/inquire about:\nProduct: ${productName}\nAge/Size: ${ageGroup}\nPrice: ${formatINR(
      price
    )}\nPlease confirm availability.`;
  }
  const digits = String(phone || '919925917011').replace(/\D/g, '');
  const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
};
