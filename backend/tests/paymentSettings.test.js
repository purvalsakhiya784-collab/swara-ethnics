const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { PaymentSettings } = require('../models/PaymentSettings');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Notification = require('../models/Notification');
const TermsPolicy = require('../models/TermsPolicy');
const {
  getPublicPaymentSettings,
  getAdminPaymentSettings,
  updateAdminPaymentSettings,
} = require('../controllers/paymentSettingsController');
const { createOrder } = require('../controllers/orderController');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  headers: {},
  set(h) {
    Object.assign(this.headers, h);
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

describe('Admin Payment Settings & Checkout Validation Tests', () => {
  let origFindOne;
  let origCreate;
  let origProductFindOneAndUpdate;
  let origOrderFind;
  let origOrderCountDocuments;
  let origOrderCreate;
  let origNotificationCreate;
  let origTermsFindOne;

  beforeEach(() => {
    origFindOne = PaymentSettings.findOne;
    origCreate = PaymentSettings.create;
    origProductFindOneAndUpdate = Product.findOneAndUpdate;
    origOrderFind = Order.find;
    origOrderCountDocuments = Order.countDocuments;
    origOrderCreate = Order.create;
    origNotificationCreate = Notification.create;
    origTermsFindOne = TermsPolicy.findOne;
  });

  afterEach(() => {
    PaymentSettings.findOne = origFindOne;
    PaymentSettings.create = origCreate;
    Product.findOneAndUpdate = origProductFindOneAndUpdate;
    Order.find = origOrderFind;
    Order.countDocuments = origOrderCountDocuments;
    Order.create = origOrderCreate;
    Notification.create = origNotificationCreate;
    TermsPolicy.findOne = origTermsFindOne;
  });

  it('persists all COD and WhatsApp combinations and returns them via public endpoint', async () => {
    const store = {
      key: 'default',
      codEnabled: false,
      whatsappEnabled: true,
      razorpayEnabled: false,
      updatedAt: new Date(),
      async save() {
        this.updatedAt = new Date();
        return this;
      },
    };

    PaymentSettings.findOne = () => {
      const q = {
        lean: async () => ({ ...store }),
        then: (resolve, reject) => Promise.resolve(store).then(resolve, reject),
      };
      return q;
    };

    const combos = [
      { codEnabled: true, whatsappEnabled: true },
      { codEnabled: false, whatsappEnabled: true },
      { codEnabled: true, whatsappEnabled: false },
      { codEnabled: false, whatsappEnabled: false },
    ];

    for (const combo of combos) {
      const updateRes = makeRes();
      let updateErr = null;
      await updateAdminPaymentSettings(
        {
          user: { _id: new mongoose.Types.ObjectId(), name: 'Admin', email: 'admin@swara.in' },
          body: combo,
        },
        updateRes,
        (e) => {
          updateErr = e;
        }
      );
      assert.equal(updateErr, null);
      assert.equal(updateRes.body.settings.codEnabled, combo.codEnabled);
      assert.equal(updateRes.body.settings.whatsappEnabled, combo.whatsappEnabled);

      const pubRes = makeRes();
      await getPublicPaymentSettings({}, pubRes, () => {});
      assert.equal(pubRes.body.codEnabled, combo.codEnabled);
      assert.equal(pubRes.body.whatsappEnabled, combo.whatsappEnabled);
    }
  });

  it('blocks enabling Razorpay when server credentials are not configured', async () => {
    const store = {
      key: 'default',
      codEnabled: false,
      whatsappEnabled: true,
      razorpayEnabled: false,
    };
    PaymentSettings.findOne = async () => store;

    const res = makeRes();
    let err = null;
    await updateAdminPaymentSettings(
      { body: { razorpayEnabled: true } },
      res,
      (e) => {
        err = e;
      }
    );

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /Razorpay credentials are not configured/i);
  });

  it('rejects disabled payment method on createOrder and allows enabled COD order', async () => {
    const store = {
      key: 'default',
      codEnabled: false,
      whatsappEnabled: true,
      razorpayEnabled: false,
    };
    PaymentSettings.findOne = () => ({
      lean: async () => ({ ...store }),
    });

    const productId = new mongoose.Types.ObjectId();
    const baseReq = (method) => ({
      user: { _id: new mongoose.Types.ObjectId(), email: 'cust@example.com', name: 'Cust' },
      body: {
        shippingAddress: {
          fullName: 'Cust',
          phone: '9876543210',
          street: '123 Road',
          city: 'Surat',
          state: 'Gujarat',
          pincode: '395001',
        },
        billingSameAsShipping: true,
        items: [{ product: String(productId), ageGroup: '8–12 Years', quantity: 1 }],
        paymentMethod: method,
        termsAccepted: true,
      },
    });

    // COD is disabled -> rejected with 400
    const resBlocked = makeRes();
    let blockedErr = null;
    await createOrder(baseReq('COD'), resBlocked, (e) => {
      blockedErr = e;
    });
    assert.equal(resBlocked.statusCode, 400);
    assert.match(blockedErr.message, /currently unavailable/i);

    // Enable COD -> COD order succeeds with 201
    store.codEnabled = true;
    Product.findOneAndUpdate = async () => ({
      _id: productId,
      name: 'Chaniya Choli',
      variants: [{ ageGroup: '8–12 Years', price: 1500, stock: 5 }],
      images: [{ url: '/img.jpg' }],
    });
    Order.find = () => ({
      select: () => ({ lean: async () => [] }),
      sort: () => ({ lean: async () => [] }),
    });
    Order.countDocuments = async () => 1;
    Order.create = async (payload) => ({
      _id: new mongoose.Types.ObjectId(),
      ...payload,
    });
    Notification.create = async () => ({});
    TermsPolicy.findOne = () => ({
      sort: () => ({ lean: async () => ({ _id: new mongoose.Types.ObjectId(), version: '1.0' }) }),
    });

    const resAllowed = makeRes();
    let allowedErr = null;
    await createOrder(baseReq('COD'), resAllowed, (e) => {
      allowedErr = e;
    });
    assert.equal(allowedErr, null);
    assert.equal(resAllowed.statusCode, 201);
    assert.equal(resAllowed.body.order.paymentMethod, 'COD');
  });

  it('returns default payment settings from getAdminPaymentSettings when none exist yet', async () => {
    PaymentSettings.findOne = async () => null;
    PaymentSettings.create = async (data) => ({
      ...data,
      updatedAt: new Date(),
      updatedBy: null,
    });

    const res = makeRes();
    let err = null;
    await getAdminPaymentSettings({}, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.body.settings.codEnabled, false);
    assert.equal(res.body.settings.whatsappEnabled, true);
    assert.equal(res.body.settings.razorpayEnabled, false);
  });
});
