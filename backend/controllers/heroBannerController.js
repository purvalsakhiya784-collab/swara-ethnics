const mongoose = require('mongoose');
const HeroBanner = require('../models/HeroBanner');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');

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
    const {
      title,
      subtitle,
      description,
      buttonText,
      buttonUrl,
      secondaryButtonText,
      secondaryButtonUrl,
      desktopImage,
      mobileImage,
      headingColor,
      subtitleColor,
      descriptionColor,
      textAlign,
      verticalPosition,
      overlayColor,
      overlayOpacity,
      autoplay,
      isActive,
      sortOrder,
      startDate,
      endDate,
    } = req.body;

    if (!title || !String(title).trim()) {
      res.status(400);
      return next(new Error('Main heading (title) is required'));
    }
    if (!isValidBannerUrl(buttonUrl) || !isValidBannerUrl(secondaryButtonUrl)) {
      res.status(400);
      return next(new Error('Button URL must start with / or http(s)://'));
    }

    const parsedStart = startDate ? new Date(startDate) : null;
    const parsedEnd = endDate ? new Date(endDate) : null;
    if (parsedStart && parsedEnd && parsedStart > parsedEnd) {
      res.status(400);
      return next(new Error('End date must be after start date'));
    }

    let finalDesktopImg = String(desktopImage || '').trim();
    let desktopPublicId = '';
    let finalMobileImg = String(mobileImage || '').trim();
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
      overlayOpacity !== undefined && overlayOpacity !== ''
        ? Math.min(1, Math.max(0, Number(overlayOpacity)))
        : 0.65;

    const banner = await HeroBanner.create({
      title: String(title).trim(),
      subtitle: String(subtitle || '').trim(),
      description: String(description || '').trim(),
      buttonText: String(buttonText || 'Shop Now').trim(),
      buttonUrl: String(buttonUrl || '/shop').trim(),
      secondaryButtonText: String(secondaryButtonText || '').trim(),
      secondaryButtonUrl: String(secondaryButtonUrl || '').trim(),
      desktopImage: finalDesktopImg,
      desktopImagePublicId: desktopPublicId,
      mobileImage: finalMobileImg,
      mobileImagePublicId: mobilePublicId,
      headingColor: String(headingColor || '#FFFBEB').trim(),
      subtitleColor: String(subtitleColor || '#FDE68A').trim(),
      descriptionColor: String(descriptionColor || '#FEF3C7').trim(),
      textAlign: ['left', 'center', 'right'].includes(textAlign) ? textAlign : 'left',
      verticalPosition: ['top', 'center', 'bottom'].includes(verticalPosition)
        ? verticalPosition
        : 'center',
      overlayColor: String(overlayColor || '#4A0E20').trim(),
      overlayOpacity: Number.isNaN(numericOpacity) ? 0.65 : numericOpacity,
      autoplay: toBool(autoplay, true),
      isActive: toBool(isActive, true),
      sortOrder: Number(sortOrder) || 0,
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

    const {
      title,
      subtitle,
      description,
      buttonText,
      buttonUrl,
      secondaryButtonText,
      secondaryButtonUrl,
      desktopImage,
      mobileImage,
      headingColor,
      subtitleColor,
      descriptionColor,
      textAlign,
      verticalPosition,
      overlayColor,
      overlayOpacity,
      autoplay,
      isActive,
      sortOrder,
      startDate,
      endDate,
    } = req.body;

    if (title !== undefined) {
      if (!String(title).trim()) {
        res.status(400);
        return next(new Error('Main heading (title) is required'));
      }
      banner.title = String(title).trim();
    }
    if (buttonUrl !== undefined && !isValidBannerUrl(buttonUrl)) {
      res.status(400);
      return next(new Error('Button URL must start with / or http(s)://'));
    }
    if (secondaryButtonUrl !== undefined && !isValidBannerUrl(secondaryButtonUrl)) {
      res.status(400);
      return next(new Error('Secondary button URL must start with / or http(s)://'));
    }

    if (subtitle !== undefined) banner.subtitle = String(subtitle).trim();
    if (description !== undefined) banner.description = String(description).trim();
    if (buttonText !== undefined) banner.buttonText = String(buttonText).trim();
    if (buttonUrl !== undefined) banner.buttonUrl = String(buttonUrl).trim();
    if (secondaryButtonText !== undefined) {
      banner.secondaryButtonText = String(secondaryButtonText).trim();
    }
    if (secondaryButtonUrl !== undefined) {
      banner.secondaryButtonUrl = String(secondaryButtonUrl).trim();
    }
    if (headingColor !== undefined) banner.headingColor = String(headingColor).trim();
    if (subtitleColor !== undefined) banner.subtitleColor = String(subtitleColor).trim();
    if (descriptionColor !== undefined) banner.descriptionColor = String(descriptionColor).trim();
    if (['left', 'center', 'right'].includes(textAlign)) banner.textAlign = textAlign;
    if (['top', 'center', 'bottom'].includes(verticalPosition)) {
      banner.verticalPosition = verticalPosition;
    }
    if (overlayColor !== undefined) banner.overlayColor = String(overlayColor).trim();
    if (overlayOpacity !== undefined && overlayOpacity !== '') {
      const n = Math.min(1, Math.max(0, Number(overlayOpacity)));
      if (!Number.isNaN(n)) banner.overlayOpacity = n;
    }
    if (autoplay !== undefined) banner.autoplay = toBool(autoplay, true);
    if (isActive !== undefined) banner.isActive = toBool(isActive, true);
    if (sortOrder !== undefined) banner.sortOrder = Number(sortOrder) || 0;
    if (startDate !== undefined) banner.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) banner.endDate = endDate ? new Date(endDate) : null;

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
    } else if (desktopImage !== undefined) {
      banner.desktopImage = String(desktopImage).trim();
    }

    if (req.files?.mobileImage?.[0]) {
      const [uploaded] = await uploadProductImages([req.files.mobileImage[0]], req);
      if (uploaded) {
        banner.mobileImage = uploaded.url;
        banner.mobileImagePublicId = uploaded.public_id || '';
        delMobile = Boolean(oldMobileId && oldMobileId !== banner.mobileImagePublicId);
      }
    } else if (mobileImage !== undefined) {
      banner.mobileImage = String(mobileImage).trim();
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
  reorderHeroBannersAdmin,
  deleteHeroBannerAdmin,
};
