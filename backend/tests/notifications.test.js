const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret-key-for-notifications';

const { createApp } = require('../server');
const User = require('../models/User');
const Notification = require('../models/Notification');
const NotificationCampaign = require('../models/NotificationCampaign');
const { createCustomerNotification } = require('../utils/customerNotifications');

let server;
let baseUrl;
const users = new Map();
const notifs = [];
const campaigns = [];

const makeToken = (user) =>
  jwt.sign({ id: user._id, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: '1h',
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

describe('Customer & Admin Notification System Tests', () => {
  let adminUser;
  let custA;
  let custB;

  before(async () => {
    adminUser = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Admin',
      email: 'admin@swara.in',
      role: 'admin',
      isActive: true,
      tokenVersion: 0,
    };
    custA = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Customer A',
      email: 'a@swara.in',
      role: 'customer',
      isActive: true,
      termsAccessStatus: 'accepted',
      tokenVersion: 0,
    };
    custB = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Customer B',
      email: 'b@swara.in',
      role: 'customer',
      isActive: true,
      termsAccessStatus: 'accepted',
      tokenVersion: 0,
    };
    users.set(String(adminUser._id), adminUser);
    users.set(String(custA._id), custA);
    users.set(String(custB._id), custB);

    User.findById = (id) => {
      const doc = users.get(String(id)) || null;
      return {
        select: async () => doc,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
    };

    User.find = (filter = {}) => {
      let list = Array.from(users.values()).filter((u) => {
        if (filter.role && u.role !== filter.role) return false;
        if (filter._id && String(u._id) !== String(filter._id)) return false;
        return true;
      });
      return {
        select: () => ({
          lean: async () => list,
        }),
        lean: async () => list,
      };
    };

    Notification.findOne = (filter = {}) => ({
      select: () => ({
        lean: async () =>
          notifs.find((n) => (filter.eventKey ? n.eventKey === filter.eventKey : false)) || null,
      }),
    });

    Notification.create = async (payload) => {
      if (payload.eventKey && notifs.some((n) => n.eventKey === payload.eventKey)) {
        const err = new Error('Duplicate');
        err.code = 11000;
        throw err;
      }
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        createdAt: new Date(),
        toObject() {
          return { ...this };
        },
      };
      notifs.push(doc);
      return doc;
    };

    const matchNotifs = (filter = {}) =>
      notifs.filter((n) => {
        if (filter.recipientRole && n.recipientRole !== filter.recipientRole) return false;
        if (filter.customerId && String(n.customerId) !== String(filter.customerId)) return false;
        if (filter.isRead !== undefined && n.isRead !== filter.isRead) return false;
        if (filter._id && String(n._id) !== String(filter._id)) return false;
        return true;
      });

    Notification.find = (filter = {}) => {
      const list = matchNotifs(filter).slice().reverse();
      return {
        sort: () => ({
          skip: (s) => ({
            limit: (l) => ({
              lean: async () => list.slice(s, s + l),
            }),
          }),
        }),
      };
    };

    Notification.countDocuments = async (filter = {}) => matchNotifs(filter).length;

    Notification.findOneAndUpdate = (filter = {}, update = {}) => ({
      lean: async () => {
        const found = matchNotifs(filter)[0];
        if (!found) return null;
        Object.assign(found, update.$set || {});
        return { ...found };
      },
    });

    Notification.updateMany = async (filter = {}, update = {}) => {
      const matched = matchNotifs(filter);
      matched.forEach((n) => Object.assign(n, update.$set || {}));
      return { modifiedCount: matched.length };
    };

    Notification.findOneAndDelete = (filter = {}) => ({
      lean: async () => {
        const idx = notifs.findIndex(
          (n) =>
            (!filter._id || String(n._id) === String(filter._id)) &&
            (!filter.customerId || String(n.customerId) === String(filter.customerId))
        );
        if (idx === -1) return null;
        return notifs.splice(idx, 1)[0];
      },
    });

    Notification.deleteMany = async (filter = {}) => {
      let removed = 0;
      for (let i = notifs.length - 1; i >= 0; i -= 1) {
        const n = notifs[i];
        const matchCust = !filter.customerId || String(n.customerId) === String(filter.customerId);
        const matchRead = filter.isRead === undefined || n.isRead === filter.isRead;
        const matchCamp = !filter.campaignId || String(n.campaignId) === String(filter.campaignId);
        if (matchCust && matchRead && matchCamp) {
          notifs.splice(i, 1);
          removed += 1;
        }
      }
      return { deletedCount: removed };
    };

    NotificationCampaign.create = async (payload) => {
      const doc = { _id: new mongoose.Types.ObjectId(), ...payload, createdAt: new Date() };
      campaigns.push(doc);
      return doc;
    };

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    notifs.length = 0;
    campaigns.length = 0;
  });

  it('rejects unauthenticated customer requests and non-admin send requests', async () => {
    const unauth = await request('/api/notifications');
    assert.equal(unauth.status, 401);

    const nonAdmin = await request('/api/admin/notifications/send', {
      method: 'POST',
      token: makeToken(custA),
      body: { title: 'Hi', message: 'Test' },
    });
    assert.equal(nonAdmin.status, 403);
  });

  it('sends manual notification to individual customer and enforces per-customer isolation', async () => {
    const sendRes = await request('/api/admin/notifications/send', {
      method: 'POST',
      token: makeToken(adminUser),
      body: {
        title: 'Festive Offer',
        message: 'Flat 15% off today!',
        category: 'Offers',
        audienceType: 'Individual Customer',
        customerId: String(custA._id),
        actionUrl: '/shop',
      },
    });
    assert.equal(sendRes.status, 201);
    assert.equal(sendRes.data.sentCount, 1);

    const listA = await request('/api/notifications', { token: makeToken(custA) });
    assert.equal(listA.status, 200);
    assert.equal(listA.data.notifications.length, 1);
    assert.equal(listA.data.unreadCount, 1);

    const listB = await request('/api/notifications', { token: makeToken(custB) });
    assert.equal(listB.status, 200);
    assert.equal(listB.data.notifications.length, 0);

    const notifId = String(listA.data.notifications[0]._id);
    const crossRead = await request(`/api/notifications/${notifId}/read`, {
      method: 'PATCH',
      token: makeToken(custB),
    });
    assert.equal(crossRead.status, 404);

    const readA = await request(`/api/notifications/${notifId}/read`, {
      method: 'PATCH',
      token: makeToken(custA),
    });
    assert.equal(readA.status, 200);
    assert.equal(readA.data.unreadCount, 0);
  });

  it('prevents duplicate automatic notifications with the same eventKey', async () => {
    const first = await createCustomerNotification({
      customerId: custA._id,
      title: 'Order Placed',
      message: 'Placed!',
      category: 'Orders',
      eventKey: 'cust:order:123:placed',
    });
    const dup = await createCustomerNotification({
      customerId: custA._id,
      title: 'Order Placed',
      message: 'Placed!',
      category: 'Orders',
      eventKey: 'cust:order:123:placed',
    });
    assert.ok(first);
    assert.equal(dup, null);
    assert.equal(notifs.length, 1);
  });
});
