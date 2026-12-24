const AnalyticsEvent = require('../models/AnalyticsEvent');

const classifyTrafficSource = (utmSource = '', referrer = '') => {
  const utm = String(utmSource || '').toLowerCase().trim();
  const ref = String(referrer || '').toLowerCase().trim();

  if (utm.includes('instagram') || utm === 'ig' || ref.includes('instagram.com')) {
    return 'Instagram';
  }
  if (utm.includes('facebook') || utm === 'fb' || ref.includes('facebook.com') || ref.includes('fb.com')) {
    return 'Facebook';
  }
  if (utm.includes('google') || ref.includes('google.')) {
    return 'Google Organic';
  }
  if (
    /social|pinterest|youtube|twitter|x\.com|t\.co|whatsapp/.test(utm) ||
    /pinterest\.|youtube\.|twitter\.|x\.com|t\.co/.test(ref)
  ) {
    return 'Social Media';
  }
  if (ref && !ref.includes('swara-ethnics') && !ref.includes('localhost')) {
    return 'Referral';
  }
  if (utm) {
    return 'Other';
  }
  return 'Direct';
};

const trackEvent = async (req, res) => {
  try {
    const {
      eventType,
      visitorId,
      sessionId,
      productId = null,
      productName = '',
      path = '/',
      utmSource = '',
      utmMedium = '',
      utmCampaign = '',
      referrer = '',
      dedupeKey = '',
    } = req.body || {};

    if (
      !['page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase'].includes(
        eventType
      )
    ) {
      return res.status(400).json({ message: 'Invalid analytics eventType' });
    }
    if (!visitorId || !sessionId) {
      return res.status(400).json({ message: 'visitorId and sessionId are required' });
    }

    const trafficSource = classifyTrafficSource(utmSource, referrer);
    const payload = {
      eventType,
      visitorId: String(visitorId).slice(0, 80),
      sessionId: String(sessionId).slice(0, 80),
      userId: req.user?._id || null,
      productId: productId || null,
      productName: String(productName || '').slice(0, 140),
      path: String(path || '/').slice(0, 180),
      trafficSource,
      utmSource: String(utmSource || '').slice(0, 80),
      utmMedium: String(utmMedium || '').slice(0, 80),
      utmCampaign: String(utmCampaign || '').slice(0, 80),
    };

    if (dedupeKey) {
      await AnalyticsEvent.findOneAndUpdate(
        { dedupeKey: String(dedupeKey).slice(0, 160) },
        { $setOnInsert: { ...payload, dedupeKey: String(dedupeKey).slice(0, 160) } },
        { upsert: true, new: true }
      );
    } else {
      await AnalyticsEvent.create(payload);
    }

    return res.status(201).json({ ok: true });
  } catch {
    return res.status(200).json({ ok: false });
  }
};

module.exports = {
  classifyTrafficSource,
  trackEvent,
};
