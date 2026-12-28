const TermsPolicy = require('../models/TermsPolicy');
const TermsAcceptance = require('../models/TermsAcceptance');
const User = require('../models/User');
const {
  createCustomerNotification,
  notifyActiveCustomers,
} = require('../utils/customerNotifications');
const { DEFAULT_TERMS_SECTIONS } = require('../utils/defaultTerms');
const { emitToAdmins } = require('../socket');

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

    notifyActiveCustomers({
      title: `Updated Terms & Conditions (v${policy.version})`,
      message: `We have updated our store Terms & Conditions to v${policy.version}. Please review and accept to continue shopping.`,
      category: 'Account',
      actionUrl: '/terms-and-conditions',
      actionLabel: 'Review Terms',
      eventKeyPrefix: `cust:terms-published:${policy.version}`,
    }).catch(() => {});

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
    const now = new Date();
    const ip = String(req.ip || '').slice(0, 64);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);

    if (req.user) {
      const acceptance = {
        accepted: true,
        version: policy.version,
        policyId: policy._id,
        acceptedAt: now,
      };
      const user = await User.findByIdAndUpdate(
        req.user._id,
        {
          $set: {
            termsAccepted: true,
            termsAcceptedAt: now,
            termsVersion: policy.version,
            termsAcceptance: acceptance,
          },
        },
        { new: true }
      );
      if (!user) {
        res.status(404);
        return next(new Error('User not found'));
      }

      await TermsAcceptance.findOneAndUpdate(
        { actorType: 'customer', userId: user._id, version: policy.version },
        {
          $setOnInsert: {
            actorType: 'customer',
            userId: user._id,
            policyId: policy._id,
            version: policy.version,
            acceptedAt: now,
            ip,
            userAgent,
          },
        },
        { upsert: true, new: true }
      ).catch(() => {});

      emitToAdmins('admin:customerUpdated', {
        userId: String(user._id),
        termsVersion: policy.version,
        termsAcceptedAt: now,
      });

      createCustomerNotification({
        customerId: user._id,
        title: `Terms & Conditions Accepted (v${policy.version})`,
        message: `Thank you for accepting Swara Ethnics Terms & Conditions (v${policy.version}).`,
        category: 'Account',
        actionUrl: '/terms-and-conditions',
        actionLabel: 'View Policy',
        eventKey: `cust:terms:${user._id}:accepted:${policy.version}`,
      });

      return res.json({
        termsAccepted: true,
        termsAcceptedAt: now,
        termsVersion: policy.version,
        termsAcceptance: user.termsAcceptance,
        message: `Terms & Conditions v${policy.version} accepted`,
      });
    }

    const guestId = String(req.headers['x-guest-id'] || req.body?.guestId || '').trim();
    if (!guestId || guestId.length < 8) {
      res.status(400);
      return next(new Error('Valid guest identifier is required to record acceptance'));
    }

    const record = await TermsAcceptance.findOneAndUpdate(
      { actorType: 'guest', guestId, version: policy.version },
      {
        $setOnInsert: {
          actorType: 'guest',
          guestId,
          policyId: policy._id,
          version: policy.version,
          acceptedAt: now,
          ip,
          userAgent,
        },
      },
      { upsert: true, new: true }
    );

    return res.json({
      guestAcceptance: {
        accepted: true,
        guestId,
        version: policy.version,
        policyId: policy._id,
        acceptedAt: record.acceptedAt || now,
      },
      message: `Terms & Conditions v${policy.version} accepted`,
    });
  } catch (err) {
    next(err);
  }
};

const syncGuestAcceptance = async (req, res, next) => {
  try {
    const guestId = String(req.headers['x-guest-id'] || req.body?.guestId || '').trim();
    if (!guestId) {
      return res.json({ synced: false, termsAcceptance: req.user.termsAcceptance });
    }

    const policy = await ensureDefaultPublishedTerms();
    if (
      req.user.termsAcceptance?.accepted &&
      req.user.termsAcceptance?.version === policy.version
    ) {
      return res.json({ synced: false, termsAcceptance: req.user.termsAcceptance });
    }

    const guestRecord = await TermsAcceptance.findOne({
      actorType: 'guest',
      guestId,
      version: policy.version,
    }).lean();

    if (!guestRecord) {
      return res.json({ synced: false, termsAcceptance: req.user.termsAcceptance });
    }

    const acceptance = {
      accepted: true,
      version: policy.version,
      policyId: policy._id,
      acceptedAt: guestRecord.acceptedAt || new Date(),
    };
    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          termsAccepted: true,
          termsAcceptedAt: acceptance.acceptedAt,
          termsVersion: policy.version,
          termsAcceptance: acceptance,
        },
      },
      { new: true }
    );

    await TermsAcceptance.findOneAndUpdate(
      { actorType: 'customer', userId: req.user._id, version: policy.version },
      {
        $setOnInsert: {
          actorType: 'customer',
          userId: req.user._id,
          guestId,
          policyId: policy._id,
          version: policy.version,
          acceptedAt: acceptance.acceptedAt,
          ip: String(req.ip || '').slice(0, 64),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
        },
      },
      { upsert: true }
    ).catch(() => {});

    return res.json({
      synced: true,
      termsAccepted: true,
      termsAcceptedAt: acceptance.acceptedAt,
      termsVersion: policy.version,
      termsAcceptance: user.termsAcceptance,
    });
  } catch (err) {
    next(err);
  }
};

const getTermsAcceptancesAdmin = async (req, res, next) => {
  try {
    const policy = await ensureDefaultPublishedTerms();
    const [customers, guestAcceptances] = await Promise.all([
      User.find({ role: 'customer' })
        .select('name email phone termsAcceptance termsAccessStatus createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      TermsAcceptance.find({ actorType: 'guest' })
        .sort({ acceptedAt: -1 })
        .limit(100)
        .lean(),
    ]);

    const formattedCustomers = customers.map((c) => {
      const accessStatus = c.termsAccessStatus || 'default';
      const acceptedCurrent =
        Boolean(c.termsAcceptance?.accepted) &&
        c.termsAcceptance?.version === policy.version;

      let category = 'pending';
      if (accessStatus === 'blocked') {
        category = 'blocked';
      } else if (accessStatus === 'allowed' || acceptedCurrent) {
        category = 'accepted';
      }

      return {
        _id: c._id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        termsAcceptance: c.termsAcceptance || { accepted: false, version: '', acceptedAt: null },
        termsAccessStatus: accessStatus,
        category,
        createdAt: c.createdAt,
      };
    });

    res.json({
      publishedPolicy: {
        _id: policy._id,
        version: policy.version,
        lastUpdated: policy.lastUpdated,
      },
      customers: formattedCustomers,
      guestAcceptances,
      counts: {
        accepted: formattedCustomers.filter((c) => c.category === 'accepted').length,
        pending: formattedCustomers.filter((c) => c.category === 'pending').length,
        blocked: formattedCustomers.filter((c) => c.category === 'blocked').length,
        guests: guestAcceptances.length,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateCustomerTermsAccessAdmin = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['default', 'allowed', 'blocked'].includes(status)) {
      res.status(400);
      return next(new Error('Invalid access status. Must be default, allowed, or blocked'));
    }

    const user = await User.findOneAndUpdate(
      { _id: req.params.userId, role: 'customer' },
      { $set: { termsAccessStatus: status } },
      { new: true }
    ).select('name email phone termsAcceptance termsAccessStatus');

    if (!user) {
      res.status(404);
      return next(new Error('Customer not found'));
    }

    res.json({ customer: user });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  ensureDefaultPublishedTerms,
  getPublishedTerms,
  acceptPublishedTerms,
  syncGuestAcceptance,
  getTermsAcceptancesAdmin,
  updateCustomerTermsAccessAdmin,
  getAllTermsAdmin,
  createTermsAdmin,
  updateTermsAdmin,
  publishTermsAdmin,
  deleteTermsAdmin,
};
