const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Coupon = require('../models/Coupon');
const {
  CouponSliderConfig,
  DEFAULT_SLIDER_SETTINGS,
} = require('../models/CouponSliderConfig');
const {
  getPublicCouponSlider,
  saveCouponSliderDraft,
  publishCouponSlider,
  cancelCouponSliderDraft,
  restoreCouponSliderVersion,
} = require('../controllers/couponSliderController');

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

describe('Admin Homepage Coupon Slider CRUD, Scheduling & Version History', () => {
  let origConfigFindOne;
  let origCouponExists;
  let origCouponFindById;

  beforeEach(() => {
    origConfigFindOne = CouponSliderConfig.findOne;
    origCouponExists = Coupon.exists;
    origCouponFindById = Coupon.findById;
  });

  afterEach(() => {
    CouponSliderConfig.findOne = origConfigFindOne;
    Coupon.exists = origCouponExists;
    Coupon.findById = origCouponFindById;
  });

  it('saves draft without overwriting published live config', async () => {
    const doc = {
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS },
      published: { ...DEFAULT_SLIDER_SETTINGS },
      hasUnpublishedChanges: false,
      versions: [],
      async save() {
        return this;
      },
    };
    CouponSliderConfig.findOne = async () => doc;
    Coupon.exists = async () => true;

    const req = {
      user: { _id: new mongoose.Types.ObjectId(), name: 'Admin', email: 'admin@swara.in' },
      body: {
        campaignTitle: 'Navratri 2027 Special',
        position: 'left',
        animationType: 'sparkle-glow',
      },
    };
    const res = makeRes();
    let err = null;
    await saveCouponSliderDraft(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(doc.draft.campaignTitle, 'Navratri 2027 Special');
    assert.equal(doc.draft.position, 'left');
    assert.equal(doc.published.campaignTitle, '2027 Special Offers');
    assert.equal(doc.hasUnpublishedChanges, true);
  });

  it('publishes draft to live and records version history with admin metadata', async () => {
    const doc = {
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Diwali 2027' },
      published: { ...DEFAULT_SLIDER_SETTINGS },
      hasUnpublishedChanges: true,
      versions: [],
      async save() {
        return this;
      },
    };
    CouponSliderConfig.findOne = async () => doc;

    const adminId = new mongoose.Types.ObjectId();
    const req = {
      user: { _id: adminId, name: 'Swara Admin', email: 'admin@swara.in' },
      body: {},
    };
    const res = makeRes();
    let err = null;
    await publishCouponSlider(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(doc.published.campaignTitle, 'Diwali 2027');
    assert.equal(doc.hasUnpublishedChanges, false);
    assert.equal(doc.versions.length, 1);
    assert.equal(doc.versions[0].versionNumber, 1);
    assert.equal(doc.versions[0].publishedBy.name, 'Swara Admin');
  });

  it('cancels draft changes back to published settings', async () => {
    const doc = {
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Temporary Draft' },
      published: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Live Campaign' },
      hasUnpublishedChanges: true,
      async save() {
        return this;
      },
    };
    CouponSliderConfig.findOne = async () => doc;

    const res = makeRes();
    let err = null;
    await cancelCouponSliderDraft({}, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(doc.draft.campaignTitle, 'Live Campaign');
    assert.equal(doc.hasUnpublishedChanges, false);
  });

  it('restores a previous version and records a new restore version entry', async () => {
    const v1Id = new mongoose.Types.ObjectId();
    const doc = {
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Current v2' },
      published: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Current v2' },
      hasUnpublishedChanges: false,
      versions: [
        {
          _id: new mongoose.Types.ObjectId(),
          versionNumber: 2,
          settings: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Current v2' },
        },
        {
          _id: v1Id,
          versionNumber: 1,
          settings: { ...DEFAULT_SLIDER_SETTINGS, campaignTitle: 'Original v1' },
        },
      ],
      async save() {
        return this;
      },
    };
    CouponSliderConfig.findOne = async () => doc;

    const req = {
      params: { versionId: String(v1Id) },
      user: { _id: new mongoose.Types.ObjectId(), name: 'Swara Admin', email: 'admin@swara.in' },
    };
    const res = makeRes();
    let err = null;
    await restoreCouponSliderVersion(req, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(doc.published.campaignTitle, 'Original v1');
    assert.equal(doc.draft.campaignTitle, 'Original v1');
    assert.equal(doc.versions[0].versionNumber, 3);
    assert.match(doc.versions[0].note, /Restored from v1/i);
  });

  it('enforces campaign scheduling and resolves active selected coupon on public endpoint', async () => {
    const couponId = new mongoose.Types.ObjectId();
    CouponSliderConfig.findOne = () => ({
      lean: async () => ({
        published: {
          ...DEFAULT_SLIDER_SETTINGS,
          enabled: true,
          selectedCouponId: couponId,
          startDate: new Date(Date.now() + 86400000), // starts tomorrow
          endDate: null,
        },
      }),
    });

    const futureRes = makeRes();
    await getPublicCouponSlider({}, futureRes, () => {});
    assert.equal(futureRes.body.active, false);
    assert.equal(futureRes.body.config, null);

    CouponSliderConfig.findOne = () => ({
      lean: async () => ({
        published: {
          ...DEFAULT_SLIDER_SETTINGS,
          enabled: true,
          selectedCouponId: couponId,
          startDate: new Date(Date.now() - 86400000),
          endDate: new Date(Date.now() + 86400000),
        },
      }),
    });
    Coupon.findById = () => ({
      select: () => ({
        lean: async () => ({
          _id: couponId,
          code: 'SWARA2027',
          discountType: 'percentage',
          discountValue: 15,
          isActive: true,
        }),
      }),
    });

    const liveRes = makeRes();
    await getPublicCouponSlider({}, liveRes, () => {});
    assert.equal(liveRes.body.active, true);
    assert.equal(liveRes.body.selectedCoupon.code, 'SWARA2027');
  });

  it('rejects invalid campaign date ranges where endDate < startDate', async () => {
    CouponSliderConfig.findOne = async () => ({
      key: 'default',
      draft: { ...DEFAULT_SLIDER_SETTINGS },
      published: { ...DEFAULT_SLIDER_SETTINGS },
    });

    const req = {
      body: {
        startDate: '2027-10-15',
        endDate: '2027-10-01',
      },
    };
    const res = makeRes();
    let err = null;
    await saveCouponSliderDraft(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 400);
    assert.match(err.message, /end date cannot be earlier/i);
  });
});
