const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const TermsAcceptance = require('../models/TermsAcceptance');
const TermsPolicy = require('../models/TermsPolicy');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');
const { createCustomerNotification } = require('../utils/customerNotifications');
const { sendAdminResetOtpEmail, sendCustomerResetOtpEmail, sendWelcomeEmail } = require('../utils/emailService');

const ADMIN_RESET_OTP_TTL_MS = 5 * 60 * 1000;
const ADMIN_RESET_COOLDOWN_MS = 60 * 1000;
const ADMIN_RESET_MAX_ATTEMPTS = 5;
const ADMIN_RESET_LOCKOUT_MS = 10 * 60 * 1000;
const ADMIN_RESET_TOKEN_TTL_MS = 10 * 60 * 1000;

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
const isValidUsername = (value) => /^[a-z0-9_.-]{3,30}$/i.test(String(value || '').trim());
const isStrongPassword = (value) => {
  const pw = String(value || '');
  return (
    pw.length >= 8 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
};

const hashAdminResetValue = (purpose, email, value) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'swara-admin-reset-secret')
    .update(`admin-reset:${purpose}:${String(email).toLowerCase().trim()}:${String(value).trim()}`)
    .digest('hex');

const verifyAdminResetHash = (storedHash, purpose, email, value) => {
  if (!storedHash || !value) return false;
  const candidate = hashAdminResetValue(purpose, email, value);
  const a = Buffer.from(String(storedHash), 'hex');
  const b = Buffer.from(candidate, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
};

const reconcileUserTerms = async (user) => {
  if (!user || user.termsAccepted || user.termsAcceptance?.accepted) return user;
  try {
    const latest = await TermsAcceptance.findOne({
      actorType: 'customer',
      userId: user._id,
    })
      .sort({ acceptedAt: -1 })
      .lean();
    if (latest) {
      user.termsAccepted = true;
      user.termsAcceptedAt = latest.acceptedAt || new Date();
      user.termsVersion = latest.version || '';
      user.termsAcceptance = {
        accepted: true,
        version: latest.version || '',
        policyId: latest.policyId || null,
        acceptedAt: user.termsAcceptedAt,
      };
      await user.save().catch(() => {});
    }
  } catch {
    // non-blocking
  }
  return user;
};

const googleClient = new OAuth2Client();

const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS) || 12 * 60 * 60 * 1000;

const createUserSession = async (user, req, method = 'Password') => {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const canPersistSession =
    mongoose.connection.readyState === 1 || UserSession.__isMocked === true;

  if (canPersistSession) {
    await UserSession.create({
      sessionId,
      userId: user._id,
      loginMethod: method,
      userAgent: String(req?.headers?.['user-agent'] || 'Browser').slice(0, 180),
      ip: String(req?.ip || '').slice(0, 64),
      expiresAt,
      revokedAt: null,
      revokedReason: '',
    });
  }

  return { sessionId, expiresAt };
};

const generateToken = (id, tokenVersion = 0, sessionId = null) => {
  const expiresInSeconds = Math.max(60, Math.floor(SESSION_TTL_MS / 1000));
  return jwt.sign(
    { id, tv: tokenVersion, ...(sessionId ? { sid: sessionId } : {}) },
    process.env.JWT_SECRET,
    { expiresIn: expiresInSeconds }
  );
};

const recordUserLogin = async (user, req, method = 'Password') => {
  user.lastLoginAt = new Date();
  const entry = {
    timestamp: user.lastLoginAt,
    userAgent: String(req?.headers?.['user-agent'] || 'Browser').slice(0, 180),
    ip: String(req?.ip || '').slice(0, 64),
    method,
  };
  user.loginHistory = [entry, ...(user.loginHistory || [])].slice(0, 20);
  await user.save().catch(() => {});
};

const formatUserResponse = (user, includeToken = false, session = null) => {
  const payload = {
    _id: user._id,
    name: user.name,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    username: user.username || '',
    email: user.email,
    phone: user.phone,
    avatar: user.avatar || '',
    role: user.role,
    authProviders:
      Array.isArray(user.authProviders) && user.authProviders.length > 0
        ? user.authProviders
        : user.googleId
        ? ['google']
        : ['email'],
    isEmailVerified: user.isEmailVerified !== false,
    emailVerifiedAt: user.emailVerifiedAt || null,
    isActive: user.isActive !== false,
    addresses: user.addresses || [],
    termsAccepted: Boolean(user.termsAccepted || user.termsAcceptance?.accepted),
    termsAcceptedAt: user.termsAcceptedAt || user.termsAcceptance?.acceptedAt || null,
    termsVersion: user.termsVersion || user.termsAcceptance?.version || '',
    termsAcceptance: user.termsAcceptance || {
      accepted: Boolean(user.termsAccepted),
      version: user.termsVersion || '',
      policyId: null,
      acceptedAt: user.termsAcceptedAt || null,
    },
    termsAccessStatus: user.termsAccessStatus || 'default',
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  };
  if (includeToken) {
    payload.sessionId = session?.sessionId || null;
    payload.sessionExpiresAt = session?.expiresAt || null;
    payload.token = generateToken(user._id, user.tokenVersion || 0, session?.sessionId || null);
  }
  return payload;
};

const isValidPhone10 = (value) => /^\d{10}$/.test(String(value || '').trim());

const registerUser = async (req, res, next) => {
  try {
    const {
      firstName,
      lastName,
      name,
      username,
      email,
      phone,
      password,
      confirmPassword,
      acceptTerms,
    } = req.body;

    const resolvedName =
      String(name || '').trim() ||
      `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim();

    if (!resolvedName || !email || !password) {
      res.status(400);
      return next(new Error('Name, email, and password are required'));
    }
    if (username !== undefined && String(username).trim() && !isValidUsername(username)) {
      res.status(400);
      return next(
        new Error('Username must be 3–30 characters using letters, numbers, _, ., or -')
      );
    }
    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }
    if (phone && !isValidPhone10(phone)) {
      res.status(400);
      return next(new Error('Please enter a valid 10-digit mobile number'));
    }
    if (String(password).length < 6) {
      res.status(400);
      return next(new Error('Password must be at least 6 characters'));
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400);
      return next(new Error('Passwords do not match'));
    }
    if (acceptTerms === false) {
      res.status(400);
      return next(new Error('Please accept the Terms & Conditions to create your account'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername = username ? String(username).toLowerCase().trim() : undefined;

    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail) {
      res.status(400);
      return next(new Error('An account with this email already exists'));
    }

    if (normalizedUsername) {
      const existingUsername = await User.findOne({ username: normalizedUsername });
      if (existingUsername) {
        res.status(400);
        return next(new Error('This username is already taken'));
      }
    }

    let publishedVersion = '1.0';
    let policyId = null;
    try {
      if (mongoose.connection.readyState === 1) {
        const latestPolicy = await TermsPolicy.findOne({ status: 'published' })
          .sort({ publishedAt: -1 })
          .lean();
        if (latestPolicy) {
          publishedVersion = latestPolicy.version || '1.0';
          policyId = latestPolicy._id;
        }
      }
    } catch {
      // non-blocking
    }

    const acceptedAt = new Date();

    const user = await User.create({
      name: resolvedName,
      firstName: String(firstName || '').trim(),
      lastName: String(lastName || '').trim(),
      ...(normalizedUsername ? { username: normalizedUsername } : {}),
      email: normalizedEmail,
      phone: phone ? phone.trim() : '',
      password,
      role: 'customer',
      authProviders: ['email'],
      isEmailVerified: false,
      emailVerifiedAt: null,
      isActive: true,
      termsAccepted: acceptTerms === true,
      termsAcceptedAt: acceptTerms === true ? acceptedAt : null,
      termsVersion: acceptTerms === true ? publishedVersion : '',
      termsAcceptance: {
        accepted: acceptTerms === true,
        version: acceptTerms === true ? publishedVersion : '',
        policyId: acceptTerms === true ? policyId : null,
        acceptedAt: acceptTerms === true ? acceptedAt : null,
      },
    });

    await reconcileUserTerms(user);
    await recordUserLogin(user, req, 'Password');
    const session = await createUserSession(user, req, 'Password');

    createCustomerNotification({
      customerId: user._id,
      title: 'Welcome to Swara Ethnics!',
      message: 'Your account is ready. Explore handcrafted kids ethnic wear.',
      category: 'Account',
      actionUrl: '/shop',
      actionLabel: 'Start Shopping',
      eventKey: `cust:user:${user._id}:registered`,
    });

    sendWelcomeEmail({ to: user.email, name: user.name }).catch((emailErr) => {
      console.error('[EmailService] Welcome email failed (register):', {
        code: emailErr?.code || 'EMAIL_ERROR',
        message: emailErr?.message || 'Failed to send welcome email',
      });
    });

    res.status(201).json(formatUserResponse(user, true, session));
  } catch (err) {
    next(err);
  }
};

const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400);
      return next(new Error('Email and password are required'));
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid email or password'));
    }
    if (user.isActive === false) {
      res.status(403);
      return next(new Error('Your account has been deactivated. Please contact support.'));
    }

    await reconcileUserTerms(user);
    await recordUserLogin(user, req, 'Password');
    const session = await createUserSession(user, req, 'Password');
    res.json(formatUserResponse(user, true, session));
  } catch (err) {
    next(err);
  }
};

const adminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400);
      return next(new Error('Email and password are required'));
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid email or password'));
    }
    if (user.isActive === false) {
      res.status(403);
      return next(new Error('Your account has been deactivated. Please contact support.'));
    }
    if (user.role !== 'admin') {
      res.status(403);
      return next(new Error('Access denied: Admin privileges required.'));
    }

    await reconcileUserTerms(user);
    await recordUserLogin(user, req, 'AdminPassword');
    const session = await createUserSession(user, req, 'AdminPassword');
    res.json(formatUserResponse(user, true, session));
  } catch (err) {
    next(err);
  }
};

const adminForgotPassword = async (req, res, next) => {
  try {
    const email = req.body?.email;
    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const genericResponse = {
      sent: true,
      message:
        'If an active admin account exists for this email, a 6-digit reset OTP has been sent.',
      resendCooldownSeconds: Math.round(ADMIN_RESET_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(ADMIN_RESET_OTP_TTL_MS / 1000),
    };

    const user = await User.findOne({ email: normalizedEmail });
    // Never reveal whether an email belongs to an admin account
    if (!user || user.role !== 'admin' || user.isActive === false) {
      return res.json(genericResponse);
    }

    if (user.adminResetOtpLastSentAt) {
      const elapsed = Date.now() - new Date(user.adminResetOtpLastSentAt).getTime();
      if (elapsed < ADMIN_RESET_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((ADMIN_RESET_COOLDOWN_MS - elapsed) / 1000)
        );
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    user.adminResetOtpHash = hashAdminResetValue('otp', normalizedEmail, otp);
    user.adminResetOtpExpiresAt = new Date(now.getTime() + ADMIN_RESET_OTP_TTL_MS);
    user.adminResetOtpAttempts = 0;
    user.adminResetOtpLockedUntil = null;
    user.adminResetOtpLastSentAt = now;
    user.adminResetTokenHash = '';
    user.adminResetTokenExpiresAt = null;
    await user.save();

    try {
      await sendAdminResetOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        expiresMinutes: 5,
      });
    } catch (emailErr) {
      user.adminResetOtpHash = '';
      user.adminResetOtpExpiresAt = null;
      user.adminResetOtpLastSentAt = null;
      await user.save().catch(() => {});
      console.error('[AdminReset] Email delivery failed:', {
        code: emailErr?.code || 'EMAIL_DELIVERY_FAILED',
        status: emailErr?.status || null,
        resendName: emailErr?.resendName || null,
        message: emailErr?.message || 'Unknown email error',
      });
      res.status(503);
      return next(new Error('Unable to send reset OTP email right now. Please try again later.'));
    }

    res.json(genericResponse);
  } catch (err) {
    next(err);
  }
};

const adminVerifyResetOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    const otp = String(req.body?.otp || '').trim();

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      res.status(400);
      return next(new Error('Please enter a valid email and 6-digit OTP code'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+adminResetOtpHash');
    if (!user || user.role !== 'admin' || user.isActive === false) {
      res.status(400);
      return next(new Error('Invalid or expired verification code'));
    }

    if (user.adminResetOtpLockedUntil && new Date(user.adminResetOtpLockedUntil) > new Date()) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts. Please request a new reset code.',
      });
    }

    if (
      !user.adminResetOtpHash ||
      !user.adminResetOtpExpiresAt ||
      new Date(user.adminResetOtpExpiresAt) < new Date()
    ) {
      res.status(400);
      return next(new Error('Verification code has expired. Please request a new OTP.'));
    }

    if (!verifyAdminResetHash(user.adminResetOtpHash, 'otp', normalizedEmail, otp)) {
      user.adminResetOtpAttempts = (user.adminResetOtpAttempts || 0) + 1;
      const locked = user.adminResetOtpAttempts >= ADMIN_RESET_MAX_ATTEMPTS;
      if (locked) {
        user.adminResetOtpLockedUntil = new Date(Date.now() + ADMIN_RESET_LOCKOUT_MS);
      }
      await user.save();

      if (locked) {
        return res.status(429).json({
          message: 'Too many incorrect OTP attempts. Please request a new reset code.',
        });
      }
      const remaining = ADMIN_RESET_MAX_ATTEMPTS - user.adminResetOtpAttempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    user.adminResetTokenHash = hashAdminResetValue('token', normalizedEmail, resetToken);
    user.adminResetTokenExpiresAt = new Date(now.getTime() + ADMIN_RESET_TOKEN_TTL_MS);
    user.adminResetOtpHash = '';
    user.adminResetOtpExpiresAt = null;
    user.adminResetOtpAttempts = 0;
    user.adminResetOtpLockedUntil = null;
    await user.save();

    res.json({
      verified: true,
      resetToken,
      message: 'OTP verified. Please enter your new admin password.',
    });
  } catch (err) {
    next(err);
  }
};

const adminResetPassword = async (req, res, next) => {
  try {
    const { email, resetToken, newPassword, confirmPassword } = req.body;

    if (!isValidEmail(email) || !resetToken || typeof resetToken !== 'string') {
      res.status(400);
      return next(new Error('Valid email and reset verification token are required'));
    }
    if (!isStrongPassword(newPassword)) {
      res.status(400);
      return next(
        new Error(
          'Password must be at least 8 characters with uppercase, lowercase, number, and special character'
        )
      );
    }
    if (newPassword !== confirmPassword) {
      res.status(400);
      return next(new Error('New Password and Confirm Password do not match'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+adminResetTokenHash');

    if (
      !user ||
      user.role !== 'admin' ||
      user.isActive === false ||
      !user.adminResetTokenHash ||
      !user.adminResetTokenExpiresAt ||
      new Date(user.adminResetTokenExpiresAt) <= new Date() ||
      !verifyAdminResetHash(user.adminResetTokenHash, 'token', normalizedEmail, resetToken)
    ) {
      res.status(400);
      return next(new Error('Reset session expired or invalid. Please verify OTP again.'));
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.adminResetTokenHash = '';
    user.adminResetTokenExpiresAt = null;
    user.adminResetOtpHash = '';
    user.adminResetOtpExpiresAt = null;
    user.adminResetOtpAttempts = 0;
    user.adminResetOtpLockedUntil = null;
    await user.save();

    if (
      mongoose.connection.readyState === 1 &&
      typeof UserSession.updateMany === 'function'
    ) {
      await UserSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'admin_password_reset' } }
      ).catch(() => {});
    } else if (typeof UserSession.revokeAllForUser === 'function') {
      await UserSession.revokeAllForUser(user._id, 'admin_password_reset');
    }

    res.json({
      reset: true,
      message: 'Admin password reset successfully. Please sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
};

const hashCustomerResetValue = (purpose, email, value) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'swara-customer-reset-secret')
    .update(`customer-reset:${purpose}:${String(email).toLowerCase().trim()}:${String(value).trim()}`)
    .digest('hex');

const verifyCustomerResetHash = (storedHash, purpose, email, value) => {
  if (!storedHash || !value) return false;
  const candidate = hashCustomerResetValue(purpose, email, value);
  const a = Buffer.from(String(storedHash), 'hex');
  const b = Buffer.from(candidate, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
};

const customerForgotPassword = async (req, res, next) => {
  try {
    const email = req.body?.email;
    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const genericResponse = {
      sent: true,
      message:
        'If an active customer account exists for this email, a 6-digit reset OTP has been sent.',
      resendCooldownSeconds: Math.round(ADMIN_RESET_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(ADMIN_RESET_OTP_TTL_MS / 1000),
    };

    const user = await User.findOne({ email: normalizedEmail });
    if (!user || user.role !== 'customer' || user.isActive === false) {
      console.info('[CustomerReset] Request skipped:', {
        event: 'customer_reset_otp',
        recipientDomain: normalizedEmail.split('@')[1] || 'unknown',
        reason: !user ? 'not_found' : user.role !== 'customer' ? 'role_mismatch' : 'inactive',
      });
      return res.json(genericResponse);
    }

    if (user.customerResetOtpLastSentAt) {
      const elapsed = Date.now() - new Date(user.customerResetOtpLastSentAt).getTime();
      if (elapsed < ADMIN_RESET_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((ADMIN_RESET_COOLDOWN_MS - elapsed) / 1000)
        );
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    user.customerResetOtpHash = hashCustomerResetValue('otp', normalizedEmail, otp);
    user.customerResetOtpExpiresAt = new Date(now.getTime() + ADMIN_RESET_OTP_TTL_MS);
    user.customerResetOtpAttempts = 0;
    user.customerResetOtpLockedUntil = null;
    user.customerResetOtpLastSentAt = now;
    user.customerResetTokenHash = '';
    user.customerResetTokenExpiresAt = null;
    await user.save();

    try {
      const deliveryResult = await sendCustomerResetOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        expiresMinutes: 5,
      });
      if (!deliveryResult?.delivered) {
        const err = new Error('Email provider did not accept customer reset OTP');
        err.code = 'EMAIL_DELIVERY_FAILED';
        throw err;
      }
      console.info('[CustomerReset] OTP email accepted:', {
        event: 'customer_reset_otp',
        recipientDomain: String(user.email || '').split('@')[1] || 'unknown',
        transport: deliveryResult.transport || 'unknown',
        status: 'accepted',
        messageId: deliveryResult.messageId || null,
      });
    } catch (emailErr) {
      user.customerResetOtpHash = '';
      user.customerResetOtpExpiresAt = null;
      user.customerResetOtpLastSentAt = null;
      await user.save().catch(() => {});
      console.error('[CustomerReset] Email delivery failed:', {
        code: emailErr?.code || 'EMAIL_DELIVERY_FAILED',
        status: emailErr?.status || emailErr?.response?.status || null,
        message: emailErr?.message || 'Unknown email error',
      });
      res.status(503);
      return next(new Error('Unable to send reset OTP email right now. Please try again later.'));
    }

    res.json(genericResponse);
  } catch (err) {
    next(err);
  }
};

const customerVerifyResetOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    const otp = String(req.body?.otp || '').trim();

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      res.status(400);
      return next(new Error('Please enter a valid email and 6-digit OTP code'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+customerResetOtpHash');
    if (!user || user.role !== 'customer' || user.isActive === false) {
      res.status(400);
      return next(new Error('Invalid or expired verification code'));
    }

    if (user.customerResetOtpLockedUntil && new Date(user.customerResetOtpLockedUntil) > new Date()) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts. Please request a new reset code.',
      });
    }

    if (
      !user.customerResetOtpHash ||
      !user.customerResetOtpExpiresAt ||
      new Date(user.customerResetOtpExpiresAt) < new Date()
    ) {
      res.status(400);
      return next(new Error('Verification code has expired. Please request a new OTP.'));
    }

    if (!verifyCustomerResetHash(user.customerResetOtpHash, 'otp', normalizedEmail, otp)) {
      user.customerResetOtpAttempts = (user.customerResetOtpAttempts || 0) + 1;
      const locked = user.customerResetOtpAttempts >= ADMIN_RESET_MAX_ATTEMPTS;
      if (locked) {
        user.customerResetOtpLockedUntil = new Date(Date.now() + ADMIN_RESET_LOCKOUT_MS);
      }
      await user.save();

      if (locked) {
        return res.status(429).json({
          message: 'Too many incorrect OTP attempts. Please request a new reset code.',
        });
      }
      const remaining = ADMIN_RESET_MAX_ATTEMPTS - user.customerResetOtpAttempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    user.customerResetTokenHash = hashCustomerResetValue('token', normalizedEmail, resetToken);
    user.customerResetTokenExpiresAt = new Date(now.getTime() + ADMIN_RESET_TOKEN_TTL_MS);
    user.customerResetOtpHash = '';
    user.customerResetOtpExpiresAt = null;
    user.customerResetOtpAttempts = 0;
    user.customerResetOtpLockedUntil = null;
    await user.save();

    res.json({
      verified: true,
      resetToken,
      message: 'OTP verified. Please enter your new password.',
    });
  } catch (err) {
    next(err);
  }
};

const customerResetPassword = async (req, res, next) => {
  try {
    const { email, resetToken, newPassword, confirmPassword } = req.body;

    if (!isValidEmail(email) || !resetToken || typeof resetToken !== 'string') {
      res.status(400);
      return next(new Error('Valid email and reset verification token are required'));
    }
    if (String(newPassword || '').length < 6) {
      res.status(400);
      return next(new Error('Password must be at least 6 characters'));
    }
    if (newPassword !== confirmPassword) {
      res.status(400);
      return next(new Error('New Password and Confirm Password do not match'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+customerResetTokenHash');

    if (
      !user ||
      user.role !== 'customer' ||
      user.isActive === false ||
      !user.customerResetTokenHash ||
      !user.customerResetTokenExpiresAt ||
      new Date(user.customerResetTokenExpiresAt) <= new Date() ||
      !verifyCustomerResetHash(user.customerResetTokenHash, 'token', normalizedEmail, resetToken)
    ) {
      res.status(400);
      return next(new Error('Reset session expired or invalid. Please verify OTP again.'));
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.customerResetTokenHash = '';
    user.customerResetTokenExpiresAt = null;
    user.customerResetOtpHash = '';
    user.customerResetOtpExpiresAt = null;
    user.customerResetOtpAttempts = 0;
    user.customerResetOtpLockedUntil = null;
    const providers = new Set(Array.isArray(user.authProviders) ? user.authProviders : []);
    providers.add('email');
    user.authProviders = Array.from(providers);
    await user.save();

    if (
      mongoose.connection.readyState === 1 &&
      typeof UserSession.updateMany === 'function'
    ) {
      await UserSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'customer_password_reset' } }
      ).catch(() => {});
    } else if (typeof UserSession.revokeAllForUser === 'function') {
      await UserSession.revokeAllForUser(user._id, 'customer_password_reset');
    }

    res.json({
      reset: true,
      message: 'Password reset successfully. Please sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
};

const cleanEnvClientId = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();

const inspectUnverifiedJwtMeta = (idToken) => {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) return { malformedJwt: true };
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const decoded = JSON.parse(json);
    const aud = Array.isArray(decoded.aud) ? decoded.aud[0] : decoded.aud;
    return {
      tokenAud: aud ? String(aud) : null,
      tokenAudPrefix: aud ? String(aud).slice(0, 24) : null,
      issuer: decoded.iss || null,
      tokenExpired: decoded.exp ? decoded.exp * 1000 <= Date.now() : null,
      emailVerified: decoded.email_verified ?? null,
    };
  } catch {
    return { malformedJwt: true };
  }
};

const googleLogin = async (req, res, next) => {
  try {
    const idToken = req.body?.credential || req.body?.idToken || req.body?.id_token;
    if (!idToken) {
      res.status(400);
      return next(new Error('Google credential token is required'));
    }

    const clientId = cleanEnvClientId(
      process.env.GOOGLE_SIGNIN_CLIENT_ID ||
        process.env.GOOGLE_WEB_CLIENT_ID ||
        process.env.GOOGLE_CLIENT_ID
    );
    if (!clientId) {
      res.status(503);
      return next(
        new Error('Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID)')
      );
    }

    let ticket;
    try {
      ticket = await googleClient.verifyIdToken({
        idToken,
        audience: clientId,
      });
    } catch (verifyErr) {
      const meta = inspectUnverifiedJwtMeta(idToken);
      const audienceMismatch =
        Boolean(meta.tokenAud) && meta.tokenAud !== clientId;
      console.error('[GoogleAuth] ID token verification failed:', {
        reason: verifyErr?.message || 'verifyIdToken failed',
        audienceMismatch,
        expectedClientPrefix: clientId.slice(0, 24),
        tokenAudPrefix: meta.tokenAudPrefix || null,
        issuer: meta.issuer || null,
        tokenExpired: meta.tokenExpired ?? null,
        emailVerified: meta.emailVerified ?? null,
        malformedJwt: meta.malformedJwt || false,
      });
      res.status(401);
      return next(
        new Error(
          audienceMismatch
            ? 'Google Sign-In configuration mismatch between frontend and backend Client ID.'
            : verifyErr?.message || 'Invalid or expired Google credential'
        )
      );
    }

    const payload = ticket.getPayload();
    const validIssuers = new Set(['accounts.google.com', 'https://accounts.google.com']);
    if (
      !payload?.email ||
      payload.email_verified !== true ||
      (payload.iss && !validIssuers.has(payload.iss)) ||
      (payload.exp && payload.exp * 1000 <= Date.now())
    ) {
      console.warn('[GoogleAuth] Token payload rejected:', {
        hasEmail: Boolean(payload?.email),
        emailVerified: payload?.email_verified ?? null,
        issuer: payload?.iss || null,
        expired: payload?.exp ? payload.exp * 1000 <= Date.now() : null,
      });
      res.status(401);
      return next(new Error('Google account email must be verified'));
    }

    const normalizedEmail = payload.email.toLowerCase().trim();
    let user = await User.findOne({ email: normalizedEmail });

    if (user) {
      if (user.role === 'admin') {
        res.status(403);
        return next(new Error('Admin accounts must sign in through the Admin Portal.'));
      }
      if (user.isActive === false) {
        res.status(403);
        return next(new Error('Your account has been deactivated. Please contact support.'));
      }
      if (user.googleId && payload.sub && user.googleId !== payload.sub) {
        res.status(401);
        return next(new Error('Google account mismatch for this email'));
      }
      let dirty = false;
      if (user.isEmailVerified === false) {
        user.isEmailVerified = true;
        user.emailVerifiedAt = user.emailVerifiedAt || new Date();
        dirty = true;
      }
      if (!user.googleId && payload.sub) {
        user.googleId = payload.sub;
        dirty = true;
      }
      if (!user.avatar && payload.picture) {
        user.avatar = payload.picture;
        dirty = true;
      }
      const providers = new Set(Array.isArray(user.authProviders) ? user.authProviders : []);
      if (!providers.has('google')) {
        providers.add('google');
        user.authProviders = Array.from(providers);
        dirty = true;
      }
      // Preserve canonical user.name; never overwrite an existing customer's name with Google profile name
      if (dirty) await user.save();
      await reconcileUserTerms(user);
      await recordUserLogin(user, req, 'Google');
    } else {
      user = await User.create({
        name: payload.name || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        googleId: payload.sub || '',
        avatar: payload.picture || '',
        role: 'customer',
        authProviders: ['google'],
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
      });
      await recordUserLogin(user, req, 'Google');
      createCustomerNotification({
        customerId: user._id,
        title: 'Welcome to Swara Ethnics!',
        message: 'Your Google account is ready. Browse our festive collection anytime.',
        category: 'Account',
        actionUrl: '/shop',
        actionLabel: 'Browse Collection',
        eventKey: `cust:user:${user._id}:google-created`,
      });
      sendWelcomeEmail({ to: user.email, name: user.name }).catch((emailErr) => {
        console.error('[EmailService] Welcome email failed (google):', {
          code: emailErr?.code || 'EMAIL_ERROR',
          message: emailErr?.message || 'Failed to send welcome email',
        });
      });
    }

    const session = await createUserSession(user, req, 'Google');
    res.json(formatUserResponse(user, true, session));
  } catch (err) {
    console.error('[GoogleAuth] Unexpected error during Google login:', {
      name: err?.name || 'Error',
      code: err?.code || null,
      message: err?.message || 'Google authentication failed',
    });
    const status = res.statusCode && res.statusCode >= 400 ? res.statusCode : 500;
    res.status(status);
    next(new Error(err?.message || 'Google authentication failed'));
  }
};

const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }
    await reconcileUserTerms(user);
    res.json(formatUserResponse(user, false));
  } catch (err) {
    next(err);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    const { name, email, phone, removeAvatar } = req.body;
    if (name !== undefined) {
      if (!String(name).trim()) {
        res.status(400);
        return next(new Error('Full name is required'));
      }
      user.name = String(name).trim();
    }
    if (email !== undefined) {
      const normalized = String(email).toLowerCase().trim();
      if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        res.status(400);
        return next(new Error('Please enter a valid email address'));
      }
      if (normalized !== user.email) {
        const exists = await User.findOne({ email: normalized, _id: { $ne: user._id } });
        if (exists) {
          res.status(400);
          return next(new Error('An account with this email already exists'));
        }
        user.email = normalized;
      }
    }
    if (phone !== undefined) {
      if (!isValidPhone10(phone)) {
        res.status(400);
        return next(new Error('Please enter a valid 10-digit mobile number'));
      }
      user.phone = String(phone).trim();
    }

    const oldAvatarPublicId = user.avatarPublicId || '';
    let shouldDeleteOldAvatar = false;

    if (req.file) {
      const [uploaded] = await uploadProductImages([req.file], req);
      if (uploaded) {
        user.avatar = uploaded.url;
        user.avatarPublicId = uploaded.public_id || '';
        shouldDeleteOldAvatar = Boolean(
          oldAvatarPublicId && oldAvatarPublicId !== user.avatarPublicId
        );
      }
    } else if (removeAvatar === true || removeAvatar === 'true') {
      user.avatar = '';
      user.avatarPublicId = '';
      shouldDeleteOldAvatar = Boolean(oldAvatarPublicId);
    }

    await user.save();

    if (shouldDeleteOldAvatar && oldAvatarPublicId) {
      await deleteProductImage(oldAvatarPublicId).catch(() => {});
    }

    res.json(formatUserResponse(user, false));
  } catch (err) {
    next(err);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400);
      return next(new Error('Current password and new password are required'));
    }
    if (String(newPassword).length < 6) {
      res.status(400);
      return next(new Error('New password must be at least 6 characters'));
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.matchPassword(currentPassword))) {
      res.status(401);
      return next(new Error('Current password is incorrect'));
    }

    user.password = newPassword;
    await user.save();
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
};

const updateAddresses = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    const { action, addressId, address, addresses } = req.body;

    if (Array.isArray(addresses)) {
      user.addresses = addresses;
    } else if (action === 'delete' && addressId) {
      user.addresses = user.addresses.filter((addr) => addr._id.toString() !== addressId);
    } else {
      const payload = address || req.body;
      const { fullName, phone, street, city, state, pincode, isDefault } = payload;

      if (!fullName || !phone || !street || !city || !state || !pincode) {
        res.status(400);
        return next(new Error('All address fields (fullName, phone, street, city, state, pincode) are required'));
      }
      if (!isValidPhone10(phone)) {
        res.status(400);
        return next(new Error('Please enter a valid 10-digit mobile number'));
      }

      if (isDefault) {
        user.addresses.forEach((a) => {
          a.isDefault = false;
        });
      }

      const targetId = addressId || payload._id;
      if (targetId) {
        const existingAddr = user.addresses.id(targetId);
        if (!existingAddr) {
          res.status(404);
          return next(new Error('Address not found'));
        }
        existingAddr.fullName = fullName.trim();
        existingAddr.phone = phone.trim();
        existingAddr.street = street.trim();
        existingAddr.city = city.trim();
        existingAddr.state = state.trim();
        existingAddr.pincode = pincode.trim();
        if (typeof isDefault === 'boolean') {
          existingAddr.isDefault = isDefault;
        }
      } else {
        user.addresses.push({
          fullName: fullName.trim(),
          phone: phone.trim(),
          street: street.trim(),
          city: city.trim(),
          state: state.trim(),
          pincode: pincode.trim(),
          isDefault: Boolean(isDefault) || user.addresses.length === 0,
        });
      }
    }

    await user.save();
    res.json({ addresses: user.addresses });
  } catch (err) {
    next(err);
  }
};

const getCart = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }
    res.json({ cart: user.cart || [] });
  } catch (err) {
    next(err);
  }
};

const syncCart = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    user.cart = items.map((item) => ({
      productId: String(item.productId),
      name: String(item.name || ''),
      slug: String(item.slug || ''),
      image: String(item.image || ''),
      category: String(item.category || ''),
      color: String(item.color || ''),
      ageGroup: String(item.ageGroup || ''),
      lengthInches: Number(item.lengthInches) || 0,
      price: Number(item.price) || 0,
      mrp: Number(item.mrp) || 0,
      maxStock: Number(item.maxStock) || 0,
      quantity: Math.max(1, Number(item.quantity) || 1),
    }));
    await user.save();
    res.json({ cart: user.cart });
  } catch (err) {
    next(err);
  }
};

const logoutSession = async (req, res) => {
  try {
    let rawBody = req.body;
    if (typeof rawBody === 'string' && rawBody.trim()) {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        rawBody = {};
      }
    }
    const authHeader = req.headers.authorization || '';
    const token =
      (authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null) ||
      rawBody?.token ||
      null;

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
        if (decoded?.sid) {
          const canQuerySession =
            mongoose.connection.readyState === 1 || UserSession.__isMocked === true;
          if (canQuerySession) {
            const session = await UserSession.findOne({ sessionId: decoded.sid });
            if (session && String(session.userId) === String(decoded.id) && !session.revokedAt) {
              session.revokedAt = new Date();
              session.revokedReason = String(rawBody?.reason || 'logout').slice(0, 64);
              await session.save();
            }
          }
        }
      } catch {
        // Invalid token is already unusable; respond 200 cleanly for logout/beacon
      }
    }

    res.json({ message: 'Logged out successfully' });
  } catch {
    res.json({ message: 'Logged out successfully' });
  }
};

module.exports = {
  registerUser,
  loginUser,
  adminLogin,
  adminForgotPassword,
  adminVerifyResetOtp,
  adminResetPassword,
  customerForgotPassword,
  customerVerifyResetOtp,
  customerResetPassword,
  googleLogin,
  logoutSession,
  getProfile,
  updateProfile,
  changePassword,
  updateAddresses,
  getCart,
  syncCart,
};
