const TermsPolicy = require('../models/TermsPolicy');
const User = require('../models/User');
const { DEFAULT_TERMS_SECTIONS } = require('../utils/defaultTerms');

const slugifySection = (title, index) => {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `section-${index + 1}`;
};

const normalizeSections = (sections) => {
  if (!Array.isArray(sections) || sections.length === 0) {
    throw new Error('At least one Terms & Conditions section is required');
  }
  return sections.map((sec, idx) => {
    const title = String(sec.title || '').trim();
    const content = String(sec.content || '').trim();
    if (!title || !content) {
      throw new Error(`Section ${idx + 1} must have both a title and content`);
    }
    return {
      sectionNumber: idx + 1,
      slug: sec.slug ? String(sec.slug).trim() : slugifySection(title, idx),
      title,
      content,
    };
  });
};

const ensureDefaultPublishedTerms = async () => {
  let published = await TermsPolicy.findOne({ isPublished: true }).sort({
    versionNumber: -1,
  });
  if (published) return published;

  const existingAny = await TermsPolicy.findOne().sort({ versionNumber: -1 });
  if (existingAny) {
    existingAny.isPublished = true;
    existingAny.status = 'published';
    existingAny.lastUpdated = new Date();
    await existingAny.save();
    return existingAny;
  }

  published = await TermsPolicy.create({
    version: '1.0',
    versionNumber: 1,
    title: 'Swara Ethnics – Terms & Conditions',
    effectiveDate: new Date(),
    lastUpdated: new Date(),
    status: 'published',
    isPublished: true,
    sections: DEFAULT_TERMS_SECTIONS,
  });
  return published;
};

const getPublishedTerms = async (req, res, next) => {
  try {
    const policy = await ensureDefaultPublishedTerms();
    res.json({ policy });
  } catch (err) {
    next(err);
  }
};

const getAllTermsAdmin = async (req, res, next) => {
  try {
    await ensureDefaultPublishedTerms();
    const policies = await TermsPolicy.find()
      .sort({ versionNumber: -1, createdAt: -1 })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .lean();
    res.json({ policies });
  } catch (err) {
    next(err);
  }
};

const createTermsAdmin = async (req, res, next) => {
  try {
    const { title, version, sections, publishNow } = req.body;
    const normalizedSections = normalizeSections(sections);

    const latest = await TermsPolicy.findOne().sort({ versionNumber: -1 }).lean();
    const nextVersionNumber = (latest?.versionNumber || 0) + 1;
    const cleanVersion = String(version || `${nextVersionNumber}.0`).trim();

    if (publishNow) {
      await TermsPolicy.updateMany(
        { isPublished: true },
        { $set: { isPublished: false, status: 'archived' } }
      );
    }

    const policy = await TermsPolicy.create({
      version: cleanVersion,
      versionNumber: nextVersionNumber,
      title: String(title || 'Swara Ethnics – Terms & Conditions').trim(),
      effectiveDate: new Date(),
      lastUpdated: new Date(),
      status: publishNow ? 'published' : 'draft',
      isPublished: Boolean(publishNow),
      sections: normalizedSections,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    res.status(201).json({ policy });
  } catch (err) {
    if (err.message && /section/i.test(err.message)) {
      res.status(400);
    }
    next(err);
  }
};

const updateTermsAdmin = async (req, res, next) => {
  try {
    const policy = await TermsPolicy.findById(req.params.id);
    if (!policy) {
      res.status(404);
      return next(new Error('Terms policy version not found'));
    }

    const { title, version, sections, publishNow } = req.body;
    if (title !== undefined) {
      if (!String(title).trim()) {
        res.status(400);
        return next(new Error('Policy title cannot be empty'));
      }
      policy.title = String(title).trim();
    }
    if (version !== undefined) {
      if (!String(version).trim()) {
        res.status(400);
        return next(new Error('Version label cannot be empty'));
      }
      policy.version = String(version).trim();
    }
    if (sections !== undefined) {
      policy.sections = normalizeSections(sections);
    }

    policy.lastUpdated = new Date();
    policy.updatedBy = req.user._id;

    if (publishNow === true) {
      await TermsPolicy.updateMany(
        { _id: { $ne: policy._id }, isPublished: true },
        { $set: { isPublished: false, status: 'archived' } }
      );
      policy.isPublished = true;
      policy.status = 'published';
      policy.effectiveDate = policy.effectiveDate || new Date();
    }

    await policy.save();
    res.json({ policy });
  } catch (err) {
    if (err.message && /section/i.test(err.message)) {
      res.status(400);
    }
    next(err);
  }
};

const publishTermsAdmin = async (req, res, next) => {
  try {
    const policy = await TermsPolicy.findById(req.params.id);
    if (!policy) {
      res.status(404);
      return next(new Error('Terms policy version not found'));
    }

    await TermsPolicy.updateMany(
      { _id: { $ne: policy._id }, isPublished: true },
      { $set: { isPublished: false, status: 'archived' } }
    );

    policy.isPublished = true;
    policy.status = 'published';
    policy.lastUpdated = new Date();
    policy.updatedBy = req.user._id;
    await policy.save();

    res.json({ policy });
  } catch (err) {
    next(err);
  }
};

const deleteTermsAdmin = async (req, res, next) => {
  try {
    const policy = await TermsPolicy.findById(req.params.id);
    if (!policy) {
      res.status(404);
      return next(new Error('Terms policy version not found'));
    }
    if (policy.isPublished) {
      res.status(400);
      return next(new Error('Cannot delete the currently published Terms & Conditions version'));
    }
    await policy.deleteOne();
    res.json({ message: 'Policy version deleted' });
  } catch (err) {
    next(err);
  }
};

const acceptPublishedTerms = async (req, res, next) => {
  try {
    const policy = await ensureDefaultPublishedTerms();
    const acceptance = {
      accepted: true,
      version: policy.version,
      policyId: policy._id,
      acceptedAt: new Date(),
    };
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { termsAcceptance: acceptance } },
      { new: true }
    );
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }
    res.json({
      termsAcceptance: user.termsAcceptance,
      message: `Terms & Conditions v${policy.version} accepted`,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  ensureDefaultPublishedTerms,
  getPublishedTerms,
  acceptPublishedTerms,
  getAllTermsAdmin,
  createTermsAdmin,
  updateTermsAdmin,
  publishTermsAdmin,
  deleteTermsAdmin,
};
