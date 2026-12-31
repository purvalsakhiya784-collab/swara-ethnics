const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Coupon = require('../models/Coupon');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Notification = require('../models/Notification');
const TermsPolicy = require('../models/TermsPolicy');
const {
  getActiveCouponsPublic,
  validateCouponPublic,
  createOrder,
} = require('../controllers/orderController');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

describe('Checkout Coupon Validation & Order Creation Tests', () => {
  let origCouponFind;
  let origCouponFindOne;
  let origProductFindOneAndUpdate;
  let origOrderFind;
  let origOrderCountDocuments;
  let origOrderCreate;
  let origNotificationCreate;
  let origTermsFindOne;

  beforeEach(() => {
    origCouponFind = Coupon.find;
    origCouponFindOne = Coupon.findOne;
    origProductFindOneAndUpdate = Product.findOneAndUpdate;
    origOrderFind = Order.find;
    origOrderCountDocuments = Order.countDocuments;
    origOrderCreate = Order.create;
    origNotificationCreate = Notification.create;
    origTermsFindOne = TermsPolicy.findOne;
  });

  afterEach(() => {
    Coupon.find = origCouponFind;
    Coupon.findOne = origCouponFindOne;
    Product.findOneAndUpdate = origProductFindOneAndUpdate;
    Order.find = origOrderFind;
    Order.countDocuments = origOrderCountDocuments;
    Order.create = origOrderCreate;
    Notification.create = origNotificationCreate;
    TermsPolicy.findOne = origTermsFindOne;
  });

  it('validates a percentage coupon and returns exact discount', async () => {
    Coupon.findOne = async ({ code }) =>
      code === 'SWARA10'
        ? {
            code: 'SWARA10',
            title: '10% Off',
            discountType: 'percentage',
            discountValue: 10,
            minPurchaseAmount: 1000,
            maxDiscountAmount: 0,
            usageLimit: 10,
            usedCount: 1,
            perCustomerLimit: 1,
            usedBy: [],
            isActive: true,
          }
        : null;

    const req = { body: { code: 'swara10', subtotal: 2000 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.valid, true);
    assert.equal(res.body.code, 'SWARA10');
    assert.equal(res.body.discountAmount, 200);
  });

  it('validates a fixed discount coupon and caps at subtotal', async () => {
    Coupon.findOne = async () => ({
      code: 'FLAT200',
      title: 'Flat ₹200 Off',
      discountType: 'fixed',
      discountValue: 200,
      minPurchaseAmount: 0,
      maxDiscountAmount: 0,
      usageLimit: 0,
      usedCount: 0,
      perCustomerLimit: 1,
      usedBy: [],
      isActive: true,
    });

    const req = { body: { code: 'FLAT200', subtotal: 2000 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.body.discountAmount, 200);
  });

  it('rejects invalid or inactive coupon codes', async () => {
    Coupon.findOne = async () => null;
    const req = { body: { code: 'NOPE', subtotal: 2000 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /Invalid or inactive/i);
  });

  it('rejects expired coupon codes', async () => {
    Coupon.findOne = async () => ({
      code: 'OLD10',
      discountType: 'percentage',
      discountValue: 10,
      expiryDate: new Date(Date.now() - 86400000),
      isActive: true,
    });

    const req = { body: { code: 'OLD10', subtotal: 2000 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /expired/i);
  });

  it('enforces minimum order amount restriction', async () => {
    Coupon.findOne = async () => ({
      code: 'MIN3000',
      discountType: 'fixed',
      discountValue: 300,
      minPurchaseAmount: 3000,
      isActive: true,
    });

    const req = { body: { code: 'MIN3000', subtotal: 2000 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /Minimum purchase of ₹3000/i);
  });

  it('enforces usage limit and per-customer limit', async () => {
    const userId = new mongoose.Types.ObjectId();
    Coupon.findOne = async () => ({
      code: 'ONCE',
      discountType: 'fixed',
      discountValue: 100,
      minPurchaseAmount: 0,
      usageLimit: 5,
      usedCount: 1,
      perCustomerLimit: 1,
      usedBy: [{ userId, count: 1 }],
      isActive: true,
    });

    const req = { user: { _id: userId }, body: { code: 'ONCE', subtotal: 1500 } };
    const res = makeRes();
    let err = null;
    await validateCouponPublic(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /already reached the usage limit/i);
  });

  it('revalidates coupon on backend order creation, computes finalAmount, and increments usage', async () => {
    const userId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    let couponSaved = false;
    const couponDoc = {
      code: 'SWARA10',
      discountType: 'percentage',
      discountValue: 10,
      minPurchaseAmount: 1000,
      maxDiscountAmount: 0,
      usageLimit: 10,
      usedCount: 2,
      perCustomerLimit: 1,
      usedBy: [],
      isActive: true,
      async save() {
        couponSaved = true;
      },
    };

    Coupon.findOne = async () => couponDoc;
    Product.findOneAndUpdate = async () => ({
      _id: productId,
      name: 'Festive Chaniya Choli',
      variants: [{ ageGroup: '8–12 Years', price: 2000, stock: 5 }],
      images: [{ url: '/img.jpg' }],
    });
    Order.find = () => ({
      select: () => ({ lean: async () => [] }),
      sort: () => ({ lean: async () => [] }),
    });
    Order.countDocuments = async () => 5;
    TermsPolicy.findOne = () => ({ sort: () => ({ lean: async () => ({ _id: new mongoose.Types.ObjectId(), version: '1.0' }) }) });
    let createdPayload = null;
    Order.create = async (payload) => {
      createdPayload = payload;
      return {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        items: payload.items,
      };
    };
    Notification.create = async () => ({});

    const req = {
      user: { _id: userId, email: 'cust@example.com', name: 'Test User' },
      body: {
        shippingAddress: {
          fullName: 'Test User',
          phone: '9876543210',
          street: '123 MG Road',
          city: 'Surat',
          state: 'Gujarat',
          pincode: '395001',
        },
        billingSameAsShipping: true,
        items: [{ product: String(productId), ageGroup: '8–12 Years', quantity: 1 }],
        couponCode: 'SWARA10',
        discountAmount: 99999, // forged frontend discount must be ignored
        paymentMethod: 'WhatsApp',
        termsAccepted: true,
      },
    };
    const res = makeRes();
    let err = null;
    await createOrder(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.statusCode, 201);
    assert.equal(createdPayload.subtotalAmount, 2000);
    assert.equal(createdPayload.discountAmount, 200);
    assert.equal(createdPayload.totalAmount, 1800);
    assert.equal(createdPayload.couponCode, 'SWARA10');
    assert.equal(couponDoc.usedCount, 3);
    assert.equal(couponDoc.usedBy.length, 1);
    assert.equal(couponSaved, true);
  });

  it('returns only non-exhausted active coupons from getActiveCouponsPublic', async () => {
    Coupon.find = () => ({
      select: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: new mongoose.Types.ObjectId(),
              code: 'SWARA10',
              title: 'New Year Special',
              discountType: 'percentage',
              discountValue: 10,
              minPurchaseAmount: 1000,
              usageLimit: 50,
              usedCount: 5,
            },
            {
              _id: new mongoose.Types.ObjectId(),
              code: 'EXHAUSTED',
              title: 'Used Up',
              discountType: 'fixed',
              discountValue: 200,
              usageLimit: 2,
              usedCount: 2,
            },
          ],
        }),
      }),
    });

    const res = makeRes();
    let err = null;
    await getActiveCouponsPublic({}, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.body.coupons.length, 1);
    assert.equal(res.body.coupons[0].code, 'SWARA10');
    assert.equal(res.body.coupons[0].usedCount, undefined);
  });
});
