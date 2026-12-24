const Advertisement = require('../models/Advertisement');
const AdEvent = require('../models/AdEvent');
const Coupon = require('../models/Coupon');
const Product = require('../models/Product');
const Category = require('../models/Category');
const {
  uploadProductImages,
  deleteProductImage,
} = require('../middleware/uploadMiddleware');

const computeEffectiveStatus = (ad, now = new Date()) => {
  if (ad.status === 'Draft' || ad.status === 'Paused') return ad.status;
  if (ad.endDate && new Date(ad.endDate) < now) return 'Expired';
  if (ad.startDate && new Date(ad.startDate) > now) return 'Scheduled';
  if (ad.status === 'Scheduled' || ad.status === 'Active') return 'Active';
  return ad.status;
};

const isAdCurrentlyEligible = (ad, now = new Date()) =>
  computeEffectiveStatus(ad, now) === 'Active';

const isValidDestinationUrl = (url = '') => {
  const val = String(url).trim();
  if (!val) return false;
  return val.startsWith('/') || /^https?:\/\//i.test(val);
};

const getActiveAdsPublic = async (req, res, next) => {
  try {
    const { targetPage, position } = req.query;
    const filter = { status: { $in: ['Active', 'Scheduled'] } };
    if (targetPage) filter.targetPage = targetPage;
    if (position === 'Popup') {
      filter.$or = [{ position: 'Popup' }, { adType: 'Popup Advertisement' }];
    } else if (position) {
      filter.position = position;
    }

    const candidates = await Advertisement.find(filter)
      .populate(
        'couponId',
        'code title discountType discountValue minPurchaseAmount maxDiscountAmount expiryDate isActive isOfferBanner'
      )
      .populate('productId', 'name slug price originalPrice images isActive')
      .populate('categoryId', 'name slug isActive')
      .sort({ priority: -1, createdAt: -1 })
      .lean();

    const now = new Date();
    const ads = candidates
      .filter((ad) => isAdCurrentlyEligible(ad, now))
      .map((ad) => ({
        ...ad,
        effectiveStatus: 'Active',
      }));

    if (process.env.NODE_ENV !== 'test') {
      console.log(
        `[Ads] GET /api/ads/active targetPage=${targetPage || 'any'} position=${
          position || 'any'
        } candidates=${candidates.length} eligible=${ads.length}`
      );
    }

    res.json({ ads });
  } catch (err) {
    console.error('[Ads] Error in getActiveAdsPublic:', err.message);
    next(err);
  }
};

const trackAdEventPublic = async (req, res) => {
  try {
    const { eventType, visitorId, sessionId } = req.body || {};
    if (!['impression', 'click'].includes(eventType) || !visitorId || !sessionId) {
      return res.status(400).json({ message: 'Valid eventType, visitorId, and sessionId are required' });
    }

    const adId = req.params.id;
    const dedupeKey = `${String(sessionId).slice(0, 64)}:${eventType}:${adId}`;
    const existing = await AdEvent.findOne({ dedupeKey }).select('_id').lean();
    if (existing) {
      return res.json({ ok: true, deduplicated: true });
    }

    const visitorSeen = await AdEvent.findOne({
      adId,
      eventType,
      visitorId: String(visitorId).slice(0, 80),
    })
      .select('_id')
      .lean();

    await AdEvent.create({
      adId,
      eventType,
      visitorId: String(visitorId).slice(0, 80),
      sessionId: String(sessionId).slice(0, 80),
      dedupeKey,
    });

    const inc =
      eventType === 'impression'
        ? { impressions: 1, uniqueImpressions: visitorSeen ? 0 : 1 }
        : { clicks: 1, uniqueClicks: visitorSeen ? 0 : 1 };

    await Advertisement.findByIdAndUpdate(adId, { $inc: inc });

    return res.status(201).json({ ok: true, deduplicated: false });
  } catch {
    return res.status(200).json({ ok: false });
  }
};

const getAdsAdmin = async (req, res, next) => {
  try {
    const docs = await Advertisement.find()
      .populate('couponId', 'code title discountType discountValue isActive isOfferBanner')
      .populate('productId', 'name price images')
      .populate('categoryId', 'name slug')
      .sort({ priority: -1, createdAt: -1 })
      .lean();

    const now = new Date();
    const ads = docs.map((ad) => {
      const effectiveStatus = computeEffectiveStatus(ad, now);
      const impressions = Number(ad.impressions) || 0;
      const clicks = Number(ad.clicks) || 0;
      const ctr =
        impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0;
      return {
        ...ad,
        effectiveStatus,
        ctr,
      };
    });

    const totalAds = ads.length;
    const activeAds = ads.filter((a) => a.effectiveStatus === 'Active').length;
    const scheduledAds = ads.filter((a) => a.effectiveStatus === 'Scheduled').length;
    const expiredAds = ads.filter((a) => a.effectiveStatus === 'Expired').length;
    const totalImpressions = ads.reduce((s, a) => s + (Number(a.impressions) || 0), 0);
    const totalClicks = ads.reduce((s, a) => s + (Number(a.clicks) || 0), 0);
    const ctr =
      totalImpressions > 0
        ? Math.round((totalClicks / totalImpressions) * 10000) / 100
        : 0;

    const campaignMap = new Map();
    for (const a of ads) {
      const key = a.campaignName || a.title || 'Uncategorized Campaign';
      if (!campaignMap.has(key)) {
        campaignMap.set(key, {
          campaignName: key,
          adsCount: 0,
          impressions: 0,
          clicks: 0,
        });
      }
      const c = campaignMap.get(key);
      c.adsCount += 1;
      c.impressions += Number(a.impressions) || 0;
      c.clicks += Number(a.clicks) || 0;
    }

    const campaignPerformance = Array.from(campaignMap.values()).map((c) => ({
      ...c,
      ctr:
        c.impressions > 0
          ? Math.round((c.clicks / c.impressions) * 10000) / 100
          : 0,
    }));

    res.json({
      ads,
      stats: {
        totalAds,
        activeAds,
        scheduledAds,
        expiredAds,
        totalImpressions,
        totalClicks,
        ctr,
      },
      campaignPerformance,
    });
  } catch (err) {
    next(err);
  }
};

const validateReferencesAndDates = async (body) => {
  const { startDate, endDate, destinationUrl, couponId, productId, categoryId } = body;

  if (destinationUrl !== undefined && !isValidDestinationUrl(destinationUrl)) {
    throw new Error('Destination URL must start with "/" or "http(s)://"');
  }

  if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
    throw new Error('End date & time must be after Start date & time');
  }

  if (couponId) {
    const exists = await Coupon.exists({ _id: couponId });
    if (!exists) throw new Error('Selected coupon or offer does not exist');
  }
  if (productId) {
    const exists = await Product.exists({ _id: productId });
    if (!exists) throw new Error('Selected product does not exist');
  }
  if (categoryId) {
    const exists = await Category.exists({ _id: categoryId });
    if (!exists) throw new Error('Selected category does not exist');
  }
};

const createAdAdmin = async (req, res, next) => {
  try {
    const {
      title,
      campaignName,
      description,
      adType,
      targetPage,
      position,
      startDate,
      endDate,
      priority,
      status,
      ctaText,
      destinationUrl,
      displayMode,
      promotionType,
      couponId,
      productId,
      categoryId,
      popupFrequency,
    } = req.body;

    if (!title || !String(title).trim()) {
      res.status(400);
      return next(new Error('Advertisement title is required'));
    }

    await validateReferencesAndDates({
      startDate,
      endDate,
      destinationUrl: destinationUrl || '/shop',
      couponId: couponId || null,
      productId: productId || null,
      categoryId: categoryId || null,
    }).catch((err) => {
      res.status(400);
      throw err;
    });

    let desktopImage = String(req.body.desktopImage || '').trim();
    let desktopImagePublicId = '';
    let mobileImage = String(req.body.mobileImage || '').trim();
    let mobileImagePublicId = '';

    if (req.files?.desktopImage?.[0]) {
      const [up] = await uploadProductImages([req.files.desktopImage[0]], req);
      if (up) {
        desktopImage = up.url;
        desktopImagePublicId = up.public_id || '';
      }
    }
    if (req.files?.mobileImage?.[0]) {
      const [up] = await uploadProductImages([req.files.mobileImage[0]], req);
      if (up) {
        mobileImage = up.url;
        mobileImagePublicId = up.public_id || '';
      }
    }

    const ad = await Advertisement.create({
      title: String(title).trim(),
      campaignName: String(campaignName || '').trim(),
      description: String(description || '').trim(),
      desktopImage,
      desktopImagePublicId,
      mobileImage,
      mobileImagePublicId,
      adType: adType || 'Promotional Banner',
      targetPage: targetPage || 'Homepage',
      position: position || 'Top',
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      priority: Number(priority) || 0,
      status: status || 'Draft',
      ctaText: String(ctaText || 'Shop Now').trim(),
      destinationUrl: String(destinationUrl || '/shop').trim(),
      displayMode: ['image-only', 'image-with-overlay'].includes(displayMode)
        ? displayMode
        : 'image-with-overlay',
      promotionType: promotionType || 'No Discount',
      couponId: couponId || null,
      productId: productId || null,
      categoryId: categoryId || null,
      popupFrequency: popupFrequency || 'once_per_session',
      createdBy: req.user._id,
    });

    res.status(201).json({ ad });
  } catch (err) {
    next(err);
  }
};

const updateAdAdmin = async (req, res, next) => {
  try {
    const ad = await Advertisement.findById(req.params.id);
    if (!ad) {
      res.status(404);
      return next(new Error('Advertisement not found'));
    }

    const body = req.body || {};
    await validateReferencesAndDates({
      startDate: body.startDate !== undefined ? body.startDate : ad.startDate,
      endDate: body.endDate !== undefined ? body.endDate : ad.endDate,
      destinationUrl:
        body.destinationUrl !== undefined ? body.destinationUrl : ad.destinationUrl,
      couponId: body.couponId !== undefined ? body.couponId || null : ad.couponId,
      productId: body.productId !== undefined ? body.productId || null : ad.productId,
      categoryId:
        body.categoryId !== undefined ? body.categoryId || null : ad.categoryId,
    }).catch((err) => {
      res.status(400);
      throw err;
    });

    const fields = [
      'title',
      'campaignName',
      'description',
      'adType',
      'targetPage',
      'position',
      'status',
      'ctaText',
      'destinationUrl',
      'displayMode',
      'promotionType',
      'popupFrequency',
    ];
    for (const f of fields) {
      if (body[f] !== undefined) ad[f] = String(body[f]).trim();
    }
    if (body.priority !== undefined) ad.priority = Number(body.priority) || 0;
    if (body.startDate !== undefined) {
      ad.startDate = body.startDate ? new Date(body.startDate) : null;
    }
    if (body.endDate !== undefined) {
      ad.endDate = body.endDate ? new Date(body.endDate) : null;
    }
    if (body.couponId !== undefined) ad.couponId = body.couponId || null;
    if (body.productId !== undefined) ad.productId = body.productId || null;
    if (body.categoryId !== undefined) ad.categoryId = body.categoryId || null;

    if (req.files?.desktopImage?.[0]) {
      const oldId = ad.desktopImagePublicId;
      const [up] = await uploadProductImages([req.files.desktopImage[0]], req);
      if (up) {
        ad.desktopImage = up.url;
        ad.desktopImagePublicId = up.public_id || '';
        if (oldId && oldId !== ad.desktopImagePublicId) {
          await deleteProductImage(oldId).catch(() => {});
        }
      }
    }
    if (req.files?.mobileImage?.[0]) {
      const oldId = ad.mobileImagePublicId;
      const [up] = await uploadProductImages([req.files.mobileImage[0]], req);
      if (up) {
        ad.mobileImage = up.url;
        ad.mobileImagePublicId = up.public_id || '';
        if (oldId && oldId !== ad.mobileImagePublicId) {
          await deleteProductImage(oldId).catch(() => {});
        }
      }
    }

    await ad.save();
    res.json({ ad });
  } catch (err) {
    next(err);
  }
};

const updateAdStatusAdmin = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['Draft', 'Scheduled', 'Active', 'Paused', 'Expired'].includes(status)) {
      res.status(400);
      return next(new Error('Invalid advertisement status'));
    }
    const ad = await Advertisement.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { new: true }
    );
    if (!ad) {
      res.status(404);
      return next(new Error('Advertisement not found'));
    }
    res.json({ ad });
  } catch (err) {
    next(err);
  }
};

const duplicateAdAdmin = async (req, res, next) => {
  try {
    const source = await Advertisement.findById(req.params.id).lean();
    if (!source) {
      res.status(404);
      return next(new Error('Advertisement not found'));
    }
    const copy = await Advertisement.create({
      title: `${source.title} (Copy)`,
      campaignName: source.campaignName,
      description: source.description,
      desktopImage: source.desktopImage,
      desktopImagePublicId: '',
      mobileImage: source.mobileImage,
      mobileImagePublicId: '',
      adType: source.adType,
      targetPage: source.targetPage,
      position: source.position,
      startDate: source.startDate,
      endDate: source.endDate,
      priority: source.priority,
      status: 'Draft',
      ctaText: source.ctaText,
      destinationUrl: source.destinationUrl,
      promotionType: source.promotionType,
      couponId: source.couponId,
      productId: source.productId,
      categoryId: source.categoryId,
      popupFrequency: source.popupFrequency,
      createdBy: req.user._id,
    });
    res.status(201).json({ ad: copy });
  } catch (err) {
    next(err);
  }
};

const deleteAdAdmin = async (req, res, next) => {
  try {
    const ad = await Advertisement.findById(req.params.id);
    if (!ad) {
      res.status(404);
      return next(new Error('Advertisement not found'));
    }
    if (ad.desktopImagePublicId) {
      await deleteProductImage(ad.desktopImagePublicId).catch(() => {});
    }
    if (ad.mobileImagePublicId) {
      await deleteProductImage(ad.mobileImagePublicId).catch(() => {});
    }
    await Promise.all([
      AdEvent.deleteMany({ adId: ad._id }).catch(() => {}),
      ad.deleteOne(),
    ]);
    res.json({ message: 'Advertisement deleted' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  computeEffectiveStatus,
  isAdCurrentlyEligible,
  getActiveAdsPublic,
  trackAdEventPublic,
  getAdsAdmin,
  createAdAdmin,
  updateAdAdmin,
  updateAdStatusAdmin,
  duplicateAdAdmin,
  deleteAdAdmin,
};
