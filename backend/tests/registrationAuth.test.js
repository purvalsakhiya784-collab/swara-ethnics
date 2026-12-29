const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-rbac-auth';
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

describe('Complete Customer Google-Only & Admin RBAC Security Tests', () => {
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

  it('disables public registration (403) and ignores frontend role manipulation on Google login', async () => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Attacker', email: 'att@example.com', phone: '9876543210', password: 'pw' },
    });
    assert.equal(reg.status, 403);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-cust-1',
        email: '  Customer@Gmail.com ',
        email_verified: true,
        name: 'New Customer',
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    });

    const res = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-1', role: 'admin' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.role, 'customer');
    assert.equal(res.data.email, 'customer@gmail.com');
    assert.ok(res.data.sessionId);

    // Customer cannot access admin API
    const adminApiRes = await request('/api/admin/customers', { token: res.data.token });
    assert.equal(adminApiRes.status, 403);
  });

  it('rejects customer email/password login, rejects admin Google login, and enforces Admin RBAC', async () => {
    await User.create({
      name: 'Customer',
      email: 'cust@example.com',
      phone: '9876543210',
      password: 'password123',
      role: 'customer',
    });

    await User.create({
      name: 'Store Admin',
      email: 'admin@swaraethnics.com',
      phone: '9925917011',
      password: 'adminPassword123',
      role: 'admin',
    });

    await User.create({
      name: 'Disabled Admin',
      email: 'disabled-admin@swaraethnics.com',
      phone: '9925917012',
      password: 'adminPassword123',
      role: 'admin',
      isActive: false,
    });

    // Customer attempting admin login is rejected with 403
    const custAdminAttempt = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'cust@example.com', password: 'password123' },
    });
    assert.equal(custAdminAttempt.status, 403);

    // Wrong admin password -> 401
    const wrongPass = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'wrong' },
    });
    assert.equal(wrongPass.status, 401);

    // Unknown admin email -> 401
    const unknownAdmin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'nobody@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(unknownAdmin.status, 401);

    // Disabled admin -> 403
    const disabledAdmin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'disabled-admin@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(disabledAdmin.status, 403);

    // Admin attempting Google login is rejected with 403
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

    // Valid admin login succeeds and gets admin session
    const adminOk = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(adminOk.status, 200);
    assert.equal(adminOk.data.role, 'admin');
    assert.ok(adminOk.data.token);
    assert.ok(adminOk.data.sessionId);

    // Admin logout invalidates session
    await request('/api/auth/logout', { method: 'POST', token: adminOk.data.token });
    const afterLogout = await request('/api/auth/profile', { token: adminOk.data.token });
    assert.equal(afterLogout.status, 401);
  });
});
