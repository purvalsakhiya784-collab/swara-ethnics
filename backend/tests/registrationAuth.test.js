const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-registration-auth';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const { createApp } = require('../server');
const User = require('../models/User');
const TermsAcceptance = require('../models/TermsAcceptance');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
let originalVerifyIdToken;
const userStore = new Map();

const makeUserDoc = (data) => ({
  _id: data._id || new mongoose.Types.ObjectId(),
  name: data.name,
  email: String(data.email).toLowerCase().trim(),
  phone: data.phone || '',
  password: data.password ? bcrypt.hashSync(data.password, 4) : '',
  googleId: data.googleId || '',
  avatar: data.avatar || '',
  role: data.role || 'customer',
  isEmailVerified: data.isEmailVerified,
  isActive: data.isActive !== undefined ? data.isActive : true,
  tokenVersion: 0,
  loginHistory: [],
  addresses: [],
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

describe('Customer Registration & Login Tests (OTP Removed)', () => {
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

    User.findById = (id) => wrapQueryResult(userStore.get(String(id)) || null);

    TermsAcceptance.findOne = () => ({ sort: async () => null });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    resetRateLimitersForTests();
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  });

  it('registers a customer without OTP or auto-login JWT and allows manual login afterwards', async () => {
    const regRes = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Aarohi Patel',
        email: 'aarohi@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'password123',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.registered, true);
    assert.equal(regRes.data.email, 'aarohi@example.com');
    assert.equal(regRes.data.token, undefined);

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'aarohi@example.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
    assert.ok(loginRes.data.sessionId);
  });

  it('rejects password mismatch and duplicate email registration', async () => {
    const mismatch = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Test',
        email: 'mismatch@example.com',
        phone: '9876543210',
        password: 'password123',
        confirmPassword: 'differentPassword',
      },
    });
    assert.equal(mismatch.status, 400);

    await User.create({
      name: 'Existing',
      email: 'existing@example.com',
      phone: '9876543211',
      password: 'password123',
    });

    const dup = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Clone',
        email: 'existing@example.com',
        phone: '9876543211',
        password: 'password123',
        confirmPassword: 'password123',
      },
    });
    assert.equal(dup.status, 400);
  });

  it('does not lock out existing users previously marked isEmailVerified: false', async () => {
    await User.create({
      name: 'Previously Unverified',
      email: 'legacy-unverified@example.com',
      phone: '9876543212',
      password: 'password123',
      isEmailVerified: false,
    });

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'legacy-unverified@example.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
  });

  it('returns 404 for removed OTP endpoints and keeps Google OAuth working', async () => {
    for (const path of [
      '/api/auth/send-registration-otp',
      '/api/auth/verify-registration-otp',
      '/api/auth/verify-email-otp',
      '/api/auth/resend-email-otp',
    ]) {
      const res = await request(path, { method: 'POST', body: { email: 'a@b.com' } });
      assert.equal(res.status, 404);
    }

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-no-otp-123',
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
  });
});
