const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const EmailVerificationChallenge = require('../models/EmailVerificationChallenge');
const TermsAcceptance = require('../models/TermsAcceptance');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');
const { createCustomerNotification } = require('../utils/customerNotifications');
const { sendVerificationOtpEmail } = require('../utils/emailService');

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 10 * 60 * 1000;
const VERIFIED_TOKEN_TTL_MS = 15 * 60 * 1000;

const hashVerificationToken = (email, token) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'swara-email-otp-secret')
    .update(`verify-proof:${String(email).toLowerCase().trim()}:${String(token).trim()}`)
    .digest('hex');

const verifyProofTokenHash = (storedHash, email, token) => {
  if (!storedHash || !token) return false;
  const candidate = hashVerificationToken(email, token);
  const a = Buffer.from(String(storedHash), 'hex');
  const b = Buffer.from(candidate, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

const generateEmailOtp = () => String(crypto.randomInt(100000, 1000000));

const hashEmailOtp = (email, otp) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'swara-email-otp-secret')
    .update(`${String(email).toLowerCase().trim()}:${String(otp).trim()}`)
    .digest('hex');

const verifyOtpHash = (storedHash, email, otp) => {
  if (!storedHash || !otp) return false;
  const candidate = hashEmailOtp(email, otp);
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
    email: user.email,
    phone: user.phone,
    avatar: user.avatar || '',
    role: user.role,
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

const sendRegistrationOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    const name = req.body?.name;

    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const emailDomain = normalizedEmail.split('@')[1] || '';
    console.info('[OTP] send-registration-otp request:', {
      emailDomain,
      dbReadyState: mongoose.connection.readyState,
    });

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing && existing.isEmailVerified !== false) {
      res.status(400);
      return next(new Error('An account with this email already exists'));
    }

    let challenge = await EmailVerificationChallenge.findOne({ email: normalizedEmail });
    if (challenge?.lastSentAt) {
      const elapsed = Date.now() - new Date(challenge.lastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000)
        );
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
          retryAfterSeconds,
          email: normalizedEmail,
        });
      }
    }

    const otp = generateEmailOtp();
    const now = new Date();
    const otpHash = hashEmailOtp(normalizedEmail, otp);
    const otpExpiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

    if (challenge) {
      challenge.otpHash = otpHash;
      challenge.otpExpiresAt = otpExpiresAt;
      challenge.attempts = 0;
      challenge.lockedUntil = null;
      challenge.lastSentAt = now;
      challenge.verifiedTokenHash = '';
      challenge.verifiedTokenExpiresAt = null;
      challenge.verifiedAt = null;
      await challenge.save();
    } else {
      challenge = await EmailVerificationChallenge.create({
        email: normalizedEmail,
        otpHash,
        otpExpiresAt,
        attempts: 0,
        lockedUntil: null,
        lastSentAt: now,
      });
    }

    console.info('[OTP] Challenge prepared:', {
      emailDomain,
      challengeId: String(challenge?._id || ''),
    });

    try {
      await sendVerificationOtpEmail({
        to: normalizedEmail,
        name: String(name || '').trim() || 'Customer',
        otp,
        expiresMinutes: 5,
      });
    } catch (emailErr) {
      // Roll back cooldown & OTP hash on failed delivery so user is not penalized with 429 on retry
      challenge.otpHash = '';
      challenge.otpExpiresAt = null;
      challenge.lastSentAt = null;
      await challenge.save().catch(() => {});

      console.error('[OTP] Email delivery failed:', {
        emailDomain,
        code: emailErr?.code || 'DELIVERY_FAILED',
        message: emailErr?.message || 'Unknown email error',
      });
      res.status(503);
      return next(
        new Error('Unable to send verification email right now. Please try again later.')
      );
    }

    res.json({
      sent: true,
      email: normalizedEmail,
      resendCooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(OTP_EXPIRY_MS / 1000),
      message: "We've sent a verification code to your email.",
    });
  } catch (err) {
    next(err);
  }
};

const verifyRegistrationOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    const otp = String(req.body?.otp || '').trim();

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      res.status(400);
      return next(new Error('Please enter a valid email and 6-digit OTP code'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const challenge = await EmailVerificationChallenge.findOne({ email: normalizedEmail });

    if (!challenge || !challenge.otpHash) {
      res.status(400);
      return next(new Error('Invalid or expired verification code'));
    }

    if (challenge.lockedUntil && new Date(challenge.lockedUntil) > new Date()) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts. Please request a new verification code.',
      });
    }

    if (!challenge.otpExpiresAt || new Date(challenge.otpExpiresAt) < new Date()) {
      res.status(400);
      return next(new Error('Verification code has expired. Please request a new OTP.'));
    }

    if (!verifyOtpHash(challenge.otpHash, normalizedEmail, otp)) {
      challenge.attempts = (challenge.attempts || 0) + 1;
      const locked = challenge.attempts >= MAX_OTP_ATTEMPTS;
      if (locked) {
        challenge.lockedUntil = new Date(Date.now() + OTP_LOCKOUT_MS);
      }
      await challenge.save();

      if (locked) {
        return res.status(429).json({
          message: 'Too many incorrect OTP attempts. Please request a new verification code.',
        });
      }
      const remaining = MAX_OTP_ATTEMPTS - challenge.attempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    challenge.otpHash = '';
    challenge.otpExpiresAt = null;
    challenge.attempts = 0;
    challenge.lockedUntil = null;
    challenge.verifiedAt = now;
    challenge.verifiedTokenHash = hashVerificationToken(normalizedEmail, verificationToken);
    challenge.verifiedTokenExpiresAt = new Date(now.getTime() + VERIFIED_TOKEN_TTL_MS);
    await challenge.save();

    res.json({
      verified: true,
      email: normalizedEmail,
      verificationToken,
      verifiedAt: now,
      message: 'Email verified successfully!',
    });
  } catch (err) {
    next(err);
  }
};

const registerUser = async (req, res, next) => {
  try {
    const { name, email, phone, password, confirmPassword, verificationToken } = req.body;

    if (!name || !email || !phone || !password) {
      res.status(400);
      return next(new Error('Name, email, phone, and password are required'));
    }
    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }
    if (!isValidPhone10(phone)) {
      res.status(400);
      return next(new Error('Please enter a valid 10-digit mobile number'));
    }
    if (String(password).length < 6) {
      res.status(400);
      return next(new Error('Password must be at least 6 characters'));
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400);
      return next(new Error('Password and Confirm Password do not match'));
    }
    if (!verificationToken || typeof verificationToken !== 'string') {
      res.status(400);
      return next(new Error('Please verify your email address with OTP before creating an account'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing && existing.isEmailVerified !== false) {
      res.status(400);
      return next(new Error('An account with this email already exists'));
    }

    const challenge = await EmailVerificationChallenge.findOne({ email: normalizedEmail });
    if (
      !challenge ||
      !challenge.verifiedTokenHash ||
      !challenge.verifiedTokenExpiresAt ||
      new Date(challenge.verifiedTokenExpiresAt) <= new Date() ||
      !verifyProofTokenHash(challenge.verifiedTokenHash, normalizedEmail, verificationToken)
    ) {
      res.status(400);
      return next(
        new Error('Email verification expired or invalid. Please verify your email again.')
      );
    }

    // Consume single-use verification proof token immediately
    const verifiedAt = challenge.verifiedAt || new Date();
    challenge.verifiedTokenHash = '';
    challenge.verifiedTokenExpiresAt = null;
    await challenge.save();

    let user;
    if (existing && existing.isEmailVerified === false) {
      existing.name = name.trim();
      existing.phone = phone.trim();
      existing.password = password;
      existing.isEmailVerified = true;
      existing.emailVerifiedAt = verifiedAt;
      existing.isActive = true;
      existing.emailOtpHash = '';
      existing.emailOtpExpiresAt = null;
      existing.emailOtpAttempts = 0;
      existing.emailOtpLockedUntil = null;
      await existing.save();
      user = existing;
    } else {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        password,
        role: 'customer',
        isEmailVerified: true,
        emailVerifiedAt: verifiedAt,
        isActive: true,
      });
    }

    createCustomerNotification({
      customerId: user._id,
      title: 'Welcome to Swara Ethnics!',
      message: 'Your account has been created and verified. Sign in to start shopping.',
      category: 'Account',
      actionUrl: '/login',
      actionLabel: 'Sign In',
      eventKey: `cust:user:${user._id}:registered`,
    });

    res.status(201).json({
      registered: true,
      email: user.email,
      isEmailVerified: true,
      emailVerifiedAt: user.emailVerifiedAt,
      message: 'Account created successfully! Please sign in with your email and password.',
    });
  } catch (err) {
    next(err);
  }
};

const verifyEmailOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    const otp = String(req.body?.otp || '').trim();

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      res.status(400);
      return next(new Error('Please enter a valid email and 6-digit OTP code'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+emailOtpHash');
    if (!user) {
      res.status(400);
      return next(new Error('Invalid or expired verification code'));
    }

    if (user.isEmailVerified !== false) {
      res.status(400);
      return next(new Error('Email is already verified. Please sign in.'));
    }

    if (user.emailOtpLockedUntil && new Date(user.emailOtpLockedUntil) > new Date()) {
      return res.status(429).json({
        message: 'Too many incorrect OTP attempts. Please request a new verification code.',
      });
    }

    if (
      !user.emailOtpHash ||
      !user.emailOtpExpiresAt ||
      new Date(user.emailOtpExpiresAt) < new Date()
    ) {
      res.status(400);
      return next(new Error('Verification code has expired. Please request a new OTP.'));
    }

    if (!verifyOtpHash(user.emailOtpHash, normalizedEmail, otp)) {
      user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
      const locked = user.emailOtpAttempts >= MAX_OTP_ATTEMPTS;
      if (locked) {
        user.emailOtpLockedUntil = new Date(Date.now() + OTP_LOCKOUT_MS);
      }
      await user.save();

      if (locked) {
        return res.status(429).json({
          message: 'Too many incorrect OTP attempts. Please request a new verification code.',
        });
      }
      const remaining = MAX_OTP_ATTEMPTS - user.emailOtpAttempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      });
    }

    user.isEmailVerified = true;
    user.emailVerifiedAt = new Date();
    user.isActive = true;
    user.emailOtpHash = '';
    user.emailOtpExpiresAt = null;
    user.emailOtpAttempts = 0;
    user.emailOtpLockedUntil = null;
    await user.save();

    await reconcileUserTerms(user);

    createCustomerNotification({
      customerId: user._id,
      title: 'Welcome to Swara Ethnics!',
      message: 'Your email is verified and your account is active. Please sign in to start shopping.',
      category: 'Account',
      actionUrl: '/login',
      actionLabel: 'Sign In',
      eventKey: `cust:user:${user._id}:registered`,
    });

    res.json({
      verified: true,
      email: user.email,
      isEmailVerified: true,
      emailVerifiedAt: user.emailVerifiedAt,
      message: 'Email verified successfully! Please sign in with your email and password.',
    });
  } catch (err) {
    next(err);
  }
};

const resendEmailOtp = async (req, res, next) => {
  try {
    const email = req.body?.email;
    if (!isValidEmail(email)) {
      res.status(400);
      return next(new Error('Please enter a valid email address'));
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    // Prevent email enumeration for non-existent or already-verified emails
    if (!user || user.isEmailVerified !== false) {
      return res.json({
        message: 'If an unverified account exists for this email, a new verification code has been sent.',
        resendCooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
        expiresInSeconds: Math.round(OTP_EXPIRY_MS / 1000),
      });
    }

    if (user.emailOtpLastSentAt) {
      const elapsed = Date.now() - new Date(user.emailOtpLastSentAt).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000)
        );
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = generateEmailOtp();
    const now = new Date();
    user.emailOtpHash = hashEmailOtp(normalizedEmail, otp);
    user.emailOtpExpiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
    user.emailOtpAttempts = 0;
    user.emailOtpLockedUntil = null;
    user.emailOtpLastSentAt = now;
    await user.save();

    await sendVerificationOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      expiresMinutes: 5,
    });

    res.json({
      message: 'A new 6-digit verification code has been sent to your email.',
      resendCooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(OTP_EXPIRY_MS / 1000),
    });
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
    if (user.isEmailVerified === false) {
      return res.status(403).json({
        message: 'Please verify your email address before logging in.',
        code: 'EMAIL_NOT_VERIFIED',
        requiresEmailVerification: true,
        email: user.email,
      });
    }

    await reconcileUserTerms(user);
    await recordUserLogin(user, req, 'Password');
    const session = await createUserSession(user, req, 'Password');
    res.json(formatUserResponse(user, true, session));
  } catch (err) {
    next(err);
  }
};

const googleLogin = async (req, res, next) => {
  try {
    const idToken = req.body?.credential || req.body?.idToken || req.body?.id_token;
    if (!idToken) {
      res.status(400);
      return next(new Error('Google credential token is required'));
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503);
      return next(
        new Error('Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID)')
      );
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      res.status(401);
      return next(new Error('Google account email must be verified'));
    }

    const normalizedEmail = payload.email.toLowerCase().trim();
    let user = await User.findOne({ email: normalizedEmail });

    if (user) {
      if (user.isActive === false) {
        res.status(403);
        return next(new Error('Your account has been deactivated. Please contact support.'));
      }
      if (user.googleId && payload.sub && user.googleId !== payload.sub) {
        res.status(401);
        return next(new Error('Google account mismatch for this email'));
      }
      let dirty = false;
      if (!user.googleId && payload.sub) {
        user.googleId = payload.sub;
        dirty = true;
      }
      if (!user.avatar && payload.picture) {
        user.avatar = payload.picture;
        dirty = true;
      }
      if (user.isEmailVerified === false) {
        user.isEmailVerified = true;
        user.emailVerifiedAt = user.emailVerifiedAt || new Date();
        user.emailOtpHash = '';
        user.emailOtpExpiresAt = null;
        user.emailOtpAttempts = 0;
        user.emailOtpLockedUntil = null;
        dirty = true;
      }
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
    }

    const session = await createUserSession(user, req, 'Google');
    res.json(formatUserResponse(user, true, session));
  } catch (err) {
    res.status(401);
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
  sendRegistrationOtp,
  verifyRegistrationOtp,
  registerUser,
  verifyEmailOtp,
  resendEmailOtp,
  loginUser,
  googleLogin,
  logoutSession,
  getProfile,
  updateProfile,
  changePassword,
  updateAddresses,
  getCart,
  syncCart,
};
