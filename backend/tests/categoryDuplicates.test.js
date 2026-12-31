const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Category = require('../models/Category');
const Product = require('../models/Product');
const {
  buildDuplicateCategoryGroups,
  reassignProductCategory,
} = require('../utils/categoryHelpers');
const {
  createCategoryAdmin,
  getDuplicateCategoriesAdmin,
  mergeCategoriesAdmin,
  deleteCategoryAdmin,
} = require('../controllers/adminController');

const makeRes = () => {
  const res = {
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
  };
  return res;
};

describe('Admin Category Duplicate Detection, Merge & Safe Deletion', () => {
  let origCategoryFind;
  let origCategoryFindById;
  let origCategoryUpdateMany;
  let origCategoryCreate;
  let origProductFind;
  let origProductCount;

  beforeEach(() => {
    origCategoryFind = Category.find;
    origCategoryFindById = Category.findById;
    origCategoryUpdateMany = Category.updateMany;
    origCategoryCreate = Category.create;
    origProductFind = Product.find;
    origProductCount = Category.countDocuments;
  });

  afterEach(() => {
    Category.find = origCategoryFind;
    Category.findById = origCategoryFindById;
    Category.updateMany = origCategoryUpdateMany;
    Category.create = origCategoryCreate;
    Product.find = origProductFind;
    Category.countDocuments = origProductCount;
  });

  it('detects duplicates by normalized name/slug while keeping distinct category types separate', () => {
    const id1 = new mongoose.Types.ObjectId();
    const id2 = new mongoose.Types.ObjectId();
    const id3 = new mongoose.Types.ObjectId();
    const id4 = new mongoose.Types.ObjectId();

    const categories = [
      { _id: id1, name: 'Chaniya Choli', slug: 'chaniya-choli', type: 'category', isActive: true },
      { _id: id2, name: 'Chaniya-Choli', slug: 'chaniya-choli-1', type: 'category', isActive: true },
      { _id: id3, name: 'Festive', slug: 'festive', type: 'category', isActive: true },
      { _id: id4, name: 'Festive', slug: 'festive', type: 'occasion', isActive: true },
    ];
    const products = [
      {
        _id: new mongoose.Types.ObjectId(),
        name: 'Mirror Work Chaniya Choli',
        sku: 'SW-001',
        price: 2499,
        images: ['/img1.jpg'],
        category: 'Chaniya-Choli',
        categoryId: id2,
      },
    ];

    const groups = buildDuplicateCategoryGroups(categories, products);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].type, 'category');
    assert.equal(groups[0].normalizedName, 'chaniya-choli');
    assert.equal(groups[0].categories.length, 2);

    const dupEntry = groups[0].categories.find((c) => String(c._id) === String(id2));
    assert.equal(dupEntry.productCount, 1);
    assert.equal(dupEntry.products[0].name, 'Mirror Work Chaniya Choli');
  });

  it('merges duplicate categories, reassigns products without losing product details, and deletes duplicates', async () => {
    const primaryId = new mongoose.Types.ObjectId();
    const dupId = new mongoose.Types.ObjectId();

    let deletedIds = [];
    const primaryCat = {
      _id: primaryId,
      name: 'Chaniya Choli',
      slug: 'chaniya-choli',
      type: 'category',
    };
    const dupCat = {
      _id: dupId,
      name: 'Chaniya-Choli',
      slug: 'chaniya-choli-dup',
      type: 'category',
      imagePublicId: '',
      async deleteOne() {
        deletedIds.push(String(this._id));
      },
    };

    let productSaved = false;
    const product = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Bandhani Lehenga Choli',
      price: 3299,
      stock: 12,
      images: ['/uploads/bandhani.jpg'],
      category: 'Chaniya-Choli',
      categoryId: dupId,
      async save() {
        productSaved = true;
      },
    };

    Category.findById = async (id) => (String(id) === String(primaryId) ? primaryCat : null);
    Category.find = async () => [dupCat];
    Category.updateMany = async () => ({ modifiedCount: 0 });
    Product.find = async () => [product];

    const req = {
      body: {
        primaryCategoryId: String(primaryId),
        duplicateCategoryIds: [String(dupId)],
      },
    };
    const res = makeRes();
    let nextErr = null;
    await mergeCategoriesAdmin(req, res, (err) => {
      nextErr = err;
    });

    assert.equal(nextErr, null);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mergedCount, 1);
    assert.equal(res.body.reassignedProductsCount, 1);
    assert.equal(productSaved, true);
    assert.equal(product.category, 'Chaniya Choli');
    assert.equal(String(product.categoryId), String(primaryId));
    assert.equal(product.price, 3299);
    assert.equal(product.stock, 12);
    assert.deepEqual(product.images, ['/uploads/bandhani.jpg']);
    assert.deepEqual(deletedIds, [String(dupId)]);
  });

  it('prevents merging categories of different types', async () => {
    const primaryId = new mongoose.Types.ObjectId();
    const dupId = new mongoose.Types.ObjectId();

    Category.findById = async () => ({ _id: primaryId, name: 'Festive', type: 'category' });
    Category.find = async () => [{ _id: dupId, name: 'Festive', type: 'occasion' }];

    const req = {
      body: {
        primaryCategoryId: String(primaryId),
        duplicateCategoryIds: [String(dupId)],
      },
    };
    const res = makeRes();
    let nextErr = null;
    await mergeCategoriesAdmin(req, res, (err) => {
      nextErr = err;
    });

    assert.equal(res.statusCode, 400);
    assert.match(nextErr.message, /category types differ/i);
  });

  it('allows deleting an empty category and blocks deleting one with assigned products', async () => {
    const emptyId = new mongoose.Types.ObjectId();
    const busyId = new mongoose.Types.ObjectId();
    let emptyDeleted = false;

    Category.findById = async (id) => {
      if (String(id) === String(emptyId)) {
        return {
          _id: emptyId,
          name: 'Empty Cat',
          type: 'category',
          async deleteOne() {
            emptyDeleted = true;
          },
        };
      }
      return { _id: busyId, name: 'Busy Cat', type: 'category' };
    };
    Category.countDocuments = async () => 0;
    Product.find = () => ({
      select: () => ({
        lean: async () => [{ category: 'Busy Cat', categoryId: busyId }],
      }),
    });

    const resBusy = makeRes();
    let busyErr = null;
    await deleteCategoryAdmin({ params: { id: String(busyId) } }, resBusy, (e) => {
      busyErr = e;
    });
    assert.equal(resBusy.statusCode, 400);
    assert.match(busyErr.message, /assigned to it/i);

    const resEmpty = makeRes();
    let emptyErr = null;
    await deleteCategoryAdmin({ params: { id: String(emptyId) } }, resEmpty, (e) => {
      emptyErr = e;
    });
    assert.equal(emptyErr, null);
    assert.equal(resEmpty.statusCode, 200);
    assert.equal(emptyDeleted, true);
  });

  it('prevents creating a duplicate category with normalized name/slug collision', async () => {
    Category.find = () => ({
      select: () => ({
        lean: async () => [
          {
            _id: new mongoose.Types.ObjectId(),
            name: 'Chaniya Choli',
            slug: 'chaniya-choli',
            type: 'category',
          },
        ],
      }),
    });

    const req = {
      body: {
        name: 'Chaniya-Choli',
        type: 'category',
      },
    };
    const res = makeRes();
    let err = null;
    await createCategoryAdmin(req, res, (e) => {
      err = e;
    });

    assert.equal(res.statusCode, 409);
    assert.match(err.message, /already exists/i);
  });

  it('returns duplicate groups from getDuplicateCategoriesAdmin', async () => {
    const id1 = new mongoose.Types.ObjectId();
    const id2 = new mongoose.Types.ObjectId();

    Category.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            { _id: id1, name: 'Lehenga', slug: 'lehenga', type: 'category' },
            { _id: id2, name: 'Lehenga ', slug: 'lehenga-2', type: 'category' },
          ],
        }),
      }),
    });
    Product.find = () => ({
      select: () => ({
        lean: async () => [],
      }),
    });

    const res = makeRes();
    let err = null;
    await getDuplicateCategoriesAdmin({}, res, (e) => {
      err = e;
    });

    assert.equal(err, null);
    assert.equal(res.body.groups.length, 1);
    assert.equal(res.body.groups[0].normalizedName, 'lehenga');
  });

  it('reassignProductCategory updates occasionIds and craftIds without losing existing tokens', () => {
    const oldOccId = new mongoose.Types.ObjectId();
    const newOccId = new mongoose.Types.ObjectId();
    const product = {
      occasionIds: [oldOccId],
      occasion: 'Navratri, Wedding',
    };

    const changed = reassignProductCategory(
      product,
      { _id: oldOccId, name: 'Navratri', type: 'occasion' },
      { _id: newOccId, name: 'Garba Night', type: 'occasion' }
    );

    assert.equal(changed, true);
    assert.deepEqual(
      product.occasionIds.map(String),
      [String(newOccId)]
    );
    assert.equal(product.occasion, 'Wedding, Garba Night');
  });
});
