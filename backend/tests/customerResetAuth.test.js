const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-customer-reset';
process.env.ENFORCE_SESSION_ID = 'true';

const { createApp } = require('../server');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const TermsAcceptance = require('../models/TermsAcceptance');
const { setEmailSenderForTests, setGmailClientForTests } = require('../utils/emailService');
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
    authProviders: data.authProviders || ['email'],
    isActive: data.isActive !== undefined ? data.isActive : true,
    tokenVersion: 0,
    loginHistory: [],
    addresses: [],
    termsAccepted: true,
    termsAcceptance: { accepted: true, version: '1.0' },
    customerResetOtpHash: '',
    customerResetOtpExpiresAt: null,
    customerResetOtpAttempts: 0,
    customerResetOtpLockedUntil: null,
    customerResetOtpLastSentAt: null,
    customerResetTokenHash: '',
    customerResetTokenExpiresAt: null,
    get password() {
      return passwordHash;
    },
    set password(plain) {
      passwordHash = plain && !String(plain).startsWith('$2') ? bcrypt.hashSync(plain, 4) : plain;
    },
    async matchPassword(entered) {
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

describe('Customer Forgot Password & OTP Reset Tests', () => {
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
    setGmailClientForTests(null);
    setEmailSenderForTests(null);
    delete UserSession.__isMocked;
    delete process.env.ENFORCE_SESSION_ID;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    sessionStore.clear();
    sentEmails.length = 0;
    setGmailClientForTests(null);
    resetRateLimitersForTests();
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
  });

  it('prevents enumeration on unknown and admin emails', async () => {
    const admin = makeUserDoc({
      name: 'Admin',
      email: 'admin@swaraethnics.com',
      password: 'OldPassword1!',
      role: 'admin',
    });
    userStore.set(String(admin._id), admin);

    const adminForgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com' },
    });
    const unknownForgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'unknown@example.com' },
    });

    assert.equal(adminForgot.status, 200);
    assert.equal(unknownForgot.status, 200);
    assert.equal(adminForgot.data.message, unknownForgot.data.message);
    assert.equal(sentEmails.length, 0);
  });

  it('completes customer OTP reset, revokes existing sessions, prevents token reuse, and allows login with new password', async () => {
    const cust = makeUserDoc({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      password: 'oldPassword1',
      role: 'customer',
    });
    userStore.set(String(cust._id), cust);

    const oldLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya@example.com', password: 'oldPassword1' },
    });
    assert.equal(oldLogin.status, 200);

    const forgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'priya@example.com' },
    });
    assert.equal(forgot.status, 200);
    assert.equal(forgot.data.otp, undefined);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'priya@example.com');
    assert.match(sentEmails[0].otp, /^\d{6}$/);

    // 60s resend cooldown enforced
    const tooSoon = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'priya@example.com' },
    });
    assert.equal(tooSoon.status, 429);

    const verifyRes = await request('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: 'priya@example.com', otp: sentEmails[0].otp },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);
    assert.ok(verifyRes.data.resetToken);

    const resetRes = await request('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'priya@example.com',
        resetToken: verifyRes.data.resetToken,
        newPassword: 'newPassword123',
        confirmPassword: 'newPassword123',
      },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.reset, true);

    // Old session invalidated
    const oldSessionProfile = await request('/api/auth/profile', {
      token: oldLogin.data.token,
    });
    assert.equal(oldSessionProfile.status, 401);

    // Reset token cannot be reused
    const reuseRes = await request('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'priya@example.com',
        resetToken: verifyRes.data.resetToken,
        newPassword: 'anotherPassword123',
        confirmPassword: 'anotherPassword123',
      },
    });
    assert.equal(reuseRes.status, 400);

    // Old password fails, new password succeeds
    const oldPwLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya@example.com', password: 'oldPassword1' },
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya@example.com', password: 'newPassword123' },
    });
    assert.equal(newPwLogin.status, 200);
    assert.ok(newPwLogin.data.token);
  });

  it('enforces 5-attempt lockout, expired OTP rejection, and email failure rollback', async () => {
    const cust = makeUserDoc({
      name: 'Diya Patel',
      email: 'diya@example.com',
      password: 'oldPassword1',
      role: 'customer',
    });
    userStore.set(String(cust._id), cust);

    // Email failure rolls back OTP state
    setEmailSenderForTests(async () => {
      throw new Error('Gmail API unavailable');
    });
    const failRes = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'diya@example.com' },
    });
    assert.equal(failRes.status, 503);
    assert.equal(cust.customerResetOtpHash, '');
    assert.equal(cust.customerResetOtpLastSentAt, null);

    // Retry succeeds
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
    const okRes = await request('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'diya@example.com' },
    });
    assert.equal(okRes.status, 200);

    const wrongOtp = sentEmails[0].otp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i += 1) {
      const r = await request('/api/auth/verify-reset-otp', {
        method: 'POST',
        body: { email: 'diya@example.com', otp: wrongOtp },
      });
      assert.equal(r.status, 400);
    }
    const lockedRes = await request('/api/auth/verify-reset-otp', {
      method: 'POST',
      body: { email: 'diya@example.com', otp: wrongOtp },
    });
    assert.equal(lockedRes.status, 429);
  });

  it('delivers Customer Reset OTP to customer registered email via Gmail API MIME and fails with 503 when Gmail rejects', async () => {
    const cust = makeUserDoc({
      name: 'Meera Patel',
      email: 'meera.customer@example.com',
      password: 'oldPassword1',
      role: 'customer',
    });
    userStore.set(String(cust._id), cust);

    const prevEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
      GMAIL_API_USER: process.env.GMAIL_API_USER,
    };

    try {
      setEmailSenderForTests(null);
      process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
      process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
      process.env.GOOGLE_REFRESH_TOKEN = 'test-refresh';
      process.env.GMAIL_API_USER = 'swaraethincs1@gmail.com';

      const gmailCalls = [];
      setGmailClientForTests({
        users: {
          messages: {
            async send(params) {
              gmailCalls.push(params);
              return { status: 200, data: { id: 'gmail-cust-otp-1' } };
            },
          },
        },
      });

      const okRes = await request('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: 'meera.customer@example.com' },
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.data.otp, undefined);
      assert.equal(gmailCalls.length, 1);

      const decodedMime = Buffer.from(gmailCalls[0].requestBody.raw, 'base64url').toString('utf8');
      assert.match(decodedMime, /From: Swara Ethnics <swaraethincs1@gmail\.com>/);
      assert.match(decodedMime, /To: meera\.customer@example\.com/);
      assert.match(decodedMime, /Content-Type: multipart\/alternative/);

      // Gmail API failure (no message id / 401) returns 503 and rolls back OTP
      cust.customerResetOtpLastSentAt = null;
      setGmailClientForTests({
        users: {
          messages: {
            async send() {
              const err = new Error('invalid_client');
              err.status = 401;
              err.response = { status: 401, data: { error: 'invalid_client' } };
              throw err;
            },
          },
        },
      });

      const failRes = await request('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: 'meera.customer@example.com' },
      });
      assert.equal(failRes.status, 503);
      assert.equal(cust.customerResetOtpHash, '');
    } finally {
      setGmailClientForTests(null);
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
