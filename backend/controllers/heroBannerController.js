const mongoose = require('mongoose');
const HeroBanner = require('../models/HeroBanner');
const StoreSetting = require('../models/StoreSetting');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');

const DEFAULT_BANNERS = [
  {
    defaultKey: 'default-navratri-2026',
    isDefault: true,
    subtitle: 'Navratri & Wedding Collection 2026',
    title: 'Handcrafted Chaniya Cholis for Little',
    highlightedText: 'Festive Stars',
    description:
      'Designed by our family studio in Gujarat with authentic mirror work, Gamthi embroidery, and ultra-soft cotton lining so kids twirl comfortably from 1 to 12 years.',
    buttonText: 'Shop Navratri Collection',
    buttonUrl: '/shop?category=Navratri+Special',
    secondaryButtonText: 'Explore Wedding Wear',
    secondaryButtonUrl: '/shop?category=Wedding+%26+Festive',
    desktopImage: '/uploads/samples/coord-magenta-1.jpg',
    mobileImage: '/uploads/samples/coord-magenta-1.jpg',
    productImageBadge: 'Family Store Promise',
    productImageCaption: 'Cash on Delivery & WhatsApp Sizing Help',
    offerCard1Eyebrow: 'Pure Comfort',
    offerCard1Title: '100% Cotton Inner',
    offerCard1Body: 'Zero itch lining gentle on delicate skin for long Garba nights.',
    offerCard2Eyebrow: 'Age-Wise Fit',
    offerCard2Title: '1 to 12 Yrs',
    offerCard2Body: 'Adjustable drawstring waist & exact lehenga lengths in inches.',
    sortOrder: 1,
    isActive: true,
    autoplay: true,
  },
  {
    defaultKey: 'default-festive-combo',
    isDefault: true,
    subtitle: 'Limited Time Festive Offer',
    title: 'Festive Combo: Buy 2, Get Extra',
    highlightedText: '15% Off',
    description:
      'Use code SWARA15 at checkout. Free shipping across India on orders above ₹1,499.',
    buttonText: 'Shop Combo',
    buttonUrl: '/shop',
    secondaryButtonText: 'View All Offers',
    secondaryButtonUrl: '/shop?category=Wedding+%26+Festive',
    desktopImage: '/uploads/samples/coord-wine-1.jpg',
    mobileImage: '/uploads/samples/coord-wine-1.jpg',
    productImageBadge: 'Festive Celebration Deal',
    productImageCaption: 'Bundle & Save Across All Kids Ethnic Collections',
    offerCard1Eyebrow: 'Combo Savings',
    offerCard1Title: 'Extra 15% Off',
    offerCard1Body: 'Apply code SWARA15 on any 2 or more festive outfits at checkout.',
    offerCard2Eyebrow: 'Pan-India Delivery',
    offerCard2Title: 'Free Shipping',
    offerCard2Body: 'Complimentary doorstep delivery on all orders above ₹1,499.',
    sortOrder: 2,
    isActive: true,
    autoplay: true,
  },
  {
    defaultKey: 'default-sizing-help',
    isDefault: true,
    subtitle: 'Custom Fit & Sizing Help',
    title: 'Authentic Mirror Work for Every',
    highlightedText: 'Little Twirl',
    description:
      'Need help choosing the right length or age size? Chat directly with our family studio on WhatsApp.',
    buttonText: 'Explore Navratri',
    buttonUrl: '/shop?category=Navratri+Special',
    secondaryButtonText: 'WhatsApp Sizing Help',
    secondaryButtonUrl:
      'https://wa.me/919876543210?text=Namaste!%20I%20need%20help%20choosing%20the%20right%20size%20for%20a%20Kids%20Chaniya%20Choli.',
    desktopImage: '/uploads/samples/coord-floral-pink-1.jpg',
    mobileImage: '/uploads/samples/coord-floral-pink-1.jpg',
    productImageBadge: 'Personalised Sizing Care',
    productImageCaption: '1-on-1 Guidance Before Your Little One’s Big Day',
    offerCard1Eyebrow: 'Tailored Lengths',
    offerCard1Title: '18" to 37" Fit',
    offerCard1Body: 'Exact lehenga & blouse sizing guidance for every age group.',
    offerCard2Eyebrow: 'Direct Studio Help',
    offerCard2Title: 'WhatsApp Support',
    offerCard2Body: 'Instant photo previews and size recommendations from our team.',
    sortOrder: 3,
    isActive: true,
    autoplay: true,
  },
];

const ensureDefaultHeroBanners = async () => {
  const setting = await StoreSetting.findOne({ key: 'default' })
    .select('heroDefaultsMigrated')
    .lean();
  if (setting?.heroDefaultsMigrated) return;

  for (const item of DEFAULT_BANNERS) {
    const existing = await HeroBanner.findOne({
      $or: [{ defaultKey: item.defaultKey }, { title: item.title }],
    });
    if (existing) {
      if (!existing.isDefault || !existing.defaultKey) {
        existing.isDefault = true;
        existing.defaultKey = item.defaultKey;
        await existing.save().catch(() => {});
      }
    } else {
      await HeroBanner.create(item).catch(() => {});
    }
  }

  await StoreSetting.findOneAndUpdate(
    { key: 'default' },
    { $set: { heroDefaultsMigrated: true } },
    { upsert: true }
  ).catch(() => {});
};

const isValidBannerUrl = (url = '') => {
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
};

const toBool = (val, fallback = true) => {
  if (val === undefined || val === null || val === '') return fallback;
  return val === true || val === 'true';
};

const getPublicHeroBanners = async (req, res, next) => {
  try {
    await ensureDefaultHeroBanners();
    const now = new Date();
    const banners = await HeroBanner.find({
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ],
    })
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean();

    res.json({ banners });
  } catch (err) {
    next(err);
  }
};

const getAdminHeroBanners = async (req, res, next) => {
  try {
    await ensureDefaultHeroBanners();
    const banners = await HeroBanner.find()
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean();
    res.json({ banners });
  } catch (err) {
    next(err);
  }
};

const createHeroBannerAdmin = async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.title || !String(body.title).trim()) {
      res.status(400);
      return next(new Error('Main heading (title) is required'));
    }
    if (!isValidBannerUrl(body.buttonUrl) || !isValidBannerUrl(body.secondaryButtonUrl)) {
      res.status(400);
      return next(new Error('Button URL must start with / or http(s)://'));
    }

    const parsedStart = body.startDate ? new Date(body.startDate) : null;
    const parsedEnd = body.endDate ? new Date(body.endDate) : null;
    if (parsedStart && parsedEnd && parsedStart > parsedEnd) {
      res.status(400);
      return next(new Error('End date must be after start date'));
    }

    let finalDesktopImg = String(body.desktopImage || '').trim();
    let desktopPublicId = '';
    let finalMobileImg = String(body.mobileImage || '').trim();
    let mobilePublicId = '';

    if (req.files?.desktopImage?.[0]) {
      const [uploaded] = await uploadProductImages([req.files.desktopImage[0]], req);
      if (uploaded) {
        finalDesktopImg = uploaded.url;
        desktopPublicId = uploaded.public_id || '';
      }
    }
    if (req.files?.mobileImage?.[0]) {
      const [uploaded] = await uploadProductImages([req.files.mobileImage[0]], req);
      if (uploaded) {
        finalMobileImg = uploaded.url;
        mobilePublicId = uploaded.public_id || '';
      }
    }

    const numericOpacity =
      body.overlayOpacity !== undefined && body.overlayOpacity !== ''
        ? Math.min(1, Math.max(0, Number(body.overlayOpacity)))
        : 0.25;

    const banner = await HeroBanner.create({
      title: String(body.title).trim(),
      highlightedText: String(body.highlightedText || '').trim(),
      subtitle: String(body.subtitle || '').trim(),
      description: String(body.description || '').trim(),
      buttonText: String(body.buttonText || 'Shop Now').trim(),
      buttonUrl: String(body.buttonUrl || '/shop').trim(),
      secondaryButtonText: String(body.secondaryButtonText || '').trim(),
      secondaryButtonUrl: String(body.secondaryButtonUrl || '').trim(),
      desktopImage: finalDesktopImg,
      desktopImagePublicId: desktopPublicId,
      mobileImage: finalMobileImg,
      mobileImagePublicId: mobilePublicId,
      productImageBadge: String(body.productImageBadge || '').trim(),
      productImageCaption: String(body.productImageCaption || '').trim(),
      offerCard1Eyebrow: String(body.offerCard1Eyebrow || '').trim(),
      offerCard1Title: String(body.offerCard1Title || '').trim(),
      offerCard1Body: String(body.offerCard1Body || '').trim(),
      offerCard2Eyebrow: String(body.offerCard2Eyebrow || '').trim(),
      offerCard2Title: String(body.offerCard2Title || '').trim(),
      offerCard2Body: String(body.offerCard2Body || '').trim(),
      headingColor: String(body.headingColor || '#FFFBEB').trim(),
      subtitleColor: String(body.subtitleColor || '#FDE68A').trim(),
      descriptionColor: String(body.descriptionColor || '#FEF3C7').trim(),
      accentColor: String(body.accentColor || '#FCD34D').trim(),
      bgColor: String(body.bgColor || '#8B1E3F').trim(),
      textAlign: ['left', 'center', 'right'].includes(body.textAlign) ? body.textAlign : 'left',
      verticalPosition: ['top', 'center', 'bottom'].includes(body.verticalPosition)
        ? body.verticalPosition
        : 'center',
      imagePosition: ['center', 'top', 'bottom'].includes(body.imagePosition)
        ? body.imagePosition
        : 'center',
      overlayColor: String(body.overlayColor || '#4A0E20').trim(),
      overlayOpacity: Number.isNaN(numericOpacity) ? 0.25 : numericOpacity,
      autoplay: toBool(body.autoplay, true),
      isActive: toBool(body.isActive, true),
      sortOrder: Number(body.sortOrder) || 0,
      startDate: parsedStart,
      endDate: parsedEnd,
    });

    res.status(201).json(banner);
  } catch (err) {
    next(err);
  }
};

const updateHeroBannerAdmin = async (req, res, next) => {
  try {
    const banner = await HeroBanner.findById(req.params.id);
    if (!banner) {
      res.status(404);
      return next(new Error('Hero banner not found'));
    }

    const body = req.body || {};
    if (body.title !== undefined) {
      if (!String(body.title).trim()) {
        res.status(400);
        return next(new Error('Main heading (title) is required'));
      }
      banner.title = String(body.title).trim();
    }
    if (body.buttonUrl !== undefined && !isValidBannerUrl(body.buttonUrl)) {
      res.status(400);
      return next(new Error('Button URL must start with / or http(s)://'));
    }
    if (body.secondaryButtonUrl !== undefined && !isValidBannerUrl(body.secondaryButtonUrl)) {
      res.status(400);
      return next(new Error('Secondary button URL must start with / or http(s)://'));
    }

    const stringFields = [
      'highlightedText',
      'subtitle',
      'description',
      'buttonText',
      'buttonUrl',
      'secondaryButtonText',
      'secondaryButtonUrl',
      'productImageBadge',
      'productImageCaption',
      'offerCard1Eyebrow',
      'offerCard1Title',
      'offerCard1Body',
      'offerCard2Eyebrow',
      'offerCard2Title',
      'offerCard2Body',
      'headingColor',
      'subtitleColor',
      'descriptionColor',
      'accentColor',
      'bgColor',
      'overlayColor',
    ];
    for (const f of stringFields) {
      if (body[f] !== undefined) banner[f] = String(body[f]).trim();
    }

    if (['left', 'center', 'right'].includes(body.textAlign)) banner.textAlign = body.textAlign;
    if (['top', 'center', 'bottom'].includes(body.verticalPosition)) {
      banner.verticalPosition = body.verticalPosition;
    }
    if (['center', 'top', 'bottom'].includes(body.imagePosition)) {
      banner.imagePosition = body.imagePosition;
    }
    if (body.overlayOpacity !== undefined && body.overlayOpacity !== '') {
      const n = Math.min(1, Math.max(0, Number(body.overlayOpacity)));
      if (!Number.isNaN(n)) banner.overlayOpacity = n;
    }
    if (body.autoplay !== undefined) banner.autoplay = toBool(body.autoplay, true);
    if (body.isActive !== undefined) banner.isActive = toBool(body.isActive, true);
    if (body.sortOrder !== undefined) banner.sortOrder = Number(body.sortOrder) || 0;
    if (body.startDate !== undefined) banner.startDate = body.startDate ? new Date(body.startDate) : null;
    if (body.endDate !== undefined) banner.endDate = body.endDate ? new Date(body.endDate) : null;

    if (banner.startDate && banner.endDate && banner.startDate > banner.endDate) {
      res.status(400);
      return next(new Error('End date must be after start date'));
    }

    const oldDesktopId = banner.desktopImagePublicId;
    const oldMobileId = banner.mobileImagePublicId;
    let delDesktop = false;
    let delMobile = false;

    if (req.files?.desktopImage?.[0]) {
      const [uploaded] = await uploadProductImages([req.files.desktopImage[0]], req);
      if (uploaded) {
        banner.desktopImage = uploaded.url;
        banner.desktopImagePublicId = uploaded.public_id || '';
        delDesktop = Boolean(oldDesktopId && oldDesktopId !== banner.desktopImagePublicId);
      }
    } else if (body.desktopImage !== undefined) {
      banner.desktopImage = String(body.desktopImage).trim();
    }

    if (req.files?.mobileImage?.[0]) {
      const [uploaded] = await uploadProductImages([req.files.mobileImage[0]], req);
      if (uploaded) {
        banner.mobileImage = uploaded.url;
        banner.mobileImagePublicId = uploaded.public_id || '';
        delMobile = Boolean(oldMobileId && oldMobileId !== banner.mobileImagePublicId);
      }
    } else if (body.mobileImage !== undefined) {
      banner.mobileImage = String(body.mobileImage).trim();
    }

    await banner.save();

    if (delDesktop && oldDesktopId) {
      await deleteProductImage(oldDesktopId).catch(() => {});
    }
    if (delMobile && oldMobileId) {
      await deleteProductImage(oldMobileId).catch(() => {});
    }

    res.json(banner);
  } catch (err) {
    next(err);
  }
};

const duplicateHeroBannerAdmin = async (req, res, next) => {
  try {
    const source = await HeroBanner.findById(req.params.id).lean();
    if (!source) {
      res.status(404);
      return next(new Error('Hero banner not found'));
    }
    const { _id, createdAt, updatedAt, __v, desktopImagePublicId, mobileImagePublicId, isDefault, defaultKey, ...rest } = source;
    const copy = await HeroBanner.create({
      ...rest,
      isDefault: false,
      defaultKey: '',
      title: `${source.title} (Copy)`,
      sortOrder: (source.sortOrder || 0) + 1,
    });
    res.status(201).json(copy);
  } catch (err) {
    next(err);
  }
};

const reorderHeroBannersAdmin = async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const ops = items
      .filter((i) => mongoose.Types.ObjectId.isValid(i?.id))
      .map((i) => ({
        updateOne: {
          filter: { _id: i.id },
          update: { $set: { sortOrder: Number(i.sortOrder) || 0 } },
        },
      }));
    if (ops.length > 0) {
      await HeroBanner.bulkWrite(ops);
    }
    const banners = await HeroBanner.find().sort({ sortOrder: 1, createdAt: -1 }).lean();
    res.json({ banners });
  } catch (err) {
    next(err);
  }
};

const deleteHeroBannerAdmin = async (req, res, next) => {
  try {
    const banner = await HeroBanner.findById(req.params.id);
    if (!banner) {
      res.status(404);
      return next(new Error('Hero banner not found'));
    }
    if (banner.desktopImagePublicId) {
      await deleteProductImage(banner.desktopImagePublicId).catch(() => {});
    }
    if (banner.mobileImagePublicId) {
      await deleteProductImage(banner.mobileImagePublicId).catch(() => {});
    }
    await banner.deleteOne();
    res.json({ message: 'Hero banner deleted' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicHeroBanners,
  getAdminHeroBanners,
  createHeroBannerAdmin,
  updateHeroBannerAdmin,
  duplicateHeroBannerAdmin,
  reorderHeroBannersAdmin,
  deleteHeroBannerAdmin,
};
