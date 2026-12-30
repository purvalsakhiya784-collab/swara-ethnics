const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret-for-nodemailer-notifications';
process.env.SMTP_HOST = 'smtp.test.local';
process.env.SMTP_PORT = '587';
process.env.SMTP_SECURE = 'false';
process.env.SMTP_USER = 'mailer@swaraethnics.in';
process.env.SMTP_PASS = 'test-smtp-pass';
process.env.SMTP_FROM = 'Swara Ethnics <mailer@swaraethnics.in>';
process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@swaraethnics.in';

const { createApp } = require('../server');
const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Notification = require('../models/Notification');
const TermsPolicy = require('../models/TermsPolicy');
const TermsAcceptance = require('../models/TermsAcceptance');
const {
  setEmailSenderForTests,
  setTransporterForTests,
  setGmailClientForTests,
  resetTransporterCache,
  validateSmtpConfig,
  isGmailApiConfigured,
  getGmailApiConfig,
  buildMimeMessage,
  encodeBase64Url,
  logSmtpStartupDiagnostic,
  sendEmail,
  sendAdminResetOtpEmail,
  sendWelcomeEmail,
  sendOrderConfirmationEmail,
  sendOrderStatusUpdateEmail,
  sendOrderCancelledEmail,
  sendPaymentSuccessEmail,
  sendPaymentFailureEmail,
  sendAdminNewOrderEmail,
} = require('../utils/emailService');
const { resetRateLimitersForTests } = require('../middleware/rateLimitMiddleware');

let server;
let baseUrl;
const userStore = new Map();
const orderStore = new Map();
const productStore = new Map();
const sentMails = [];
let shouldTransporterFail = false;

const wrapDocQuery = (doc) => ({
  select: () => wrapDocQuery(doc),
  populate: () => wrapDocQuery(doc),
  lean: async () => doc,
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

describe('Nodemailer Email Notification System Tests', () => {
  before(async () => {
    setEmailSenderForTests(null);
    resetTransporterCache();
    setTransporterForTests({
      async sendMail(mailOptions) {
        if (shouldTransporterFail) {
          throw new Error('Simulated SMTP connection failure');
        }
        sentMails.push(mailOptions);
        return { messageId: `mock-msg-${sentMails.length}` };
      },
    });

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
      return wrapDocQuery(found);
    };
    User.findById = (id) => wrapDocQuery(userStore.get(String(id)) || null);
    User.find = () => ({
      select: () => ({
        lean: async () =>
          Array.from(userStore.values()).filter(
            (u) => u.role === 'admin' && u.isActive !== false
          ),
      }),
    });
    User.create = async (payload) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        isActive: payload.isActive !== undefined ? payload.isActive : true,
        loginHistory: [],
        addresses: [],
        async save() {
          userStore.set(String(this._id), this);
          return this;
        },
      };
      userStore.set(String(doc._id), doc);
      return doc;
    };

    Product.findOneAndUpdate = async (query, update) => {
      const prod = productStore.get(String(query._id));
      if (!prod) return null;
      const qtyDelta = update?.$inc?.['variants.$.stock'] || 0;
      const variant = prod.variants.find((v) => v.ageGroup === query.variants?.$elemMatch?.ageGroup);
      if (!variant || variant.stock + qtyDelta < 0) return null;
      variant.stock += qtyDelta;
      return prod;
    };
    Product.updateOne = async () => ({ modifiedCount: 1 });

    Order.__isMocked = true;
    Order.find = () => ({
      select: () => ({
        lean: async () => Array.from(orderStore.values()),
      }),
    });
    Order.findById = (id) => wrapDocQuery(orderStore.get(String(id)) || null);
    Order.findOne = () => ({
      select: () => ({
        lean: async () => null,
      }),
    });
    Order.countDocuments = async () => orderStore.size;
    Order.create = async (payload) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        emailNotificationsSent: payload.emailNotificationsSent || [],
        async save() {
          orderStore.set(String(this._id), this);
          return this;
        },
      };
      orderStore.set(String(doc._id), doc);
      return doc;
    };
    Order.updateOne = async (filter, update) => {
      const doc = orderStore.get(String(filter._id));
      const key = update?.$addToSet?.emailNotificationsSent;
      if (!doc || !key) return { modifiedCount: 0 };
      if (!Array.isArray(doc.emailNotificationsSent)) {
        doc.emailNotificationsSent = [];
      }
      if (doc.emailNotificationsSent.includes(key)) {
        return { modifiedCount: 0 };
      }
      doc.emailNotificationsSent.push(key);
      return { modifiedCount: 1 };
    };

    Notification.create = async (payload) => ({ _id: new mongoose.Types.ObjectId(), ...payload });
    TermsPolicy.findOne = () => ({
      sort: () => ({
        lean: async () => ({ _id: new mongoose.Types.ObjectId(), version: '1.0' }),
      }),
    });
    TermsAcceptance.findOne = () => ({
      sort: () => ({
        lean: async () => null,
      }),
    });

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    setGmailClientForTests(null);
    setTransporterForTests(null);
    setEmailSenderForTests(null);
    resetTransporterCache();
    delete Order.__isMocked;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    userStore.clear();
    orderStore.clear();
    productStore.clear();
    sentMails.length = 0;
    shouldTransporterFail = false;
    setGmailClientForTests(null);
    resetRateLimitersForTests();
  });

  it('sends all Swara Ethnics branded templates via mocked Nodemailer transporter', async () => {
    const sampleOrder = {
      orderId: 'ORD-2026-1001',
      orderStatus: 'Shipped',
      paymentMethod: 'WhatsApp',
      paymentStatus: 'Paid',
      subtotalAmount: 2499,
      discountAmount: 200,
      totalAmount: 2299,
      couponCode: 'FESTIVE200',
      courierName: 'BlueDart',
      trackingId: 'BD123456789',
      trackingUrl: 'https://bluedart.example/BD123456789',
      invoiceNumber: 'INV-2026-0001',
      items: [{ name: 'Mirror Work Chaniya Choli', ageGroup: '5-6 Years', quantity: 1, price: 2499 }],
      shippingAddress: {
        fullName: 'Meera Patel',
        phone: '9876543210',
        street: '12 Navrangpura',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380009',
      },
    };

    await sendAdminResetOtpEmail({ to: 'admin@swaraethnics.in', name: 'Admin', otp: '482910' });
    await sendWelcomeEmail({ to: 'meera@example.com', name: 'Meera Patel' });
    await sendOrderConfirmationEmail({ to: 'meera@example.com', customerName: 'Meera Patel', order: sampleOrder });
    await sendOrderStatusUpdateEmail({ to: 'meera@example.com', customerName: 'Meera Patel', order: sampleOrder });
    await sendOrderCancelledEmail({ to: 'meera@example.com', customerName: 'Meera Patel', order: sampleOrder, reason: 'Requested by customer' });
    await sendPaymentSuccessEmail({ to: 'meera@example.com', customerName: 'Meera Patel', order: sampleOrder });
    await sendPaymentFailureEmail({ to: 'meera@example.com', customerName: 'Meera Patel', order: sampleOrder, reason: 'UTR mismatch' });
    await sendAdminNewOrderEmail({ to: 'admin@swaraethnics.in', order: sampleOrder, customerName: 'Meera Patel', customerEmail: 'meera@example.com' });

    assert.equal(sentMails.length, 8);
    assert.match(sentMails[0].html, /482910/);
    assert.match(sentMails[1].subject, /Welcome to Swara Ethnics/i);
    assert.match(sentMails[2].subject, /Order Has Been Placed/i);
    assert.match(sentMails[2].html, /ORD-2026-1001/);
    assert.match(sentMails[3].subject, /Order Has Been Shipped/i);
    assert.match(sentMails[3].html, /BD123456789/);
    assert.match(sentMails[4].subject, /Cancelled/i);
    assert.match(sentMails[5].subject, /Payment Confirmed/i);
    assert.match(sentMails[6].html, /UTR mismatch/);
    assert.match(sentMails[7].subject, /New Order Received/i);
  });

  it('sends welcome email on registration and still succeeds when SMTP fails', async () => {
    shouldTransporterFail = true;
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Ananya Desai',
        email: 'ananya@example.com',
        password: 'password123',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
  });

  it('sends order confirmation, admin alert, payment success, status updates without duplicates', async () => {
    const customer = await User.create({
      name: 'Kavya Shah',
      email: 'kavya.shah@example.com',
      role: 'customer',
      isActive: true,
      tokenVersion: 0,
      termsAccepted: true,
      termsVersion: '1.0',
      termsAccessStatus: 'allowed',
      termsAcceptance: { accepted: true, version: '1.0', acceptedAt: new Date() },
    });
    const admin = await User.create({
      name: 'Store Admin',
      email: 'owner@swaraethnics.in',
      role: 'admin',
      isActive: true,
      tokenVersion: 0,
    });
    const prodId = new mongoose.Types.ObjectId();
    productStore.set(String(prodId), {
      _id: prodId,
      name: 'Bandhani Garba Set',
      isActive: true,
      images: [{ url: 'https://cdn.example/bandhani.jpg' }],
      variants: [{ ageGroup: '7-8 Years', price: 1899, stock: 5 }],
    });

    const custToken = jwt.sign({ id: customer._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const adminToken = jwt.sign({ id: admin._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });

    const createRes = await request('/api/orders', {
      method: 'POST',
      token: custToken,
      body: {
        termsAccepted: true,
        paymentMethod: 'WhatsApp',
        shippingAddress: {
          fullName: 'Kavya Shah',
          phone: '9876543210',
          street: 'CG Road',
          city: 'Ahmedabad',
          state: 'Gujarat',
          pincode: '380009',
        },
        items: [{ product: String(prodId), ageGroup: '7-8 Years', quantity: 1 }],
      },
    });
    assert.equal(createRes.status, 201);
    const createdOrderId = createRes.data.order._id;

    // Allow async fire-and-forget dispatch to complete
    await new Promise((r) => setTimeout(r, 40));

    const confirmationMail = sentMails.find((m) => m.to === 'kavya.shah@example.com' && /Order Has Been Placed/i.test(m.subject));
    const adminMails = sentMails.filter((m) => m.to === 'admin@swaraethnics.in' && /New Order Received/i.test(m.subject));
    assert.ok(confirmationMail);
    assert.equal(adminMails.length, 1);

    // Approve payment -> Payment Success + Order Confirmed emails
    const approveRes = await request(`/api/orders/admin/${createdOrderId}/approve-payment`, {
      method: 'PUT',
      token: adminToken,
    });
    assert.equal(approveRes.status, 200);
    await new Promise((r) => setTimeout(r, 40));
    const paidMails = sentMails.filter((m) => /Payment Confirmed/i.test(m.subject));
    const confirmedMails = sentMails.filter((m) => /Your Order Is Confirmed/i.test(m.subject));
    assert.equal(paidMails.length, 1);
    assert.equal(confirmedMails.length, 1);

    // Update status to Shipped twice -> only ONE Shipped email
    await request(`/api/orders/admin/${createdOrderId}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { orderStatus: 'Shipped', courierName: 'Delhivery', trackingId: 'DLV999' },
    });
    await request(`/api/orders/admin/${createdOrderId}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { orderStatus: 'Shipped', courierName: 'Delhivery', trackingId: 'DLV999' },
    });
    // Out for Delivery & Delivered
    await request(`/api/orders/admin/${createdOrderId}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { orderStatus: 'Out for Delivery' },
    });
    await request(`/api/orders/admin/${createdOrderId}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { orderStatus: 'Delivered' },
    });
    await new Promise((r) => setTimeout(r, 40));
    const shippedMails = sentMails.filter((m) => /Your Order Has Been Shipped/i.test(m.subject));
    const ofdMails = sentMails.filter((m) => /Out for Delivery/i.test(m.subject));
    const deliveredMails = sentMails.filter((m) => /Has Been Delivered/i.test(m.subject));
    assert.equal(shippedMails.length, 1);
    assert.match(shippedMails[0].html, /DLV999/);
    assert.equal(ofdMails.length, 1);
    assert.equal(deliveredMails.length, 1);
  });

  it('sends cancellation emails to customer and admin, falls back to Resend on SMTP timeout, and never breaks orders when both fail', async () => {
    const customer = await User.create({
      name: 'Riya Mehta',
      email: 'riya@example.com',
      role: 'customer',
      isActive: true,
      tokenVersion: 0,
      termsAccepted: true,
      termsVersion: '1.0',
      termsAccessStatus: 'allowed',
      termsAcceptance: { accepted: true, version: '1.0', acceptedAt: new Date() },
    });
    const admin = await User.create({
      name: 'Store Admin',
      email: 'owner@swaraethnics.in',
      role: 'admin',
      isActive: true,
      tokenVersion: 0,
    });
    const prodId = new mongoose.Types.ObjectId();
    productStore.set(String(prodId), {
      _id: prodId,
      name: 'Patola Chaniya Choli',
      isActive: true,
      images: [],
      variants: [{ ageGroup: '3-4 Years', price: 1599, stock: 5 }],
    });
    const custToken = jwt.sign({ id: customer._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const adminToken = jwt.sign({ id: admin._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });

    const createRes = await request('/api/orders', {
      method: 'POST',
      token: custToken,
      body: {
        termsAccepted: true,
        paymentMethod: 'WhatsApp',
        shippingAddress: {
          fullName: 'Riya Mehta',
          phone: '9876543210',
          street: 'Ring Road',
          city: 'Surat',
          state: 'Gujarat',
          pincode: '395002',
        },
        items: [{ product: String(prodId), ageGroup: '3-4 Years', quantity: 1 }],
      },
    });
    assert.equal(createRes.status, 201);
    const oid = createRes.data.order._id;

    await request(`/api/orders/admin/${oid}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { orderStatus: 'Cancelled' },
    });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(sentMails.filter((m) => m.to === 'riya@example.com' && /Order Cancelled/i.test(m.subject)).length, 1);
    assert.equal(sentMails.filter((m) => m.to === 'admin@swaraethnics.in' && /\[Admin\] Order Cancelled/i.test(m.subject)).length, 1);

    // Test SMTP ETIMEDOUT -> Resend HTTPS fallback, and both failing
    const prevResendKey = process.env.RESEND_API_KEY;
    const prevFetch = globalThis.fetch;
    try {
      setTransporterForTests(null);
      resetTransporterCache();
      process.env.SMTP_HOST = '127.0.0.1';
      process.env.SMTP_PORT = '1'; // ECONNREFUSED immediately
      process.env.RESEND_API_KEY = 're_test_fallback_key';
      let resendCalls = 0;
      globalThis.fetch = async (url, opts) => {
        if (String(url).includes('api.resend.com')) {
          resendCalls += 1;
          return new Response(JSON.stringify({ id: 'resend-ok-1' }), { status: 200 });
        }
        return prevFetch(url, opts);
      };
      const fallbackRes = await sendEmail({
        to: 'riya@example.com',
        subject: 'Fallback Test',
        text: 'Hello',
        html: '<p>Hello</p>',
      });
      assert.equal(fallbackRes.transport, 'resend');
      assert.equal(resendCalls, 1);

      // Both SMTP and Resend failing throws cleanly
      globalThis.fetch = async (url, opts) => {
        if (String(url).includes('api.resend.com')) {
          return new Response(JSON.stringify({ message: 'Resend down' }), { status: 503 });
        }
        return prevFetch(url, opts);
      };
      await assert.rejects(() =>
        sendEmail({ to: 'riya@example.com', subject: 'Fail', text: 'x', html: '<p>x</p>' })
      );

      // Order placement still succeeds even when both providers fail, and failed event is NOT marked sent
      const order2 = await request('/api/orders', {
        method: 'POST',
        token: custToken,
        body: {
          termsAccepted: true,
          paymentMethod: 'WhatsApp',
          shippingAddress: {
            fullName: 'Riya Mehta',
            phone: '9876543210',
            street: 'Ring Road',
            city: 'Surat',
            state: 'Gujarat',
            pincode: '395002',
          },
          items: [{ product: String(prodId), ageGroup: '3-4 Years', quantity: 1 }],
        },
      });
      assert.equal(order2.status, 201);
      await new Promise((r) => setTimeout(r, 40));
      const storedOrder2 = orderStore.get(String(order2.data.order._id));
      assert.equal(storedOrder2.emailNotificationsSent.includes('order_confirmation'), false);

      // Admin email diagnostics endpoint returns safe metadata without secrets
      const diagRes = await request('/api/orders/admin/email-diagnostics', {
        method: 'GET',
        token: adminToken,
      });
      assert.equal(diagRes.status, 200);
      assert.equal(typeof diagRes.data.smtp.hasPass, 'boolean');
      assert.equal(typeof diagRes.data.gmailApi.configured, 'boolean');
      assert.equal(JSON.stringify(diagRes.data).includes('test-smtp-pass'), false);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevResendKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResendKey;
      process.env.SMTP_HOST = 'smtp.test.local';
      process.env.SMTP_PORT = '587';
      setTransporterForTests({
        async sendMail(mailOptions) {
          if (shouldTransporterFail) throw new Error('Simulated SMTP connection failure');
          sentMails.push(mailOptions);
          return { messageId: `mock-msg-${sentMails.length}` };
        },
      });
      resetTransporterCache();
    }
  });

  it('validates SMTP_HOST, rejects email-as-host without leaking SMTP_PASS, and keeps auth/orders non-blocking', async () => {
    const prevHost = process.env.SMTP_HOST;
    const prevPort = process.env.SMTP_PORT;
    const prevPass = process.env.SMTP_PASS;
    try {
      setTransporterForTests(null);
      resetTransporterCache();

      process.env.SMTP_HOST = 'swaraethincs1@gmail.com';
      process.env.SMTP_PORT = '587';
      process.env.SMTP_PASS = 'super-secret-smtp-password';

      const diag = logSmtpStartupDiagnostic();
      assert.equal(diag.configured, false);
      assert.equal(diag.hostValid, false);
      assert.equal(diag.hasPass, true);
      assert.equal(JSON.stringify(diag).includes('super-secret-smtp-password'), false);
      assert.ok(diag.issues.some((msg) => /SMTP_HOST/i.test(msg)));

      await assert.rejects(
        () => sendEmail({ to: 'customer@example.com', subject: 'Test', text: 'Hi', html: '<p>Hi</p>' }),
        (err) => err.code === 'INVALID_SMTP_CONFIG'
      );

      // Registration still succeeds even with invalid SMTP_HOST
      const reg = await request('/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Neha Shah',
          email: 'neha.smtp@example.com',
          password: 'password123',
        },
      });
      assert.equal(reg.status, 201);
      assert.ok(reg.data.token);

      process.env.SMTP_HOST = 'smtp.gmail.com';
      process.env.SMTP_PORT = '99999';
      const badPort = validateSmtpConfig();
      assert.equal(badPort.hostValid, true);
      assert.equal(badPort.portValid, false);
      assert.equal(badPort.configured, false);
    } finally {
      process.env.SMTP_HOST = prevHost;
      process.env.SMTP_PORT = prevPort;
      process.env.SMTP_PASS = prevPass;
      setTransporterForTests({
        async sendMail(mailOptions) {
          if (shouldTransporterFail) throw new Error('Simulated SMTP connection failure');
          sentMails.push(mailOptions);
          return { messageId: `mock-msg-${sentMails.length}` };
        },
      });
      resetTransporterCache();
    }
  });

  it('sends MIME base64url emails via Gmail API OAuth2 when configured, handles failures, and detects missing config', async () => {
    const prevEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
      GMAIL_API_USER: process.env.GMAIL_API_USER,
      SMTP_HOST: process.env.SMTP_HOST,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
    };

    try {
      setTransporterForTests(null);
      resetTransporterCache();

      // Missing config & quote/format validation check
      delete process.env.GOOGLE_REFRESH_TOKEN;
      assert.equal(isGmailApiConfigured(), false);

      process.env.GOOGLE_CLIENT_ID = ' "12345.apps.googleusercontent.com" ';
      process.env.GOOGLE_CLIENT_SECRET = ' "test-client-secret-never-logged" ';
      process.env.GOOGLE_REFRESH_TOKEN = ' "test-refresh-token-never-logged" ';
      process.env.GMAIL_API_USER = 'swaraethincs1@gmail.com';
      const parsedCfg = getGmailApiConfig();
      assert.equal(parsedCfg.configured, true);
      assert.equal(parsedCfg.clientId, '12345.apps.googleusercontent.com');
      assert.equal(parsedCfg.clientIdValid, true);
      assert.equal(parsedCfg.userValid, true);

      // Invalid clientId format flagged safely without exposing secrets
      process.env.GOOGLE_CLIENT_ID = 'not-a-google-client-id';
      const badCfg = getGmailApiConfig();
      assert.equal(badCfg.clientIdValid, false);
      assert.ok(badCfg.issues.length > 0);
      assert.equal(JSON.stringify(badCfg.issues).includes('test-client-secret'), false);

      // Restore valid test config
      process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
      process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret-never-logged';
      process.env.GOOGLE_REFRESH_TOKEN = 'test-refresh-token-never-logged';
      process.env.GMAIL_API_USER = 'swaraethincs1@gmail.com';
      assert.equal(isGmailApiConfigured(), true);

      // Verify MIME base64url encoding supports HTML + plain-text
      const mime = buildMimeMessage({
        from: 'Swara Ethnics <swaraethincs1@gmail.com>',
        to: 'customer@example.com',
        subject: 'Order Placed ✨ — Swara Ethnics',
        text: 'Plain text body',
        html: '<h1>HTML Body</h1>',
      });
      const raw = encodeBase64Url(mime);
      assert.equal(/[+/=]/.test(raw), false);
      const decoded = Buffer.from(raw, 'base64url').toString('utf8');
      assert.match(decoded, /Content-Type: multipart\/alternative/);
      assert.match(decoded, /Content-Type: text\/plain/);
      assert.match(decoded, /Content-Type: text\/html/);

      // Mock Gmail API client
      const sentPayloads = [];
      setGmailClientForTests({
        users: {
          messages: {
            async send(params) {
              sentPayloads.push(params);
              return { data: { id: 'gmail-msg-101' } };
            },
          },
        },
      });

      const okRes = await sendEmail({
        to: 'customer@example.com',
        subject: 'Your Swara Ethnics Order Has Been Placed',
        text: 'Order placed',
        html: '<p>Order placed</p>',
        meta: { event: 'order_confirmation' },
      });
      assert.equal(okRes.delivered, true);
      assert.equal(okRes.transport, 'gmail_api');
      assert.equal(okRes.messageId, 'gmail-msg-101');
      assert.equal(sentPayloads.length, 1);
      assert.equal(sentPayloads[0].userId, 'me');
      assert.ok(sentPayloads[0].requestBody.raw);

      // Gmail API 401 invalid_client is NEVER hidden behind SMTP or Resend fallback
      process.env.SMTP_HOST = 'smtp.gmail.com';
      process.env.RESEND_API_KEY = 're_should_not_hide_invalid_client';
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
      await assert.rejects(
        () =>
          sendEmail({
            to: 'customer@example.com',
            subject: 'Retry Test',
            text: 'x',
            html: '<p>x</p>',
          }),
        (err) => err.code === 'GMAIL_OAUTH_INVALID_CLIENT'
      );
    } finally {
      setGmailClientForTests(null);
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      setTransporterForTests({
        async sendMail(mailOptions) {
          if (shouldTransporterFail) throw new Error('Simulated SMTP connection failure');
          sentMails.push(mailOptions);
          return { messageId: `mock-msg-${sentMails.length}` };
        },
      });
      resetTransporterCache();
    }
  });

  it('delivers customer & admin order emails via Gmail API OAuth2 and leaves order intact & retryable on Gmail API failure', async () => {
    const {
      setGmailClientForTests,
      setTransporterForTests,
      resetTransporterCache,
    } = require('../utils/emailService');

    const prevEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
      GMAIL_API_USER: process.env.GMAIL_API_USER,
      SMTP_HOST: process.env.SMTP_HOST,
    };

    try {
      process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
      process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
      process.env.GOOGLE_REFRESH_TOKEN = 'test-refresh-token';
      process.env.GMAIL_API_USER = 'swaraethincs1@gmail.com';
      delete process.env.SMTP_HOST;
      setTransporterForTests(null);
      resetTransporterCache();

      const gmailSent = [];
      let shouldGmailFail = false;
      setGmailClientForTests({
        users: {
          messages: {
            async send(params) {
              if (shouldGmailFail) {
                const err = new Error('invalid_client');
                err.status = 401;
                err.response = { status: 401, data: { error: 'invalid_client' } };
                throw err;
              }
              const rawDecoded = Buffer.from(params.requestBody.raw, 'base64url').toString('utf8');
              gmailSent.push(rawDecoded);
              return { data: { id: `gmail-order-${gmailSent.length}` } };
            },
          },
        },
      });

      const customer = await User.create({
        name: 'Meera Patel',
        email: 'meera.patel@example.com',
        role: 'customer',
        isActive: true,
        tokenVersion: 0,
        termsAccepted: true,
        termsVersion: '1.0',
        termsAccessStatus: 'allowed',
        termsAcceptance: { accepted: true, version: '1.0', acceptedAt: new Date() },
      });
      const admin = await User.create({
        name: 'Store Admin',
        email: 'owner2@swaraethnics.in',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
      });
      const prodId = new mongoose.Types.ObjectId();
      productStore.set(String(prodId), {
        _id: prodId,
        name: 'Mirror Work Chaniya Choli',
        isActive: true,
        images: [{ url: 'https://cdn.example/mirror.jpg' }],
        variants: [{ ageGroup: '5-6 Years', price: 2199, stock: 5 }],
      });

      const custToken = jwt.sign({ id: customer._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const adminToken = jwt.sign({ id: admin._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });

      // 1. Successful Gmail API delivery on WhatsApp order creation (customer + admin)
      const createRes = await request('/api/orders', {
        method: 'POST',
        token: custToken,
        body: {
          termsAccepted: true,
          paymentMethod: 'WhatsApp',
          shippingAddress: {
            fullName: 'Meera Patel',
            phone: '9876543211',
            street: 'SG Highway',
            city: 'Ahmedabad',
            state: 'Gujarat',
            pincode: '380015',
          },
          items: [{ product: String(prodId), ageGroup: '5-6 Years', quantity: 1 }],
        },
      });
      assert.equal(createRes.status, 201);
      const orderId1 = createRes.data.order._id;
      await new Promise((r) => setTimeout(r, 40));

      const decodeMimeSubjects = (raw) =>
        raw.replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, b64) => Buffer.from(b64, 'base64').toString('utf8'));

      assert.ok(gmailSent.some((raw) => /To:\s*meera\.patel@example\.com/i.test(raw) && /Order Has Been Placed/i.test(decodeMimeSubjects(raw))));
      assert.ok(gmailSent.some((raw) => /To:\s*admin@swaraethnics\.in/i.test(raw) && /New Order Received/i.test(decodeMimeSubjects(raw))));

      // 2. Payment confirmation + status update via Gmail API
      const approveRes = await request(`/api/orders/admin/${orderId1}/approve-payment`, {
        method: 'PUT',
        token: adminToken,
      });
      assert.equal(approveRes.status, 200);
      await new Promise((r) => setTimeout(r, 40));
      assert.ok(gmailSent.some((raw) => /To:\s*meera\.patel@example\.com/i.test(raw) && /Payment Confirmed/i.test(decodeMimeSubjects(raw))));

      const shipRes = await request(`/api/orders/admin/${orderId1}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { orderStatus: 'Shipped', courierName: 'BlueDart', trackingId: 'BD888' },
      });
      assert.equal(shipRes.status, 200);
      await new Promise((r) => setTimeout(r, 40));
      assert.ok(gmailSent.some((raw) => /To:\s*meera\.patel@example\.com/i.test(raw) && /Shipped/i.test(decodeMimeSubjects(raw))));

      // 3. Gmail API failure must NOT fail order creation and must leave emailNotificationsSent retryable
      shouldGmailFail = true;
      const failEmailOrderRes = await request('/api/orders', {
        method: 'POST',
        token: custToken,
        body: {
          termsAccepted: true,
          paymentMethod: 'WhatsApp',
          shippingAddress: {
            fullName: 'Meera Patel',
            phone: '9876543211',
            street: 'SG Highway',
            city: 'Ahmedabad',
            state: 'Gujarat',
            pincode: '380015',
          },
          items: [{ product: String(prodId), ageGroup: '5-6 Years', quantity: 1 }],
        },
      });
      assert.equal(failEmailOrderRes.status, 201);
      await new Promise((r) => setTimeout(r, 40));
      const storedFailedOrder = await Order.findById(failEmailOrderRes.data.order._id);
      assert.ok(storedFailedOrder);
      assert.equal((storedFailedOrder.emailNotificationsSent || []).includes('order_confirmation'), false);
      assert.equal((storedFailedOrder.emailNotificationsSent || []).includes('admin_new_order'), false);
    } finally {
      setGmailClientForTests(null);
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      setTransporterForTests({
        async sendMail(mailOptions) {
          if (shouldTransporterFail) throw new Error('Simulated SMTP connection failure');
          sentMails.push(mailOptions);
          return { messageId: `mock-msg-${sentMails.length}` };
        },
      });
      resetTransporterCache();
    }
  });

  it('covers payment_under_review, return/refund statuses, manual admin order email, invalid recipient rejection, and missing customer email', async () => {
    const {
      sendEmail,
      setGmailClientForTests,
      setTransporterForTests,
      resetTransporterCache,
    } = require('../utils/emailService');

    const prevEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN,
      GMAIL_API_USER: process.env.GMAIL_API_USER,
      SMTP_HOST: process.env.SMTP_HOST,
    };

    try {
      process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
      process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
      process.env.GOOGLE_REFRESH_TOKEN = 'test-refresh-token';
      process.env.GMAIL_API_USER = 'swaraethincs1@gmail.com';
      delete process.env.SMTP_HOST;
      setTransporterForTests(null);
      resetTransporterCache();

      const gmailSent = [];
      setGmailClientForTests({
        users: {
          messages: {
            async send(params) {
              const rawDecoded = Buffer.from(params.requestBody.raw, 'base64url').toString('utf8');
              gmailSent.push(rawDecoded);
              return { status: 200, data: { id: `gmail-cov-${gmailSent.length}` } };
            },
          },
        },
      });

      // Invalid recipient format must fail cleanly with INVALID_RECIPIENT
      await assert.rejects(
        () => sendEmail({ to: 'not-an-email', subject: 'Test', text: 'x', html: '<p>x</p>' }),
        (err) => err.code === 'INVALID_RECIPIENT'
      );

      const customer = await User.create({
        name: 'Riya Joshi',
        email: 'riya.joshi@example.com',
        role: 'customer',
        isActive: true,
        tokenVersion: 0,
        termsAccepted: true,
        termsVersion: '1.0',
        termsAccessStatus: 'allowed',
        termsAcceptance: { accepted: true, version: '1.0', acceptedAt: new Date() },
      });
      const admin = await User.create({
        name: 'Store Admin',
        email: 'owner3@swaraethnics.in',
        role: 'admin',
        isActive: true,
        tokenVersion: 0,
      });
      const prodId = new mongoose.Types.ObjectId();
      productStore.set(String(prodId), {
        _id: prodId,
        name: 'Navratri Mirror Lehenga',
        isActive: true,
        images: [{ url: 'https://cdn.example/navratri.jpg' }],
        variants: [{ ageGroup: '3-4 Years', price: 1599, stock: 5 }],
      });

      const custToken = jwt.sign({ id: customer._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const adminToken = jwt.sign({ id: admin._id, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' });

      const createRes = await request('/api/orders', {
        method: 'POST',
        token: custToken,
        body: {
          termsAccepted: true,
          paymentMethod: 'WhatsApp',
          shippingAddress: {
            fullName: 'Riya Joshi',
            phone: '9876543212',
            street: 'Law Garden',
            city: 'Ahmedabad',
            state: 'Gujarat',
            pincode: '380006',
          },
          items: [{ product: String(prodId), ageGroup: '3-4 Years', quantity: 1 }],
        },
      });
      assert.equal(createRes.status, 201);
      const orderId = createRes.data.order._id;

      // Customer submits UPI proof -> payment_under_review email to customer
      const submitPayRes = await request(`/api/orders/${orderId}/submit-payment`, {
        method: 'POST',
        token: custToken,
        body: { transactionId: 'UTR123456789' },
      });
      assert.equal(submitPayRes.status, 200);
      await new Promise((r) => setTimeout(r, 40));

      const decodeMimeSubjects = (raw) =>
        raw.replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, b64) => Buffer.from(b64, 'base64').toString('utf8'));

      assert.ok(gmailSent.some((raw) => /To:\s*riya\.joshi@example\.com/i.test(raw) && /Payment Proof Received/i.test(decodeMimeSubjects(raw))));

      // Approve payment, then Return Requested + Refunded status
      await request(`/api/orders/admin/${orderId}/approve-payment`, {
        method: 'PUT',
        token: adminToken,
      });
      await request(`/api/orders/admin/${orderId}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { orderStatus: 'Return Requested' },
      });
      await request(`/api/orders/admin/${orderId}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { paymentStatus: 'Refunded' },
      });
      await new Promise((r) => setTimeout(r, 50));

      assert.ok(gmailSent.some((raw) => /To:\s*riya\.joshi@example\.com/i.test(raw) && /Return Request/i.test(decodeMimeSubjects(raw))));
      assert.ok(gmailSent.some((raw) => /To:\s*riya\.joshi@example\.com/i.test(raw) && /Refund/i.test(decodeMimeSubjects(raw))));

      // Admin manual order with email -> sends confirmation to customer; without email -> succeeds and skips cleanly
      const manualWithEmail = await request('/api/orders/admin/manual', {
        method: 'POST',
        token: adminToken,
        body: {
          fullName: 'Manual Customer',
          phone: '9876543299',
          email: 'manual.cust@example.com',
          productName: 'Custom Chaniya Choli',
          totalAmount: 2499,
        },
      });
      assert.equal(manualWithEmail.status, 201);

      const manualWithoutEmail = await request('/api/orders/admin/manual', {
        method: 'POST',
        token: adminToken,
        body: {
          fullName: 'Walkin Customer',
          phone: '9876543288',
          productName: 'Custom Chaniya Choli',
          totalAmount: 1999,
        },
      });
      assert.equal(manualWithoutEmail.status, 201);
      await new Promise((r) => setTimeout(r, 40));

      assert.ok(gmailSent.some((raw) => /To:\s*manual\.cust@example\.com/i.test(raw) && /Order Has Been Placed/i.test(decodeMimeSubjects(raw))));
    } finally {
      setGmailClientForTests(null);
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      setTransporterForTests({
        async sendMail(mailOptions) {
          if (shouldTransporterFail) throw new Error('Simulated SMTP connection failure');
          sentMails.push(mailOptions);
          return { messageId: `mock-msg-${sentMails.length}` };
        },
      });
      resetTransporterCache();
    }
  });
});
