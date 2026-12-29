const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-customer-admin-auth';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
process.env.ENFORCE_SESSION_ID = 'true';

const { createApp } = require('../server');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const TermsAcceptance = require('../models/TermsAcceptance');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
let originalVerifyIdToken;
const userStore = new Map();
const sessionStore = new Map();

const makeUserDoc = (data) => ({
  _id: data._id || new mongoose.Types.ObjectId(),
  name: data.name,
  firstName: data.firstName || '',
  lastName: data.lastName || '',
  username: data.username ? String(data.username).toLowerCase().trim() : undefined,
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

describe('Customer Sign Up/Login, Google OAuth & Separate Admin Auth Tests', () => {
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
      } else if (query?.username) {
        const target = String(query.username).toLowerCase().trim();
        for (const u of userStore.values()) {
          if (u.username && u.username === target) {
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

    TermsAcceptance.findOne = () => ({ sort: async () => null });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    delete process.env.ENFORCE_SESSION_ID;
    delete UserSession.__isMocked;
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    sessionStore.clear();
    resetRateLimitersForTests();
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  });

  it('registers new customer, enforces unique email/username, validates input, and ignores role manipulation', async () => {
    const invalidEmail = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Priya',
        lastName: 'Sharma',
        username: 'priya_s',
        email: 'not-an-email',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
      },
    });
    assert.equal(invalidEmail.status, 400);

    const mismatch = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Priya',
        lastName: 'Sharma',
        username: 'priya_s',
        email: 'priya@example.com',
        password: 'password123',
        confirmPassword: 'otherPassword',
        acceptTerms: true,
      },
    });
    assert.equal(mismatch.status, 400);

    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Priya',
        lastName: 'Sharma',
        username: 'Priya_S',
        email: 'Priya@Example.com',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
        role: 'admin',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.role, 'customer');
    assert.equal(reg.data.username, 'priya_s');
    assert.equal(reg.data.email, 'priya@example.com');
    assert.ok(reg.data.token);
    assert.ok(reg.data.sessionId);

    // Duplicate email rejected
    const dupEmail = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Other',
        lastName: 'User',
        username: 'other_user',
        email: 'priya@example.com',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
      },
    });
    assert.equal(dupEmail.status, 400);

    // Duplicate username rejected
    const dupUsername = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Other',
        lastName: 'User',
        username: 'priya_s',
        email: 'other@example.com',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
      },
    });
    assert.equal(dupUsername.status, 400);

    // Customer blocked from admin API
    const adminApiRes = await request('/api/admin/customers', { token: reg.data.token });
    assert.equal(adminApiRes.status, 403);
  });

  it('supports customer email/password login, rejects wrong password & disabled accounts, and revokes session on logout', async () => {
    await User.create({
      name: 'Meera Patel',
      email: 'meera@example.com',
      password: 'password123',
      role: 'customer',
      isActive: true,
    });
    await User.create({
      name: 'Disabled Customer',
      email: 'disabled@example.com',
      password: 'password123',
      role: 'customer',
      isActive: false,
    });

    const wrongPass = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'meera@example.com', password: 'wrong' },
    });
    assert.equal(wrongPass.status, 401);

    const disabledRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'disabled@example.com', password: 'password123' },
    });
    assert.equal(disabledRes.status, 403);

    const loginOk = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'meera@example.com', password: 'password123' },
    });
    assert.equal(loginOk.status, 200);
    assert.ok(loginOk.data.token);
    assert.ok(loginOk.data.sessionId);

    // Logout revokes session
    await request('/api/auth/logout', { method: 'POST', token: loginOk.data.token });
    const afterLogout = await request('/api/auth/profile', { token: loginOk.data.token });
    assert.equal(afterLogout.status, 401);
  });

  it('keeps Admin login separate and blocks customers from /api/auth/admin/login and admins from Google login', async () => {
    await User.create({
      name: 'Customer',
      email: 'cust@example.com',
      password: 'password123',
      role: 'customer',
    });
    await User.create({
      name: 'Store Admin',
      email: 'admin@swaraethnics.com',
      password: 'adminPassword123',
      role: 'admin',
    });

    const custToAdmin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'cust@example.com', password: 'password123' },
    });
    assert.equal(custToAdmin.status, 403);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-admin-try',
        email: 'admin@swaraethnics.com',
        email_verified: true,
        name: 'Store Admin',
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    });
    const adminGoogle = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-admin' },
    });
    assert.equal(adminGoogle.status, 403);

    const adminOk = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(adminOk.status, 200);
    assert.equal(adminOk.data.role, 'admin');
    assert.ok(adminOk.data.token);
  });
});
