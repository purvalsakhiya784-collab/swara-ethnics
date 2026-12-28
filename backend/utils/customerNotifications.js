const Notification = require('../models/Notification');
const User = require('../models/User');
const { emitToUser } = require('../socket');

const sanitizeText = (value = '', maxLen = 500) =>
  String(value)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);

const isValidActionUrl = (url = '') => {
  const val = String(url || '').trim();
  if (!val) return true;
  return val.startsWith('/') || /^https?:\/\//i.test(val);
};

const createCustomerNotification = async ({
  customerId,
  title,
  message,
  category = 'General',
  notificationType = 'automatic',
  relatedOrderId = null,
  actionUrl = '',
  actionLabel = '',
  eventKey = undefined,
  campaignId = null,
}) => {
  try {
    if (!customerId || !title) return null;

    const cleanTitle = sanitizeText(title, 140);
    const cleanMessage = sanitizeText(message || '', 1000);
    const safeUrl = isValidActionUrl(actionUrl) ? String(actionUrl || '').trim() : '';
    const cleanLabel = sanitizeText(actionLabel || '', 60);

    if (eventKey) {
      const existing = await Notification.findOne({ eventKey }).select('_id').lean();
      if (existing) return null;
    }

    const doc = await Notification.create({
      recipientRole: 'customer',
      recipientId: customerId,
      customerId,
      type: 'system',
      category,
      notificationType,
      title: cleanTitle,
      description: cleanMessage,
      message: cleanMessage,
      link: safeUrl || '/notifications',
      actionUrl: safeUrl,
      actionLabel: cleanLabel,
      orderId: relatedOrderId || null,
      relatedOrderId: relatedOrderId || null,
      campaignId: campaignId || null,
      isRead: false,
      readAt: null,
      ...(eventKey ? { eventKey } : {}),
    });

    emitToUser(customerId, 'customer:notification', {
      notification: doc.toObject(),
    });

    return doc;
  } catch (err) {
    if (err?.code === 11000) return null;
    return null;
  }
};

const notifyActiveCustomers = async ({
  title,
  message,
  category = 'Announcements',
  actionUrl = '',
  actionLabel = '',
  eventKeyPrefix = '',
  notificationType = 'automatic',
  campaignId = null,
}) => {
  try {
    const customers = await User.find({
      role: 'customer',
      isActive: { $ne: false },
      termsAccessStatus: { $ne: 'blocked' },
    })
      .select('_id')
      .lean();

    if (!customers.length) return 0;

    let sent = 0;
    for (const c of customers) {
      const key = eventKeyPrefix ? `${eventKeyPrefix}:${c._id}` : undefined;
      const created = await createCustomerNotification({
        customerId: c._id,
        title,
        message,
        category,
        notificationType,
        actionUrl,
        actionLabel,
        eventKey: key,
        campaignId,
      });
      if (created) sent += 1;
    }
    return sent;
  } catch {
    return 0;
  }
};

module.exports = {
  sanitizeText,
  isValidActionUrl,
  createCustomerNotification,
  notifyActiveCustomers,
};
