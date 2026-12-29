const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-session-security';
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
  phone: data.phone || '9876543210',
  password: data.password ? bcrypt.hashSync(data.password, 4) : '',
  googleId: data.googleId || '',
  avatar: data.avatar || '',
  role: data.role || 'customer',
  isEmailVerified: data.isEmailVerified !== undefined ? data.isEmailVerified : true,
  isActive: data.isActive !== undefined ? data.isActive : true,
  tokenVersion: 0,
  loginHistory: [],
  addresses: [],
  termsAccepted: false,
  termsAcceptance: { accepted: false },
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

const request = async (path, { method = 'GET', body, token, rawBody, contentType } = {}) => {
  const headers = {};
  if (contentType) {
    headers['Content-Type'] = contentType;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

describe('Backend Session Expiration & Tab-Close Security Tests', () => {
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

    UserSession.findOne = async (query) => {
      if (query?.sessionId) {
        return sessionStore.get(query.sessionId) || null;
      }
      return null;
    };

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

  it('creates unique sessions for multiple tabs and revokes only the closed tab via beacon without affecting other tabs', async () => {
    const user = makeUserDoc({
      name: 'Multi Tab Admin',
      email: 'multitab@example.com',
      password: 'password123',
      role: 'admin',
    });
    userStore.set(String(user._id), user);

    const tabA = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'multitab@example.com', password: 'password123' },
    });
    const tabB = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'multitab@example.com', password: 'password123' },
    });

    assert.equal(tabA.status, 200);
    assert.equal(tabB.status, 200);
    assert.ok(tabA.data.sessionId);
    assert.ok(tabB.data.sessionId);
    assert.notEqual(tabA.data.sessionId, tabB.data.sessionId);

    // Close Tab A via sendBeacon-style text/plain JSON request
    const beaconRes = await request('/api/auth/logout-beacon', {
      method: 'POST',
      rawBody: JSON.stringify({ token: tabA.data.token, reason: 'tab_close' }),
      contentType: 'text/plain',
    });
    assert.equal(beaconRes.status, 200);

    // Tab A token (or restored crash tab reusing Tab A token) is now rejected with 401
    const tabAProfile = await request('/api/auth/profile', { token: tabA.data.token });
    assert.equal(tabAProfile.status, 401);

    // Tab B remains active and valid
    const tabBProfile = await request('/api/auth/profile', { token: tabB.data.token });
    assert.equal(tabBProfile.status, 200);
    assert.equal(tabBProfile.data.email, 'multitab@example.com');
  });

  it('revokes session on manual logout and rejects expired sessions or tokens without sid', async () => {
    const user = makeUserDoc({
      name: 'Session Admin',
      email: 'session@example.com',
      password: 'password123',
      role: 'admin',
    });
    userStore.set(String(user._id), user);

    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'session@example.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);

    // Token without sid is rejected when ENFORCE_SESSION_ID=true
    const legacyToken = jwt.sign({ id: user._id, tv: 0 }, process.env.JWT_SECRET, {
      expiresIn: '1h',
    });
    const noSidRes = await request('/api/auth/profile', { token: legacyToken });
    assert.equal(noSidRes.status, 401);

    // Simulate backend session expiration
    const sess = sessionStore.get(loginRes.data.sessionId);
    sess.expiresAt = new Date(Date.now() - 1000);
    const expiredRes = await request('/api/auth/profile', { token: loginRes.data.token });
    assert.equal(expiredRes.status, 401);

    // New login + manual logout
    const login2 = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'session@example.com', password: 'password123' },
    });
    assert.equal(login2.status, 200);

    const logoutRes = await request('/api/auth/logout', {
      method: 'POST',
      token: login2.data.token,
      body: { reason: 'manual_logout' },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await request('/api/auth/profile', { token: login2.data.token });
    assert.equal(afterLogout.status, 401);
  });

  it('creates and enforces backend sessions for Google OAuth login', async () => {
    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-session-sub-1',
        email: 'googlesess@gmail.com',
        email_verified: true,
        name: 'Google Session User',
        picture: '',
      }),
    });

    const googleRes = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'google-token-1' },
    });
    assert.equal(googleRes.status, 200);
    assert.ok(googleRes.data.sessionId);
    assert.ok(googleRes.data.sessionExpiresAt);

    const profileOk = await request('/api/auth/profile', { token: googleRes.data.token });
    assert.equal(profileOk.status, 200);

    await request('/api/auth/logout', {
      method: 'POST',
      token: googleRes.data.token,
    });
    const profileAfterLogout = await request('/api/auth/profile', {
      token: googleRes.data.token,
    });
    assert.equal(profileAfterLogout.status, 401);
  });
});
