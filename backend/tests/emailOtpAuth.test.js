const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-email-otp-auth';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const { createApp } = require('../server');
const User = require('../models/User');
const EmailVerificationChallenge = require('../models/EmailVerificationChallenge');
const TermsAcceptance = require('../models/TermsAcceptance');
const { setEmailSenderForTests } = require('../utils/emailService');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
let originalVerifyIdToken;
const userStore = new Map();
const challengeStore = new Map();
const sentEmails = [];

const makeUserDoc = (data) => {
  const doc = {
    _id: data._id || new mongoose.Types.ObjectId(),
    name: data.name,
    email: String(data.email).toLowerCase().trim(),
    phone: data.phone || '',
    password: data.password ? bcrypt.hashSync(data.password, 4) : '',
    googleId: data.googleId || '',
    avatar: data.avatar || '',
    role: data.role || 'customer',
    isEmailVerified: data.isEmailVerified !== undefined ? data.isEmailVerified : true,
    emailVerifiedAt: data.emailVerifiedAt || null,
    emailOtpHash: data.emailOtpHash || '',
    emailOtpExpiresAt: data.emailOtpExpiresAt || null,
    emailOtpAttempts: data.emailOtpAttempts || 0,
    emailOtpLockedUntil: data.emailOtpLockedUntil || null,
    emailOtpLastSentAt: data.emailOtpLastSentAt || null,
    isActive: data.isActive !== undefined ? data.isActive : true,
    tokenVersion: data.tokenVersion || 0,
    loginHistory: data.loginHistory || [],
    addresses: data.addresses || [],
    termsAccepted: Boolean(data.termsAccepted),
    termsAcceptance: data.termsAcceptance || { accepted: false },
    createdAt: data.createdAt || new Date(),
    async matchPassword(entered) {
      if (!this.password) return false;
      return bcrypt.compare(entered, this.password);
    },
    async save() {
      userStore.set(String(this._id), this);
      return this;
    },
  };
  return doc;
};

const makeChallengeDoc = (data) => ({
  _id: data._id || new mongoose.Types.ObjectId(),
  email: String(data.email).toLowerCase().trim(),
  otpHash: data.otpHash || '',
  otpExpiresAt: data.otpExpiresAt || null,
  attempts: data.attempts || 0,
  lockedUntil: data.lockedUntil || null,
  lastSentAt: data.lastSentAt || null,
  verifiedTokenHash: data.verifiedTokenHash || '',
  verifiedTokenExpiresAt: data.verifiedTokenExpiresAt || null,
  verifiedAt: data.verifiedAt || null,
  async save() {
    challengeStore.set(this.email, this);
    return this;
  },
});

const wrapQueryResult = (doc) => ({
  select: async () => doc,
  then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
});

const request = async (path, { method = 'GET', body, token } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

describe('Inline Email OTP Registration & Verification Tests', () => {
  before(async () => {
    originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;

    User.findOne = (query) => {
      let found = null;
      if (query?.email) {
        const target = String(query.email).toLowerCase().trim();
        for (const u of userStore.values()) {
          if (u.email === target) {
            found = u;
            break;
          }
        }
      }
      return wrapQueryResult(found);
    };

    User.create = async (payload) => {
      const doc = makeUserDoc(payload);
      userStore.set(String(doc._id), doc);
      return doc;
    };

    User.deleteOne = async (query) => {
      if (query?._id) userStore.delete(String(query._id));
      return { deletedCount: 1 };
    };

    User.findById = (id) => wrapQueryResult(userStore.get(String(id)) || null);

    EmailVerificationChallenge.findOne = async (query) => {
      if (query?.email) {
        return challengeStore.get(String(query.email).toLowerCase().trim()) || null;
      }
      return null;
    };

    EmailVerificationChallenge.create = async (payload) => {
      const doc = makeChallengeDoc(payload);
      challengeStore.set(doc.email, doc);
      return doc;
    };

    TermsAcceptance.findOne = () => ({
      sort: async () => null,
    });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    setEmailSenderForTests(null);
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    challengeStore.clear();
    sentEmails.length = 0;
    resetRateLimitersForTests();
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
  });

  it('sends inline OTP, verifies it, creates verified account without issuing JWT, and allows manual login', async () => {
    const sendRes = await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Aarohi Patel', email: 'aarohi@example.com' },
    });
    assert.equal(sendRes.status, 200);
    assert.equal(sendRes.data.sent, true);
    assert.equal(sendRes.data.otp, undefined);
    assert.equal(sentEmails.length, 1);
    assert.match(sentEmails[0].otp, /^\d{6}$/);

    const verifyRes = await request('/api/auth/verify-registration-otp', {
      method: 'POST',
      body: { email: 'aarohi@example.com', otp: sentEmails[0].otp },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);
    assert.ok(verifyRes.data.verificationToken);

    const regRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Aarohi Patel',
        email: 'aarohi@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
        verificationToken: verifyRes.data.verificationToken,
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.registered, true);
    assert.equal(regRes.data.isEmailVerified, true);
    assert.equal(regRes.data.token, undefined);

    // Single-use token cannot be reused
    const reuseRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Aarohi Clone',
        email: 'aarohi@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
        verificationToken: verifyRes.data.verificationToken,
      },
    });
    assert.equal(reuseRes.status, 400);

    // Manual login succeeds
    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarohi@example.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
  });

  it('rejects account creation without verified OTP or with a mismatched email token', async () => {
    const noTokenRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Bypass Attempt',
        email: 'bypass@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
      },
    });
    assert.equal(noTokenRes.status, 400);

    await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'First', email: 'first@example.com' },
    });
    const verifyRes = await request('/api/auth/verify-registration-otp', {
      method: 'POST',
      body: { email: 'first@example.com', otp: sentEmails[0].otp },
    });

    // Attempt to use first@example.com token to register second@example.com
    const mismatchRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Changed Email',
        email: 'second@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
        verificationToken: verifyRes.data.verificationToken,
      },
    });
    assert.equal(mismatchRes.status, 400);
  });

  it('rejects incorrect OTPs, locks after 5 attempts, and rejects expired OTPs', async () => {
    await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Kavya', email: 'kavya@example.com' },
    });

    const realOtp = sentEmails[0].otp;
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i += 1) {
      const failRes = await request('/api/auth/verify-registration-otp', {
        method: 'POST',
        body: { email: 'kavya@example.com', otp: wrongOtp },
      });
      assert.equal(failRes.status, 400);
    }

    const fifthFail = await request('/api/auth/verify-registration-otp', {
      method: 'POST',
      body: { email: 'kavya@example.com', otp: wrongOtp },
    });
    assert.equal(fifthFail.status, 429);

    // Expired OTP
    await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Diya', email: 'diya@example.com' },
    });
    const challenge = await EmailVerificationChallenge.findOne({ email: 'diya@example.com' });
    challenge.otpExpiresAt = new Date(Date.now() - 1000);
    await challenge.save();

    const expiredRes = await request('/api/auth/verify-registration-otp', {
      method: 'POST',
      body: { email: 'diya@example.com', otp: sentEmails[1].otp },
    });
    assert.equal(expiredRes.status, 400);
    assert.match(expiredRes.data.message, /expired/i);
  });

  it('enforces 45s resend cooldown and blocks unverified accounts on login', async () => {
    await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Riya', email: 'riya@example.com' },
    });

    const immediate = await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Riya', email: 'riya@example.com' },
    });
    assert.equal(immediate.status, 429);

    // SMTP 503 failure must not trigger a false 429 cooldown on retry
    setEmailSenderForTests(async () => {
      const err = new Error('SMTP connection failed');
      err.code = 'ECONNREFUSED';
      throw err;
    });
    const smtpFail = await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Sana', email: 'sana@example.com' },
    });
    assert.equal(smtpFail.status, 503);

    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
    const retryAfter503 = await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Sana', email: 'sana@example.com' },
    });
    assert.equal(retryAfter503.status, 200);

    // Existing unverified account in DB cannot log in
    await User.create({
      name: 'Unverified Legacy',
      email: 'unverified@example.com',
      phone: '9876543219',
      password: 'password123',
      isEmailVerified: false,
    });
    const blockedLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'unverified@example.com', password: 'password123' },
    });
    assert.equal(blockedLogin.status, 403);
    assert.equal(blockedLogin.data.code, 'EMAIL_NOT_VERIFIED');
  });

  it('preserves legacy verified customers and Google OAuth login without OTP', async () => {
    await User.create({
      name: 'Legacy Verified',
      email: 'legacy@example.com',
      phone: '9876543215',
      password: 'password123',
    });

    const dupOtp = await request('/api/auth/send-registration-otp', {
      method: 'POST',
      body: { name: 'Legacy Clone', email: 'legacy@example.com' },
    });
    assert.equal(dupOtp.status, 400);

    const legacyLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'legacy@example.com', password: 'password123' },
    });
    assert.equal(legacyLogin.status, 200);
    assert.ok(legacyLogin.data.token);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-inline-compat-123',
        email: 'googleuser@gmail.com',
        email_verified: true,
        name: 'Google User',
        picture: '',
      }),
    });

    const googleRes = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-google-token' },
    });
    assert.equal(googleRes.status, 200);
    assert.ok(googleRes.data.token);
    assert.equal(googleRes.data.isEmailVerified, true);
  });

  it('sends OTP via Resend HTTPS API when RESEND_API_KEY is set, handles Resend errors, and rolls back cooldown on failure', async () => {
    setEmailSenderForTests(null);
    const originalFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_dummy_key_123';
    process.env.RESEND_FROM = 'Swara Ethnics <verify@swaraethnics.com>';

    const resendCalls = [];
    let shouldFail = false;

    global.fetch = async (url, init) => {
      if (String(url) === 'https://api.resend.com/emails') {
        const body = JSON.parse(init.body);
        resendCalls.push({ url, headers: init.headers, body });
        if (shouldFail) {
          return new Response(
            JSON.stringify({ name: 'validation_error', message: 'Sender not verified' }),
            { status: 403, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ id: 'email_resend_123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(url, init);
    };

    try {
      // 1. Failure rolls back challenge cooldown -> returns 503
      shouldFail = true;
      const failRes = await request('/api/auth/send-registration-otp', {
        method: 'POST',
        body: { name: 'Resend Test', email: 'resend@example.com' },
      });
      assert.equal(failRes.status, 503);

      // 2. Immediate retry succeeds once Resend recovers (no false 429)
      shouldFail = false;
      const okRes = await request('/api/auth/send-registration-otp', {
        method: 'POST',
        body: { name: 'Resend Test', email: 'resend@example.com' },
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.data.sent, true);
      assert.equal(resendCalls.length, 2);
      assert.equal(resendCalls[1].headers.Authorization, 'Bearer re_test_dummy_key_123');
      assert.equal(resendCalls[1].body.from, 'Swara Ethnics <verify@swaraethnics.com>');
      assert.deepEqual(resendCalls[1].body.to, ['resend@example.com']);
      assert.ok(resendCalls[1].body.html.includes('SWARA ETHNICS'));
    } finally {
      global.fetch = originalFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }
  });
});
