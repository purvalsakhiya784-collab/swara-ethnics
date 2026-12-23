const TermsAcceptance = require('../models/TermsAcceptance');
const { ensureDefaultPublishedTerms } = require('../controllers/termsController');

const requireTermsAcceptance = async (req, res, next) => {
  try {
    if (req.user && req.user.role === 'admin') {
      return next();
    }

    const policy = await ensureDefaultPublishedTerms();

    if (req.user) {
      if (req.user.termsAccessStatus === 'blocked') {
        return res.status(403).json({
          message: 'Your account access is restricted by Admin. Please contact support.',
          code: 'TERMS_BLOCKED',
        });
      }

      if (req.user.termsAccessStatus === 'allowed') {
        return next();
      }

      const acceptedVersion = req.user.termsAcceptance?.version || '';
      const isAccepted =
        Boolean(req.user.termsAcceptance?.accepted) &&
        acceptedVersion === policy.version;

      if (!isAccepted) {
        return res.status(403).json({
          message: `Please accept Terms & Conditions (v${policy.version}) to continue.`,
          code: 'TERMS_REQUIRED',
          requiredVersion: policy.version,
        });
      }

      return next();
    }

    const guestId = String(
      req.headers['x-guest-id'] || req.body?.guestId || ''
    ).trim();

    if (!guestId) {
      return res.status(403).json({
        message: `Please accept Terms & Conditions (v${policy.version}) to continue.`,
        code: 'TERMS_REQUIRED',
        requiredVersion: policy.version,
      });
    }

    const guestRecord = await TermsAcceptance.findOne({
      actorType: 'guest',
      guestId,
      version: policy.version,
    }).lean();

    if (!guestRecord) {
      return res.status(403).json({
        message: `Please accept Terms & Conditions (v${policy.version}) to continue.`,
        code: 'TERMS_REQUIRED',
        requiredVersion: policy.version,
      });
    }

    return next();
  } catch (err) {
    next(err);
  }
};

module.exports = { requireTermsAcceptance };
