const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-google-only-auth';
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

describe('Google-Only Customer Auth & Admin Login Tests', () => {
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

  it('disables public customer registration endpoint with 403 and creates no user', async () => {
    const res = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Blocked User',
        email: 'blocked@example.com',
        phone: '9876543210',
        password: 'password123',
      },
    });
    assert.equal(res.status, 403);
    assert.match(res.data.message, /disabled/i);
    assert.equal(userStore.size, 0);
  });

  it('keeps Admin email/password login working unchanged', async () => {
    await User.create({
      name: 'Admin User',
      email: 'admin@swaraethnics.com',
      phone: '9925917011',
      password: 'adminPassword123',
      role: 'admin',
    });

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
    assert.equal(loginRes.data.role, 'admin');
  });

  it('creates new customers via Google OAuth and links existing customer records without duplicates', async () => {
    // Existing customer without googleId
    await User.create({
      name: 'Existing Customer',
      email: 'existing@gmail.com',
      phone: '9876543210',
      password: 'password123',
      role: 'customer',
    });

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-existing-1',
        email: 'existing@gmail.com',
        email_verified: true,
        name: 'Existing Customer',
        picture: '',
      }),
    });

    const existingGoogle = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-existing' },
    });
    assert.equal(existingGoogle.status, 200);
    assert.ok(existingGoogle.data.token);
    assert.equal(userStore.size, 1);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-new-2',
        email: 'newcustomer@gmail.com',
        email_verified: true,
        name: 'New Customer',
        picture: '',
      }),
    });

    const newGoogle = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-new' },
    });
    assert.equal(newGoogle.status, 200);
    assert.ok(newGoogle.data.token);
    assert.equal(userStore.size, 2);
  });
});
