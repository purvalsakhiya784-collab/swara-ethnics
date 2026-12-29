const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-unified-customer-auth';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
process.env.ENFORCE_SESSION_ID = 'true';

const { createApp } = require('../server');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const TermsAcceptance = require('../models/TermsAcceptance');
const { setEmailSenderForTests } = require('../utils/emailService');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
let originalVerifyIdToken;
const userStore = new Map();
const sessionStore = new Map();
const sentEmails = [];

const makeUserDoc = (data) => {
  let passwordHash = data.password ? bcrypt.hashSync(data.password, 4) : '';
  const doc = {
    _id: data._id || new mongoose.Types.ObjectId(),
    name: data.name,
    firstName: data.firstName || '',
    lastName: data.lastName || '',
    username: data.username ? String(data.username).toLowerCase().trim() : undefined,
    email: String(data.email).toLowerCase().trim(),
    phone: data.phone || '',
    googleId: data.googleId || '',
    avatar: data.avatar || '',
    role: data.role || 'customer',
    authProviders: data.authProviders || [],
    isEmailVerified: data.isEmailVerified !== undefined ? data.isEmailVerified : true,
    emailVerifiedAt: data.emailVerifiedAt || null,
    emailOtpHash: data.emailOtpHash || '',
    emailOtpExpiresAt: data.emailOtpExpiresAt || null,
    emailOtpAttempts: data.emailOtpAttempts || 0,
    emailOtpLockedUntil: data.emailOtpLockedUntil || null,
    emailOtpLastSentAt: data.emailOtpLastSentAt || null,
    isActive: data.isActive !== undefined ? data.isActive : true,
    tokenVersion: 0,
    loginHistory: [],
    addresses: [],
    termsAccepted: Boolean(data.termsAccepted),
    termsAcceptance: data.termsAcceptance || { accepted: false },
    createdAt: data.createdAt || new Date(),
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

describe('Unified Customer Account (Email OTP + Google OAuth) & Admin RBAC Tests', () => {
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

    User.deleteOne = async (query) => {
      if (query?._id) userStore.delete(String(query._id));
      return { deletedCount: 1 };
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
    setEmailSenderForTests(null);
    delete process.env.ENFORCE_SESSION_ID;
    delete UserSession.__isMocked;
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    sessionStore.clear();
    sentEmails.length = 0;
    resetRateLimitersForTests();
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
    setEmailSenderForTests(async (mail) => {
      sentEmails.push(mail);
    });
  });

  it('registers customer directly without Email OTP, issues JWT/UserSession, allows password login, and links Google without overwriting canonical name', async () => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Priya',
        lastName: 'Sharma',
        username: 'priya_s',
        email: '  Priya@Gmail.com ',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.requiresEmailVerification, undefined);
    assert.equal(reg.data.isEmailVerified, false);
    assert.equal(reg.data.emailVerifiedAt, null);
    assert.equal(reg.data.name, 'Priya Sharma');
    assert.deepEqual(reg.data.authProviders, ['email']);
    assert.ok(reg.data.token);
    assert.ok(reg.data.sessionId);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].event, 'welcome');
    assert.equal(sentEmails[0].otp, undefined);
    assert.equal(sessionStore.size, 1);

    // Normal email/password login works immediately
    const loginRes = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya@gmail.com', password: 'password123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
    assert.equal(loginRes.data.name, 'Priya Sharma');

    // Google login links to the SAME customer record and preserves canonical name ("Priya Sharma")
    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-priya-1',
        email: 'priya@gmail.com',
        email_verified: true,
        name: 'Priya Google Profile',
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    });
    const linkedGoogle = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-priya' },
    });
    assert.equal(linkedGoogle.status, 200);
    assert.equal(userStore.size, 1);
    assert.equal(linkedGoogle.data._id, reg.data._id);
    assert.equal(linkedGoogle.data.name, 'Priya Sharma');
    assert.equal(linkedGoogle.data.isEmailVerified, true);
    assert.deepEqual(linkedGoogle.data.authProviders.sort(), ['email', 'google']);
  });

  it('prevents duplicate accounts on email or Google registration', async () => {
    const first = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Diya Joshi',
        email: 'diya@example.com',
        password: 'password123',
      },
    });
    assert.equal(first.status, 201);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].event, 'welcome');
    assert.equal(sentEmails[0].otp, undefined);

    // Duplicate email registration rejected immediately
    const dupEmail = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Diya Clone',
        email: 'diya@example.com',
        password: 'password456',
      },
    });
    assert.equal(dupEmail.status, 400);

    // Google registration creates verified customer cleanly
    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-kavya-2',
        email: 'kavya@gmail.com',
        email_verified: true,
        name: 'Kavya Patel',
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    });
    const gReg = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'tok-kavya' },
    });
    assert.equal(gReg.status, 200);
    assert.equal(gReg.data.role, 'customer');
    assert.equal(gReg.data.isEmailVerified, true);
    assert.deepEqual(gReg.data.authProviders, ['google']);

    // Duplicate email registration rejected for already-verified Google account
    const dupReg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Kavya Clone',
        email: 'kavya@gmail.com',
        password: 'password123',
      },
    });
    assert.equal(dupReg.status, 400);
  });

  it('keeps Admin login and RBAC separate from customers', async () => {
    await User.create({
      name: 'Customer',
      email: 'cust@example.com',
      password: 'password123',
      role: 'customer',
      isEmailVerified: true,
    });
    await User.create({
      name: 'Store Admin',
      email: 'admin@swaraethnics.com',
      password: 'adminPassword123',
      role: 'admin',
      isEmailVerified: true,
    });

    const custToAdmin = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'cust@example.com', password: 'password123' },
    });
    assert.equal(custToAdmin.status, 403);

    const adminOk = await request('/api/auth/admin/login', {
      method: 'POST',
      body: { email: 'admin@swaraethnics.com', password: 'adminPassword123' },
    });
    assert.equal(adminOk.status, 200);
    assert.equal(adminOk.data.role, 'admin');
  });
});
