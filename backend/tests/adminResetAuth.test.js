const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-admin-reset';
process.env.ENFORCE_SESSION_ID = 'true';

const { createApp } = require('../server');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const TermsAcceptance = require('../models/TermsAcceptance');
const { setEmailSenderForTests } = require('../utils/emailService');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
const userStore = new Map();
const sessionStore = new Map();
const sentEmails = [];

const makeUserDoc = (data) => {
  let passwordHash = data.password ? bcrypt.hashSync(data.password, 4) : '';
  const doc = {
    _id: data._id || new mongoose.Types.ObjectId(),
    name: data.name,
    email: String(data.email).toLowerCase().trim(),
    role: data.role || 'customer',
    isActive: data.isActive !== undefined ? data.isActive : true,
    tokenVersion: data.tokenVersion || 0,
    adminResetOtpHash: '',
    adminResetOtpExpiresAt: null,
    adminResetOtpAttempts: 0,
    adminResetOtpLockedUntil: null,
    adminResetOtpLastSentAt: null,
    adminResetTokenHash: '',
    adminResetTokenExpiresAt: null,
    loginHistory: [],
    addresses: [],
    termsAccepted: false,
    termsAcceptance: { accepted: false },
    get password() {
      return passwordHash;
    },
    set password(plain) {
      if (plain && !String(plain).startsWith('$2')) {
        passwordHash = bcrypt.hashSync(plain, 4);
      } else {
        passwordHash = plain;
      }
    },
    async matchPassword(entered) {
      if (!passwordHash) return false;
      return bcrypt.compare(entered, passwordHash);
    },
    async save() {
      userStore.set(String(this._id), this);
      return this;
    },
  };
  return doc;
};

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

describe('Admin Forgot Password & OTP Reset Tests', () => {
  before(async () => {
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

    User.findById = (id) => wrapQueryResult(userStore.get(String(id)) || null);

    UserSession.__isMocked = true;
    UserSession.create = async (payload) => {
      const doc = {
        ...payload,
        async save() {
          sessionStore.set(this.sessionId, this);
          return this;
        },
      };
      sessionStore.set(doc.sessionId, doc);
      return doc;
    };
    UserSession.findOne = async (query) =>
      query?.sessionId ? sessionStore.get(query.sessionId) || null : null;
    UserSession.revokeAllForUser = async (userId, reason) => {
      for (const s of sessionStore.values()) {
        if (String(s.userId) === String(userId) && !s.revokedAt) {
          s.revokedAt = new Date();
          s.revokedReason = reason;
        }
      }
    };

    TermsAcceptance.findOne = () => ({ sort: async () => null });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    setEmailSenderForTests(null);
    delete UserSession.__isMocked;
    delete process.env.ENFORCE_SESSION_ID;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    sessionStore.clear();
    sentEmails.length = 0;
    resetRateLimitersForTests();
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
  });

  it('prevents enumeration on non-admin/unknown emails and blocks customer reset attempts', async () => {
    await User.create;
    const cust = makeUserDoc({
      name: 'Customer',
      email: 'cust@example.com',
      password: 'OldPassword1!',
      role: 'customer',
    });
    userStore.set(String(cust._id), cust);

    const custForgot = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'cust@example.com' },
    });
    const unknownForgot = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'unknown@example.com' },
    });

    assert.equal(custForgot.status, 200);
    assert.equal(unknownForgot.status, 200);
    assert.equal(custForgot.data.message, unknownForgot.data.message);
    assert.equal(sentEmails.length, 0);
  });

  it('completes full admin OTP reset, invalidates old sessions, prevents token reuse, and allows login with new password', async () => {
    const admin = makeUserDoc({
      name: 'Purval Admin',
      email: 'admin@swaraethnics.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    // Existing admin login session before reset
    const oldLogin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'OldPassword1!' },
    });
    assert.equal(oldLogin.status, 200);
    const oldToken = oldLogin.data.token;

    // Request reset OTP
    const forgot = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com' },
    });
    assert.equal(forgot.status, 200);
    assert.equal(forgot.data.otp, undefined);
    assert.equal(sentEmails.length, 1);
    assert.match(sentEmails[0].otp, /^\d{6}$/);
    assert.notEqual(admin.adminResetOtpHash, sentEmails[0].otp);

    // 60s cooldown enforced
    const tooSoon = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com' },
    });
    assert.equal(tooSoon.status, 429);

    // Verify OTP
    const verifyRes = await request('/api/auth/admin/verify-reset-otp', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', otp: sentEmails[0].otp },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);
    assert.ok(verifyRes.data.resetToken);

    // Weak password rejected
    const weakRes = await request('/api/auth/admin/reset-password', {
      method: 'POST',
      body: {
        email: 'admin@swaraethnics.com',
        resetToken: verifyRes.data.resetToken,
        newPassword: 'weak',
        confirmPassword: 'weak',
      },
    });
    assert.equal(weakRes.status, 400);

    // Valid strong password resets password and revokes old session
    const resetRes = await request('/api/auth/admin/reset-password', {
      method: 'POST',
      body: {
        email: 'admin@swaraethnics.com',
        resetToken: verifyRes.data.resetToken,
        newPassword: 'NewStrong@2026',
        confirmPassword: 'NewStrong@2026',
      },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.reset, true);

    // Old admin session is invalidated
    const oldSessionProfile = await request('/api/auth/profile', { token: oldToken });
    assert.equal(oldSessionProfile.status, 401);

    // Reset token cannot be reused
    const reuseRes = await request('/api/auth/admin/reset-password', {
      method: 'POST',
      body: {
        email: 'admin@swaraethnics.com',
        resetToken: verifyRes.data.resetToken,
        newPassword: 'AnotherStrong@2026',
        confirmPassword: 'AnotherStrong@2026',
      },
    });
    assert.equal(reuseRes.status, 400);

    // Old password rejected, new password succeeds
    const oldPwLogin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'OldPassword1!' },
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'NewStrong@2026' },
    });
    assert.equal(newPwLogin.status, 200);
    assert.ok(newPwLogin.data.token);
  });

  it('enforces 5-attempt lockout and expired OTP rejection', async () => {
    const admin = makeUserDoc({
      name: 'Purval Admin',
      email: 'admin2@swaraethnics.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'admin2@swaraethnics.com' },
    });

    const realOtp = sentEmails[0].otp;
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i += 1) {
      const failRes = await request('/api/auth/admin/verify-reset-otp', {
        method: 'POST',
        body: { email: 'admin2@swaraethnics.com', otp: wrongOtp },
      });
      assert.equal(failRes.status, 400);
    }

    const fifthFail = await request('/api/auth/admin/verify-reset-otp', {
      method: 'POST',
      body: { email: 'admin2@swaraethnics.com', otp: wrongOtp },
    });
    assert.equal(fifthFail.status, 429);

    // Expired OTP
    admin.adminResetOtpLockedUntil = null;
    admin.adminResetOtpAttempts = 0;
    admin.adminResetOtpExpiresAt = new Date(Date.now() - 1000);
    const expiredRes = await request('/api/auth/admin/verify-reset-otp', {
      method: 'POST',
      body: { email: 'admin2@swaraethnics.com', otp: realOtp },
    });
    assert.equal(expiredRes.status, 400);
    assert.match(expiredRes.data.message, /expired/i);
  });

  it('applies ADMIN_RESET_TEST_RECIPIENT only when NODE_ENV is not production and ignores it in production', async () => {
    const admin = makeUserDoc({
      name: 'Purval Admin',
      email: 'purvalsakhiya784@gmail.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    const prevNodeEnv = process.env.NODE_ENV;
    const prevOverride = process.env.ADMIN_RESET_TEST_RECIPIENT;
    process.env.ADMIN_RESET_TEST_RECIPIENT = 'purvalpatel71@gmail.com';

    try {
      // 1. Development mode -> sends to test recipient while keeping actual admin account email
      process.env.NODE_ENV = 'development';
      const devRes = await request('/api/auth/admin/forgot-password', {
        method: 'POST',
        body: { email: 'purvalsakhiya784@gmail.com' },
      });
      assert.equal(devRes.status, 200);
      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0].to, 'purvalpatel71@gmail.com');
      assert.equal(sentEmails[0].originalTo, 'purvalsakhiya784@gmail.com');

      // OTP verification & password reset still validate against the actual admin email
      const verifyRes = await request('/api/auth/admin/verify-reset-otp', {
        method: 'POST',
        body: { email: 'purvalsakhiya784@gmail.com', otp: sentEmails[0].otp },
      });
      assert.equal(verifyRes.status, 200);
      assert.ok(verifyRes.data.resetToken);

      // 2. Production mode -> ignores ADMIN_RESET_TEST_RECIPIENT even if set
      process.env.NODE_ENV = 'production';
      admin.adminResetOtpLastSentAt = new Date(Date.now() - 65 * 1000);
      const prodRes = await request('/api/auth/admin/forgot-password', {
        method: 'POST',
        body: { email: 'purvalsakhiya784@gmail.com' },
      });
      assert.equal(prodRes.status, 200);
      assert.equal(sentEmails.length, 2);
      assert.equal(sentEmails[1].to, 'purvalsakhiya784@gmail.com');
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevOverride === undefined) delete process.env.ADMIN_RESET_TEST_RECIPIENT;
      else process.env.ADMIN_RESET_TEST_RECIPIENT = prevOverride;
    }
  });

  it('sends Admin Reset OTP directly to swaraethincs1@gmail.com when ADMIN_RESET_TEST_RECIPIENT is unset', async () => {
    const admin = makeUserDoc({
      name: 'swara ethincs',
      email: 'swaraethincs1@gmail.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    const prevOverride = process.env.ADMIN_RESET_TEST_RECIPIENT;
    delete process.env.ADMIN_RESET_TEST_RECIPIENT;
    try {
      const res = await request('/api/auth/admin/forgot-password', {
        method: 'POST',
        body: { email: 'swaraethincs1@gmail.com' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.otp, undefined);
      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0].to, 'swaraethincs1@gmail.com');
      assert.match(sentEmails[0].otp, /^\d{6}$/);

      const verifyRes = await request('/api/auth/admin/verify-reset-otp', {
        method: 'POST',
        body: { email: 'swaraethincs1@gmail.com', otp: sentEmails[0].otp },
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.data.verified, true);
    } finally {
      if (prevOverride !== undefined) process.env.ADMIN_RESET_TEST_RECIPIENT = prevOverride;
    }
  });

  it('returns 503 and rolls back OTP state when SMTP delivery fails so admin can retry immediately', async () => {
    const admin = makeUserDoc({
      name: 'swara ethincs',
      email: 'swaraethincs1@gmail.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    setEmailSenderForTests(async () => {
      const err = new Error('Connection timeout');
      err.code = 'ETIMEDOUT';
      throw err;
    });

    const failRes = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'swaraethincs1@gmail.com' },
    });
    assert.equal(failRes.status, 503);
    assert.equal(admin.adminResetOtpHash, '');
    assert.equal(admin.adminResetOtpExpiresAt, null);
    assert.equal(admin.adminResetOtpLastSentAt, null);

    // Immediate retry succeeds once SMTP recovers
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
    const retryRes = await request('/api/auth/admin/forgot-password', {
      method: 'POST',
      body: { email: 'swaraethincs1@gmail.com' },
    });
    assert.equal(retryRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'swaraethincs1@gmail.com');
  });
});
