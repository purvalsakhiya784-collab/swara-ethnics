const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-google-auth-audit';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const { createApp } = require('../server');
const User = require('../models/User');
const TermsAcceptance = require('../models/TermsAcceptance');

let server;
let baseUrl;
let originalVerifyIdToken;
const userStore = new Map();

const makeUserDoc = (data) => {
  const doc = {
    _id: data._id || new mongoose.Types.ObjectId(),
    name: data.name,
    email: String(data.email).toLowerCase().trim(),
    googleId: data.googleId || '',
    avatar: data.avatar || '',
    role: data.role || 'customer',
    isActive: data.isActive !== undefined ? data.isActive : true,
    tokenVersion: data.tokenVersion || 0,
    loginHistory: data.loginHistory || [],
    addresses: data.addresses || [],
    termsAccepted: Boolean(data.termsAccepted),
    termsAcceptance: data.termsAcceptance || { accepted: false },
    async save() {
      userStore.set(String(this._id), this);
      return this;
    },
  };
  return doc;
};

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

describe('Google Authentication & Session End-to-End API Tests', () => {
  before(async () => {
    originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;

    User.findOne = async (query) => {
      if (query?.email) {
        for (const u of userStore.values()) {
          if (u.email === String(query.email).toLowerCase().trim()) return u;
        }
      }
      return null;
    };

    User.create = async (payload) => {
      const doc = makeUserDoc(payload);
      userStore.set(String(doc._id), doc);
      return doc;
    };

    User.findById = (id) => {
      const doc = userStore.get(String(id)) || null;
      return {
        select: async () => doc,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
    };

    TermsAcceptance.findOne = () => ({
      sort: async () => null,
    });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  });

  it('returns 400 when Google credential token is missing', async () => {
    const res = await request('/api/auth/google', { method: 'POST', body: {} });
    assert.equal(res.status, 400);
    assert.match(res.data.message, /required/i);
  });

  it('returns 401 for invalid or expired Google token', async () => {
    OAuth2Client.prototype.verifyIdToken = async () => {
      throw new Error('Token used too late');
    };
    const res = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'expired.fake.jwt' },
    });
    assert.equal(res.status, 401);
  });

  it('returns 401 when Google email is unverified', async () => {
    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        email: 'unverified@gmail.com',
        email_verified: false,
        sub: 'sub-unverified',
        name: 'Unverified User',
      }),
    });
    const res = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'token-unverified' },
    });
    assert.equal(res.status, 401);
    assert.match(res.data.message, /verified/i);
  });

  it('creates a new customer on first Google login and prevents duplicate records on repeat login', async () => {
    OAuth2Client.prototype.verifyIdToken = async ({ audience }) => {
      assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
      return {
        getPayload: () => ({
          email: 'Aarav.Customer@gmail.com',
          email_verified: true,
          sub: 'google-sub-1',
          name: 'Aarav Patel',
          picture: 'https://lh3.googleusercontent.com/avatar1.jpg',
        }),
      };
    };

    const first = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-token-1' },
    });
    assert.equal(first.status, 200);
    assert.equal(first.data.email, 'aarav.customer@gmail.com');
    assert.equal(first.data.role, 'customer');
    assert.ok(first.data.token);

    const second = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'valid-token-1' },
    });
    assert.equal(second.status, 200);
    assert.equal(String(second.data._id), String(first.data._id));

    const matchingCount = Array.from(userStore.values()).filter(
      (u) => u.email === 'aarav.customer@gmail.com'
    ).length;
    assert.equal(matchingCount, 1);

    const profileRes = await request('/api/auth/profile', { token: first.data.token });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.data.email, 'aarav.customer@gmail.com');
  });

  it('supports switching to a different Gmail account without reusing previous session', async () => {
    OAuth2Client.prototype.verifyIdToken = async ({ idToken }) => ({
      getPayload: () =>
        idToken === 'tok-a'
          ? { email: 'first@gmail.com', email_verified: true, sub: 'sub-a', name: 'First User' }
          : { email: 'second@gmail.com', email_verified: true, sub: 'sub-b', name: 'Second User' },
    });

    const resA = await request('/api/auth/google', { method: 'POST', body: { credential: 'tok-a' } });
    const resB = await request('/api/auth/google', { method: 'POST', body: { credential: 'tok-b' } });

    assert.equal(resA.status, 200);
    assert.equal(resB.status, 200);
    assert.notEqual(String(resA.data._id), String(resB.data._id));
    assert.equal(resB.data.email, 'second@gmail.com');

    const profileB = await request('/api/auth/profile', { token: resB.data.token });
    assert.equal(profileB.status, 200);
    assert.equal(profileB.data.email, 'second@gmail.com');
  });

  it('rejects mismatched googleId for an already linked Google account', async () => {
    const linked = makeUserDoc({
      name: 'Linked User',
      email: 'linked@gmail.com',
      googleId: 'original-sub',
      role: 'customer',
    });
    userStore.set(String(linked._id), linked);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        email: 'linked@gmail.com',
        email_verified: true,
        sub: 'attacker-different-sub',
        name: 'Linked User',
      }),
    });

    const res = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'mismatch-token' },
    });
    assert.equal(res.status, 401);
  });

  it('blocks deactivated customer on both Google login and protected profile route', async () => {
    const user = makeUserDoc({
      name: 'Inactive User',
      email: 'inactive@gmail.com',
      googleId: 'sub-inactive',
      role: 'customer',
      isActive: false,
    });
    userStore.set(String(user._id), user);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        email: 'inactive@gmail.com',
        email_verified: true,
        sub: 'sub-inactive',
        name: 'Inactive User',
      }),
    });

    const loginRes = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-inactive' },
    });
    assert.equal(loginRes.status, 403);

    const token = jwt.sign({ id: user._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const profileRes = await request('/api/auth/profile', { token });
    assert.equal(profileRes.status, 403);
  });

  it('rejects missing or expired JWT on protected routes', async () => {
    const missing = await request('/api/auth/profile');
    assert.equal(missing.status, 401);

    const expiredToken = jwt.sign({ id: new mongoose.Types.ObjectId(), tv: 0 }, process.env.JWT_SECRET, {
      expiresIn: -10,
    });
    const expired = await request('/api/auth/profile', { token: expiredToken });
    assert.equal(expired.status, 401);
  });

  it('sets Cross-Origin-Opener-Policy: same-origin-allow-popups and detects audience mismatch without exposing tokens', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(
      healthRes.headers.get('cross-origin-opener-policy'),
      'same-origin-allow-popups'
    );

    const prevClientId = process.env.GOOGLE_CLIENT_ID;
    try {
      process.env.GOOGLE_CLIENT_ID = '"test-google-client-id.apps.googleusercontent.com"';

      const fakeHeader = Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url');
      const fakePayload = Buffer.from(
        JSON.stringify({
          aud: 'other-client-id.apps.googleusercontent.com',
          iss: 'https://accounts.google.com',
          exp: Math.floor(Date.now() / 1000) + 3600,
          email_verified: true,
        })
      ).toString('base64url');
      const fakeJwt = `${fakeHeader}.${fakePayload}.fakesig`;

      let receivedAudience = null;
      OAuth2Client.prototype.verifyIdToken = async ({ audience }) => {
        receivedAudience = audience;
        throw new Error('Wrong recipient, payload audience != requiredAudience');
      };

      const res = await request('/api/auth/google', {
        method: 'POST',
        body: { credential: fakeJwt },
      });
      assert.equal(receivedAudience, 'test-google-client-id.apps.googleusercontent.com');
      assert.equal(res.status, 401);
      assert.match(res.data.message, /configuration mismatch/i);
    } finally {
      process.env.GOOGLE_CLIENT_ID = prevClientId;
    }
  });
});
