const mongoose = require('mongoose');
const Coupon = require('../models/Coupon');
const {
  CouponSliderConfig,
  DEFAULT_SLIDER_SETTINGS,
} = require('../models/CouponSliderConfig');
const { uploadProductImages } = require('../middleware/uploadMiddleware');

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const sanitizeHexColor = (val, fallback) => {
  const s = String(val || '').trim();
  return HEX_COLOR_RE.test(s) ? s : fallback;
};

const sanitizeSettingsInput = (input = {}, base = DEFAULT_SLIDER_SETTINGS) => {
  const startDate = input.startDate ? new Date(input.startDate) : null;
  const endDate = input.endDate ? new Date(input.endDate) : null;

  if (startDate && Number.isNaN(startDate.getTime())) {
    throw new Error('Invalid campaign start date');
  }
  if (endDate && Number.isNaN(endDate.getTime())) {
    throw new Error('Invalid campaign end date');
  }
  if (startDate && endDate && endDate < startDate) {
    throw new Error('Campaign end date cannot be earlier than start date');
  }

  const selectedCouponId =
    input.selectedCouponId && mongoose.Types.ObjectId.isValid(input.selectedCouponId)
      ? input.selectedCouponId
      : null;

  return {
    enabled:
      input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    tabLabel:
      input.tabLabel !== undefined
        ? String(input.tabLabel).trim() || DEFAULT_SLIDER_SETTINGS.tabLabel
        : base.tabLabel,
    campaignTitle:
      input.campaignTitle !== undefined
        ? String(input.campaignTitle).trim() || DEFAULT_SLIDER_SETTINGS.campaignTitle
        : base.campaignTitle,
    campaignSubtitle:
      input.campaignSubtitle !== undefined
        ? String(input.campaignSubtitle).trim()
        : base.campaignSubtitle,
    yearLabel:
      input.yearLabel !== undefined ? String(input.yearLabel).trim() : base.yearLabel,
    promotionalHeading:
      input.promotionalHeading !== undefined
        ? String(input.promotionalHeading).trim()
        : base.promotionalHeading,
    promotionalText:
      input.promotionalText !== undefined
        ? String(input.promotionalText).trim()
        : base.promotionalText,
    ctaButtonText:
      input.ctaButtonText !== undefined
        ? String(input.ctaButtonText).trim() || DEFAULT_SLIDER_SETTINGS.ctaButtonText
        : base.ctaButtonText,
    ctaButtonUrl:
      input.ctaButtonUrl !== undefined
        ? String(input.ctaButtonUrl).trim() || '/shop'
        : base.ctaButtonUrl,
    selectedCouponId,
    giftBoxImage:
      input.giftBoxImage !== undefined
        ? String(input.giftBoxImage).trim()
        : base.giftBoxImage || '',
    giftBoxImagePublicId:
      input.giftBoxImagePublicId !== undefined
        ? String(input.giftBoxImagePublicId).trim()
        : base.giftBoxImagePublicId || '',
    promoImage:
      input.promoImage !== undefined
        ? String(input.promoImage).trim()
        : base.promoImage || '',
    promoImagePublicId:
      input.promoImagePublicId !== undefined
        ? String(input.promoImagePublicId).trim()
        : base.promoImagePublicId || '',
    backgroundImage:
      input.backgroundImage !== undefined
        ? String(input.backgroundImage).trim()
        : base.backgroundImage || '',
    backgroundImagePublicId:
      input.backgroundImagePublicId !== undefined
        ? String(input.backgroundImagePublicId).trim()
        : base.backgroundImagePublicId || '',
    backgroundColor: sanitizeHexColor(
      input.backgroundColor,
      base.backgroundColor || DEFAULT_SLIDER_SETTINGS.backgroundColor
    ),
    backgroundSecondaryColor: sanitizeHexColor(
      input.backgroundSecondaryColor,
      base.backgroundSecondaryColor || DEFAULT_SLIDER_SETTINGS.backgroundSecondaryColor
    ),
    goldBorderColor: sanitizeHexColor(
      input.goldBorderColor,
      base.goldBorderColor || DEFAULT_SLIDER_SETTINGS.goldBorderColor
    ),
    accentPinkColor: sanitizeHexColor(
      input.accentPinkColor,
      base.accentPinkColor || DEFAULT_SLIDER_SETTINGS.accentPinkColor
    ),
    glassmorphismEnabled:
      input.glassmorphismEnabled !== undefined
        ? Boolean(input.glassmorphismEnabled)
        : Boolean(base.glassmorphismEnabled),
    glassBlurPx: Math.min(
      36,
      Math.max(0, Number(input.glassBlurPx ?? base.glassBlurPx ?? 18) || 0)
    ),
    animationType: ['gift-fireworks', 'sparkle-glow', 'minimal-fade'].includes(
      input.animationType
    )
      ? input.animationType
      : base.animationType || 'gift-fireworks',
    animationIntensity: ['grand', 'medium', 'subtle'].includes(input.animationIntensity)
      ? input.animationIntensity
      : base.animationIntensity || 'grand',
    position: ['right', 'left'].includes(input.position)
      ? input.position
      : base.position || 'right',
    showOnDesktop:
      input.showOnDesktop !== undefined
        ? Boolean(input.showOnDesktop)
        : Boolean(base.showOnDesktop),
    showOnMobile:
      input.showOnMobile !== undefined
        ? Boolean(input.showOnMobile)
        : Boolean(base.showOnMobile),
    startDate: input.startDate !== undefined ? startDate : base.startDate || null,
    endDate: input.endDate !== undefined ? endDate : base.endDate || null,
  };
};

const getOrCreateConfig = async () => {
  let config = await CouponSliderConfig.findOne({ key: 'default' });
  if (!config) {
    config = await CouponSliderConfig.create({
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS },
      published: { ...DEFAULT_SLIDER_SETTINGS },
      hasUnpublishedChanges: false,
      versions: [],
    });
  }
  return config;
};

const isCampaignWithinSchedule = (settings, now = new Date()) => {
  if (!settings || settings.enabled === false) return false;
  if (settings.startDate && now < new Date(settings.startDate)) return false;
  if (settings.endDate && now > new Date(settings.endDate)) return false;
  return true;
};

const isCouponCurrentlyUsable = (coupon, now = new Date()) => {
  if (!coupon || !coupon.isActive) return false;
  if (coupon.startDate && now < new Date(coupon.startDate)) return false;
  if (coupon.expiryDate && now > new Date(coupon.expiryDate)) return false;
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) return false;
  return true;
};

const getPublicCouponSlider = async (req, res, next) => {
  try {
    const configDoc = await CouponSliderConfig.findOne({ key: 'default' }).lean();
    const published = configDoc?.published || { ...DEFAULT_SLIDER_SETTINGS };
    const now = new Date();

    if (!isCampaignWithinSchedule(published, now)) {
      return res.json({ active: false, config: null, selectedCoupon: null });
    }

    let selectedCoupon = null;
    if (published.selectedCouponId) {
      const candidate = await Coupon.findById(published.selectedCouponId)
        .select(
          'code title discountType discountValue minPurchaseAmount maxDiscountAmount startDate expiryDate usageLimit usedCount isActive'
        )
        .lean();
      if (isCouponCurrentlyUsable(candidate, now)) {
        const { usageLimit, usedCount, ...safeCoupon } = candidate;
        selectedCoupon = safeCoupon;
      }
    }

    res.json({
      active: true,
      config: published,
      selectedCoupon,
    });
  } catch (err) {
    next(err);
  }
};

const getAdminCouponSlider = async (req, res, next) => {
  try {
    const [config, coupons] = await Promise.all([
      getOrCreateConfig(),
      Coupon.find()
        .select(
          'code title discountType discountValue minPurchaseAmount maxDiscountAmount startDate expiryDate usageLimit usedCount isActive'
        )
        .sort({ isActive: -1, createdAt: -1 })
        .lean(),
    ]);

    res.json({ config, coupons });
  } catch (err) {
    next(err);
  }
};

const saveCouponSliderDraft = async (req, res, next) => {
  try {
    const config = await getOrCreateConfig();
    const nextDraft = sanitizeSettingsInput(req.body, config.draft || DEFAULT_SLIDER_SETTINGS);

    if (nextDraft.selectedCouponId) {
      const couponExists = await Coupon.exists({ _id: nextDraft.selectedCouponId });
      if (!couponExists) {
        res.status(400);
        return next(new Error('Selected coupon does not exist'));
      }
    }

    config.draft = nextDraft;
    config.hasUnpublishedChanges = true;
    config.lastUpdatedBy = {
      userId: req.user?._id || null,
      name: req.user?.name || 'Admin',
      email: req.user?.email || '',
    };

    await config.save();
    res.json({ message: 'Draft saved', config });
  } catch (err) {
    res.status(400);
    next(err);
  }
};

const publishCouponSlider = async (req, res, next) => {
  try {
    const config = await getOrCreateConfig();
    const sourceSettings =
      req.body && Object.keys(req.body).length > 0
        ? sanitizeSettingsInput(req.body, config.draft || DEFAULT_SLIDER_SETTINGS)
        : sanitizeSettingsInput(config.draft || DEFAULT_SLIDER_SETTINGS, DEFAULT_SLIDER_SETTINGS);

    if (sourceSettings.selectedCouponId) {
      const couponExists = await Coupon.exists({ _id: sourceSettings.selectedCouponId });
      if (!couponExists) {
        res.status(400);
        return next(new Error('Selected coupon does not exist'));
      }
    }

    const adminInfo = {
      userId: req.user?._id || null,
      name: req.user?.name || 'Admin',
      email: req.user?.email || '',
    };

    const nextVersionNumber =
      (config.versions || []).reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;

    config.draft = sourceSettings;
    config.published = sourceSettings;
    config.hasUnpublishedChanges = false;
    config.lastUpdatedBy = adminInfo;
    config.versions.unshift({
      versionNumber: nextVersionNumber,
      settings: sourceSettings,
      publishedAt: new Date(),
      publishedBy: adminInfo,
      note: req.body?.note ? String(req.body.note).trim() : `Published v${nextVersionNumber}`,
    });
    if (config.versions.length > 25) {
      config.versions = config.versions.slice(0, 25);
    }

    await config.save();
    res.json({
      message: `Published v${nextVersionNumber} live to homepage`,
      config,
    });
  } catch (err) {
    res.status(400);
    next(err);
  }
};

const cancelCouponSliderDraft = async (req, res, next) => {
  try {
    const config = await getOrCreateConfig();
    config.draft = config.published ? { ...config.published.toObject?.() || config.published } : { ...DEFAULT_SLIDER_SETTINGS };
    config.hasUnpublishedChanges = false;
    await config.save();
    res.json({ message: 'Draft changes discarded', config });
  } catch (err) {
    next(err);
  }
};

const restoreCouponSliderVersion = async (req, res, next) => {
  try {
    const config = await getOrCreateConfig();
    const target = (config.versions || []).find(
      (v) => String(v._id) === String(req.params.versionId)
    );
    if (!target) {
      res.status(404);
      return next(new Error('Version not found'));
    }

    const restoredSettings = sanitizeSettingsInput(
      target.settings.toObject ? target.settings.toObject() : target.settings,
      DEFAULT_SLIDER_SETTINGS
    );
    const adminInfo = {
      userId: req.user?._id || null,
      name: req.user?.name || 'Admin',
      email: req.user?.email || '',
    };
    const nextVersionNumber =
      (config.versions || []).reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;

    config.draft = restoredSettings;
    config.published = restoredSettings;
    config.hasUnpublishedChanges = false;
    config.lastUpdatedBy = adminInfo;
    config.versions.unshift({
      versionNumber: nextVersionNumber,
      settings: restoredSettings,
      publishedAt: new Date(),
      publishedBy: adminInfo,
      note: `Restored from v${target.versionNumber}`,
    });
    if (config.versions.length > 25) {
      config.versions = config.versions.slice(0, 25);
    }

    await config.save();
    res.json({
      message: `Restored v${target.versionNumber} as v${nextVersionNumber}`,
      config,
    });
  } catch (err) {
    next(err);
  }
};

const uploadCouponSliderImage = async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400);
      return next(new Error('Please select an image file'));
    }
    const [uploaded] = await uploadProductImages([req.file], req);
    if (!uploaded) {
      res.status(500);
      return next(new Error('Image upload failed'));
    }
    res.json({
      url: uploaded.url,
      public_id: uploaded.public_id || '',
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicCouponSlider,
  getAdminCouponSlider,
  saveCouponSliderDraft,
  publishCouponSlider,
  cancelCouponSliderDraft,
  restoreCouponSliderVersion,
  uploadCouponSliderImage,
  isCampaignWithinSchedule,
};
