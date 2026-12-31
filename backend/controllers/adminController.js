const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const Wishlist = require('../models/Wishlist');
const Review = require('../models/Review');
const Coupon = require('../models/Coupon');
const InventoryLog = require('../models/InventoryLog');
const Category = require('../models/Category');
const Reel = require('../models/Reel');
const StoreSetting = require('../models/StoreSetting');
const AdminActivity = require('../models/AdminActivity');
const Notification = require('../models/Notification');
const TermsAcceptance = require('../models/TermsAcceptance');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const {
  computeCustomerRetentionAnalytics,
  computeStorePerformanceAnalytics,
} = require('../utils/analyticsHelpers');
const { ensureDefaultPublishedTerms } = require('./termsController');
const {
  productMatchesCategory,
  syncCategoriesFromProductsIfEmpty,
  findCategoryDuplicate,
  reassignProductCategory,
  buildDuplicateCategoryGroups,
} = require('../utils/categoryHelpers');
const { uploadReelFile, deleteProductImage, uploadProductImages } = require('../middleware/uploadMiddleware');
const { notifyActiveCustomers } = require('../utils/customerNotifications');

const EXCLUDED_REVENUE_STATUSES = ['Cancelled', 'Returned', 'Refunded'];

const isVerifiedPaidOrder = (order) =>
  order.paymentStatus === 'Paid' &&
  !EXCLUDED_REVENUE_STATUSES.includes(order.orderStatus);

const getRangeBounds = (range = '30d', customStart, customEnd) => {
  const now = new Date();
  const end = customEnd ? new Date(customEnd) : new Date(now);
  end.setHours(23, 59, 59, 999);

  let start = new Date(now);
  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (range === '7d') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (range === '90d') {
    start.setDate(start.getDate() - 89);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'year') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (range === 'custom' && customStart) {
    start = new Date(customStart);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }

  const durationMs = Math.max(1, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
};

const calcPctChange = (current, previous) => {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
};

const getAdminDashboard = async (req, res, next) => {
  try {
    const { range = '30d', startDate, endDate } = req.query;
    const { start, end, prevStart, prevEnd } = getRangeBounds(range, startDate, endDate);

    const [
      allOrders,
      allProducts,
      totalCustomers,
      prevCustomers,
      totalWishlistItems,
      prevWishlistItems,
      recentUsers,
      recentWishlists,
      recentReviews,
      periodAnalyticsEvents,
    ] = await Promise.all([
      Order.find().sort({ createdAt: -1 }).lean(),
      Product.find().lean(),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'customer', createdAt: { $lte: prevEnd } }),
      Wishlist.countDocuments(),
      Wishlist.countDocuments({ createdAt: { $lte: prevEnd } }),
      User.find({ role: 'customer' })
        .select('name email createdAt')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Wishlist.find()
        .populate('userId', 'name')
        .populate('productId', 'name')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Review.find().sort({ createdAt: -1 }).limit(8).lean(),
      AnalyticsEvent.find({ createdAt: { $gte: start, $lte: end } })
        .select('eventType visitorId sessionId productId productName trafficSource createdAt')
        .lean(),
    ]);

    const currentOrders = allOrders.filter((o) => {
      const t = new Date(o.createdAt);
      return t >= start && t <= end;
    });
    const previousOrders = allOrders.filter((o) => {
      const t = new Date(o.createdAt);
      return t >= prevStart && t <= prevEnd;
    });

    const sumVerifiedRevenue = (list) =>
      list
        .filter(isVerifiedPaidOrder)
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    const totalRevenue = sumVerifiedRevenue(allOrders);
    const currentRevenue = sumVerifiedRevenue(currentOrders);
    const prevRevenue = sumVerifiedRevenue(previousOrders);

    const totalOrders = allOrders.length;
    const pendingOrders = allOrders.filter((o) =>
      ['Placed', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery'].includes(
        o.orderStatus
      )
    ).length;
    const deliveredOrders = allOrders.filter((o) => o.orderStatus === 'Delivered').length;

    const activeProducts = allProducts.filter(
      (p) => p.isActive !== false && (p.status === 'Active' || !p.status)
    );

    const lowStockAlerts = [];
    const lowStockProductIds = new Set();
    for (const p of activeProducts) {
      for (const v of p.variants || []) {
        if (Number(v.stock) <= 2) {
          lowStockProductIds.add(String(p._id));
          lowStockAlerts.push({
            productId: p._id,
            productName: p.name,
            category: p.category,
            image: p.images?.[0]?.url || '',
            ageGroup: v.ageGroup,
            stock: Number(v.stock) || 0,
            price: Number(v.price) || 0,
          });
        }
      }
    }
    lowStockAlerts.sort((a, b) => a.stock - b.stock);

    // Time-series builders for Recharts
    const dailyMap = new Map();
    const weeklyMap = new Map();
    const monthlyMap = new Map();
    const yearlyMap = new Map();

    for (const o of currentOrders) {
      const d = new Date(o.createdAt);
      const rev = isVerifiedPaidOrder(o) ? Number(o.totalAmount) || 0 : 0;

      const dayKey = d.toISOString().slice(0, 10);
      if (!dailyMap.has(dayKey)) dailyMap.set(dayKey, { label: dayKey, revenue: 0, orders: 0 });
      const dayEntry = dailyMap.get(dayKey);
      dayEntry.orders += 1;
      dayEntry.revenue += rev;

      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const weekKey = weekStart.toISOString().slice(0, 10);
      if (!weeklyMap.has(weekKey)) weeklyMap.set(weekKey, { label: `Wk ${weekKey}`, revenue: 0, orders: 0 });
      const wkEntry = weeklyMap.get(weekKey);
      wkEntry.orders += 1;
      wkEntry.revenue += rev;
    }

    for (const o of allOrders) {
      const d = new Date(o.createdAt);
      const rev = isVerifiedPaidOrder(o) ? Number(o.totalAmount) || 0 : 0;
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, { label: monthKey, revenue: 0, orders: 0 });
      const mEntry = monthlyMap.get(monthKey);
      mEntry.orders += 1;
      mEntry.revenue += rev;

      const yearKey = String(d.getFullYear());
      if (!yearlyMap.has(yearKey)) yearlyMap.set(yearKey, { label: yearKey, revenue: 0, orders: 0 });
      const yEntry = yearlyMap.get(yearKey);
      yEntry.orders += 1;
      yEntry.revenue += rev;
    }

    // Order status distribution
    const statusMap = new Map();
    for (const o of currentOrders) {
      const st = o.orderStatus || 'Placed';
      statusMap.set(st, (statusMap.get(st) || 0) + 1);
    }
    const orderStatistics = Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    }));

    // Top Selling Products & Category-wise Sales from real orders
    const productMap = new Map(allProducts.map((p) => [String(p._id), p]));
    const soldMap = new Map();
    const categorySalesMap = new Map();

    for (const o of allOrders) {
      if (EXCLUDED_REVENUE_STATUSES.includes(o.orderStatus)) continue;
      for (const item of o.items || []) {
        const pid = item.product ? String(item.product) : item.name;
        const prod = item.product ? productMap.get(String(item.product)) : null;
        const qty = Number(item.quantity) || 0;
        const lineTotal = (Number(item.price) || 0) * qty;

        if (!soldMap.has(pid)) {
          soldMap.set(pid, {
            productId: prod?._id || item.product || null,
            name: prod?.name || item.name,
            image: prod?.images?.[0]?.url || item.image || '',
            price: Number(item.price) || prod?.price || 0,
            soldQty: 0,
            revenue: 0,
            totalStock: prod
              ? (prod.variants || []).reduce((s, v) => s + (Number(v.stock) || 0), 0)
              : null,
          });
        }
        const entry = soldMap.get(pid);
        entry.soldQty += qty;
        if (isVerifiedPaidOrder(o)) {
          entry.revenue += lineTotal;
        }

        const cat = prod?.category || 'Ethnic Wear';
        if (!categorySalesMap.has(cat)) {
          categorySalesMap.set(cat, { category: cat, revenue: 0, units: 0 });
        }
        const catEntry = categorySalesMap.get(cat);
        catEntry.units += qty;
        if (isVerifiedPaidOrder(o)) {
          catEntry.revenue += lineTotal;
        }
      }
    }

    const topSellingProducts = Array.from(soldMap.values())
      .sort((a, b) => b.soldQty - a.soldQty)
      .slice(0, 6);

    const categorySales = Array.from(categorySalesMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    );

    // Recent Activity Feed from real DB records
    const activities = [];
    for (const u of recentUsers) {
      activities.push({
        type: 'register',
        title: `New customer registered: ${u.name}`,
        meta: u.email,
        timestamp: u.createdAt,
      });
    }
    for (const o of allOrders.slice(0, 12)) {
      activities.push({
        type: o.orderStatus === 'Delivered' ? 'delivered' : 'order',
        title:
          o.orderStatus === 'Delivered'
            ? `Order ${o.orderId} delivered`
            : `New order ${o.orderId} (${o.shippingAddress?.fullName || 'Customer'})`,
        meta: `₹${o.totalAmount}`,
        timestamp: o.updatedAt || o.createdAt,
      });
      if (o.couponCode) {
        activities.push({
          type: 'coupon',
          title: `Coupon ${o.couponCode} used on ${o.orderId}`,
          meta: `Saved ₹${o.discountAmount || 0}`,
          timestamp: o.createdAt,
        });
      }
    }
    for (const w of recentWishlists) {
      if (!w.productId) continue;
      activities.push({
        type: 'wishlist',
        title: `${w.userId?.name || 'Customer'} wishlisted ${w.productId?.name}`,
        meta: 'Wishlist',
        timestamp: w.createdAt,
      });
    }
    for (const r of recentReviews) {
      activities.push({
        type: 'review',
        title: `${r.name} reviewed ${r.productName} (${r.rating}★)`,
        meta: r.city,
        timestamp: r.createdAt,
      });
    }
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const retentionAnalytics = computeCustomerRetentionAnalytics(allOrders, {
      start,
      end,
      prevStart,
      prevEnd,
    });
    const storePerformance = computeStorePerformanceAnalytics(
      periodAnalyticsEvents,
      retentionAnalytics.kpis.purchasingCustomers
    );

    res.json({
      kpis: {
        totalOrders,
        ordersChangePct: calcPctChange(currentOrders.length, previousOrders.length),
        totalCustomers,
        customersChangePct: calcPctChange(totalCustomers, prevCustomers),
        totalRevenue,
        periodRevenue: currentRevenue,
        revenueChangePct: calcPctChange(currentRevenue, prevRevenue),
        totalWishlistItems,
        wishlistChangePct: calcPctChange(totalWishlistItems, prevWishlistItems),
        pendingOrders,
        deliveredOrders,
        lowStockProducts: lowStockProductIds.size,
        totalActiveProducts: activeProducts.length,
      },
      charts: {
        dailySales: Array.from(dailyMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
        weeklySales: Array.from(weeklyMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
        monthlySales: Array.from(monthlyMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
        yearlySales: Array.from(yearlyMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
        orderStatistics,
        categorySales,
      },
      topSellingProducts,
      lowStockAlerts,
      recentOrders: allOrders.slice(0, 25),
      recentActivity: activities.slice(0, 15),
      retentionAnalytics,
      storePerformance,
    });
  } catch (err) {
    next(err);
  }
};

// Customers Management (privacy-safe: never return password or tokens)
const getCustomersAdmin = async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const filter = { role: 'customer' };
    if (status === 'active') {
      filter.isActive = { $ne: false };
    } else if (status === 'deactivated') {
      filter.isActive = false;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const [customers, orders, publishedPolicy, customerAcceptances] = await Promise.all([
      User.find(filter).select('-password').sort({ createdAt: -1 }).lean(),
      Order.find().select('user totalAmount orderStatus paymentStatus').lean(),
      ensureDefaultPublishedTerms(),
      TermsAcceptance.find({ actorType: 'customer' })
        .sort({ acceptedAt: -1 })
        .lean(),
    ]);

    const acceptanceMap = new Map();
    for (const acc of customerAcceptances) {
      if (!acc.userId) continue;
      const uid = String(acc.userId);
      if (!acceptanceMap.has(uid)) {
        acceptanceMap.set(uid, acc);
      }
    }

    const statsMap = new Map();
    for (const o of orders) {
      if (!o.user) continue;
      const uid = String(o.user);
      if (!statsMap.has(uid)) statsMap.set(uid, { totalOrders: 0, totalSpent: 0 });
      const s = statsMap.get(uid);
      s.totalOrders += 1;
      if (isVerifiedPaidOrder(o)) {
        s.totalSpent += Number(o.totalAmount) || 0;
      }
    }

    const enriched = customers.map((c) => {
      const st = statsMap.get(String(c._id)) || { totalOrders: 0, totalSpent: 0 };
      const isActive = c.isActive !== false;
      const fallbackAcc = acceptanceMap.get(String(c._id));

      const rawAccepted = Boolean(
        c.termsAccepted ||
          c.termsAcceptance?.accepted ||
          fallbackAcc
      );
      const rawVersion =
        c.termsVersion ||
        c.termsAcceptance?.version ||
        fallbackAcc?.version ||
        '';
      const rawAcceptedAt =
        c.termsAcceptedAt ||
        c.termsAcceptance?.acceptedAt ||
        fallbackAcc?.acceptedAt ||
        null;

      const termsAcceptance = {
        accepted: rawAccepted,
        version: rawVersion,
        acceptedAt: rawAcceptedAt,
      };
      const termsAcceptedLatest =
        rawAccepted && rawVersion === publishedPolicy.version;
      const termsAccessStatus = c.termsAccessStatus || 'default';
      const shoppingAccessAllowed =
        isActive &&
        termsAccessStatus !== 'blocked' &&
        (termsAccessStatus === 'allowed' || termsAcceptedLatest);

      return {
        _id: c._id,
        name: c.name,
        email: c.email,
        phone: c.phone || '',
        avatar: c.avatar || '',
        authProviders:
          Array.isArray(c.authProviders) && c.authProviders.length > 0
            ? c.authProviders
            : c.googleId
            ? ['google']
            : ['email'],
        isEmailVerified: c.isEmailVerified !== false,
        emailVerifiedAt: c.emailVerifiedAt || null,
        isActive,
        deactivatedAt: c.deactivatedAt || null,
        reactivatedAt: c.reactivatedAt || null,
        createdAt: c.createdAt,
        lastLoginAt: c.lastLoginAt || null,
        totalOrders: st.totalOrders,
        hasOrders: st.totalOrders > 0,
        totalSpent: st.totalSpent,
        termsAccepted: rawAccepted,
        termsAcceptedAt: rawAcceptedAt,
        termsVersion: rawVersion,
        termsAcceptance,
        termsAcceptedLatest,
        termsStatusLabel: termsAcceptedLatest ? 'Accepted' : 'Not Accepted',
        termsAccessStatus,
        shoppingAccessAllowed,
        publishedVersion: publishedPolicy.version,
      };
    });

    res.json({ customers: enriched, publishedVersion: publishedPolicy.version });
  } catch (err) {
    next(err);
  }
};

const getCustomerDetailsAdmin = async (req, res, next) => {
  try {
    const customer = await User.findById(req.params.id).select('-password').lean();
    if (!customer) {
      res.status(404);
      return next(new Error('Customer not found'));
    }

    const [orders, wishlist, reviews, termsHistory, publishedPolicy] = await Promise.all([
      Order.find({ user: customer._id }).sort({ createdAt: -1 }).lean(),
      Wishlist.find({ userId: customer._id })
        .populate('productId', 'name price images isActive')
        .sort({ createdAt: -1 })
        .lean(),
      Review.find({ user: customer._id }).sort({ createdAt: -1 }).lean(),
      TermsAcceptance.find({ userId: customer._id }).sort({ acceptedAt: -1 }).lean(),
      ensureDefaultPublishedTerms(),
    ]);

    const totalOrders = orders.length;
    const totalSpent = orders.reduce(
      (sum, o) => (isVerifiedPaidOrder(o) ? sum + (Number(o.totalAmount) || 0) : sum),
      0
    );

    res.json({
      customer,
      publishedVersion: publishedPolicy.version,
      stats: { totalOrders, totalSpent },
      orders,
      wishlist,
      reviews,
      termsHistory,
    });
  } catch (err) {
    next(err);
  }
};

const toggleCustomerStatusAdmin = async (req, res, next) => {
  try {
    const customer = await User.findOne({ _id: req.params.id, role: 'customer' }).select(
      '-password'
    );
    if (!customer) {
      res.status(404);
      return next(new Error('Customer not found'));
    }

    const nextActive =
      req.body.isActive !== undefined ? Boolean(req.body.isActive) : !customer.isActive;
    const now = new Date();
    customer.isActive = nextActive;

    if (!nextActive) {
      customer.deactivatedAt = now;
      customer.deactivatedBy = req.user?._id || null;
      customer.tokenVersion = (customer.tokenVersion || 0) + 1;
    } else {
      customer.reactivatedAt = now;
      customer.reactivatedBy = req.user?._id || null;
    }

    await customer.save();

    await AdminActivity.create({
      adminId: req.user._id,
      action: nextActive ? 'Customer Reactivated' : 'Customer Deactivated',
      details: `${customer.name} (${customer.email})`,
    }).catch(() => {});

    res.json({
      _id: customer._id,
      isActive: customer.isActive,
      deactivatedAt: customer.deactivatedAt,
      reactivatedAt: customer.reactivatedAt,
    });
  } catch (err) {
    next(err);
  }
};

const deleteCustomerAdmin = async (req, res, next) => {
  try {
    const customer = await User.findOne({ _id: req.params.id, role: 'customer' });
    if (!customer) {
      res.status(404);
      return next(new Error('Customer not found'));
    }

    const orderCount = await Order.countDocuments({ user: customer._id });
    if (orderCount > 0) {
      res.status(400);
      return next(
        new Error(
          'Cannot permanently delete a customer with existing order history. Deactivate the account instead.'
        )
      );
    }

    await Promise.all([
      Wishlist.deleteMany({ userId: customer._id }).catch(() => {}),
      TermsAcceptance.deleteMany({ userId: customer._id }).catch(() => {}),
      customer.deleteOne(),
    ]);

    await AdminActivity.create({
      adminId: req.user._id,
      action: 'Customer Permanently Deleted',
      details: `${customer.name} (${customer.email})`,
    }).catch(() => {});

    res.json({ message: 'Customer permanently deleted' });
  } catch (err) {
    next(err);
  }
};

// Coupons & Offers
const getCouponsAdmin = async (req, res, next) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    res.json({ coupons });
  } catch (err) {
    next(err);
  }
};

const createCouponAdmin = async (req, res, next) => {
  try {
    const {
      code,
      title,
      discountType,
      discountValue,
      minPurchaseAmount,
      maxDiscountAmount,
      startDate,
      expiryDate,
      usageLimit,
      perCustomerLimit,
      isOfferBanner,
      isActive,
    } = req.body;

    if (!code || !String(code).trim()) {
      res.status(400);
      return next(new Error('Coupon code is required'));
    }

    const coupon = await Coupon.create({
      code: String(code).trim().toUpperCase(),
      title: title || '',
      discountType: discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number(discountValue) || 0,
      minPurchaseAmount: Number(minPurchaseAmount) || 0,
      maxDiscountAmount: Number(maxDiscountAmount) || 0,
      startDate: startDate || null,
      expiryDate: expiryDate || null,
      usageLimit: Number(usageLimit) || 0,
      perCustomerLimit: perCustomerLimit !== undefined ? Number(perCustomerLimit) : 1,
      isOfferBanner: Boolean(isOfferBanner),
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });
    if (coupon.isActive !== false) {
      notifyActiveCustomers({
        title: coupon.isOfferBanner
          ? `New Festive Offer: ${coupon.title || coupon.code}`
          : `New Coupon Code: ${coupon.code}`,
        message: `Use code ${coupon.code} for ${
          coupon.discountType === 'percentage'
            ? `${coupon.discountValue}% off`
            : `₹${coupon.discountValue} off`
        }!`,
        category: coupon.isOfferBanner ? 'Offers' : 'Coupons',
        actionUrl: `/shop?coupon=${encodeURIComponent(coupon.code)}`,
        actionLabel: 'Shop Offer',
        eventKeyPrefix: `cust:coupon:${coupon._id}`,
      }).catch(() => {});
    }
    res.status(201).json(coupon);
  } catch (err) {
    next(err);
  }
};

const updateCouponAdmin = async (req, res, next) => {
  try {
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!coupon) {
      res.status(404);
      return next(new Error('Coupon not found'));
    }
    res.json(coupon);
  } catch (err) {
    next(err);
  }
};

const deleteCouponAdmin = async (req, res, next) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Coupon deleted' });
  } catch (err) {
    next(err);
  }
};

// Inventory Management
const getInventoryAdmin = async (req, res, next) => {
  try {
    const [products, logs] = await Promise.all([
      Product.find().sort({ createdAt: -1 }).lean(),
      InventoryLog.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    res.json({ products, logs });
  } catch (err) {
    next(err);
  }
};

const adjustInventoryAdmin = async (req, res, next) => {
  try {
    const { productId, ageGroup, adjustment, reason } = req.body;
    const delta = Number(adjustment);
    if (!mongoose.Types.ObjectId.isValid(productId) || !ageGroup || Number.isNaN(delta) || delta === 0) {
      res.status(400);
      return next(new Error('Valid productId, ageGroup, and non-zero adjustment are required'));
    }

    const product = await Product.findById(productId);
    if (!product) {
      res.status(404);
      return next(new Error('Product not found'));
    }

    const variant = (product.variants || []).find((v) => v.ageGroup === ageGroup);
    if (!variant) {
      res.status(404);
      return next(new Error(`Size ${ageGroup} not found`));
    }

    const prevStock = Number(variant.stock) || 0;
    const nextStock = prevStock + delta;
    if (nextStock < 0) {
      res.status(400);
      return next(new Error(`Cannot reduce stock below 0 (current stock: ${prevStock})`));
    }

    variant.stock = nextStock;
    await product.save();

    const log = await InventoryLog.create({
      productId: product._id,
      productName: product.name,
      ageGroup,
      change: delta,
      previousStock: prevStock,
      newStock: nextStock,
      reason: reason?.trim() || 'Manual Stock Adjustment',
      updatedBy: req.user._id,
    });

    res.json({ product, log });
  } catch (err) {
    next(err);
  }
};

// Categories
const getCategoriesAdmin = async (req, res, next) => {
  try {
    await syncCategoriesFromProductsIfEmpty();

    const { search, status, type } = req.query;
    const filter = {};
    if (type && ['category', 'occasion', 'craft'].includes(type)) {
      filter.type = type;
    }
    if (status === 'active') filter.isActive = true;
    if (status === 'inactive') filter.isActive = false;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { slug: regex }, { description: regex }];
    }

    const [categories, products] = await Promise.all([
      Category.find(filter)
        .populate('parentCategory', 'name slug')
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      Product.find()
        .select('category categoryId occasion occasionIds workType fabric craftIds')
        .lean(),
    ]);

    const enriched = categories.map((cat) => ({
      ...cat,
      productCount: products.filter((p) => productMatchesCategory(p, cat)).length,
    }));

    res.json({ categories: enriched });
  } catch (err) {
    next(err);
  }
};

const createCategoryAdmin = async (req, res, next) => {
  try {
    const { name, slug, type, description, image, parentCategory, sortOrder, isActive } =
      req.body;
    if (!name || !String(name).trim()) {
      res.status(400);
      return next(new Error('Category name is required'));
    }

    const resolvedType = ['category', 'occasion', 'craft'].includes(type) ? type : 'category';
    const normalizedName = String(name).trim();
    const normalizedSlug = Category.normalizeSlug(slug || normalizedName);

    const existing = await findCategoryDuplicate({
      type: resolvedType,
      name: normalizedName,
      slug: normalizedSlug,
    });
    if (existing) {
      res.status(409);
      return next(
        new Error(
          `A ${resolvedType} with this name or slug already exists ("${existing.name}")`
        )
      );
    }

    let finalImage = String(image || '').trim();
    let imagePublicId = '';
    if (req.file) {
      const [uploaded] = await uploadProductImages([req.file], req);
      if (uploaded) {
        finalImage = uploaded.url;
        imagePublicId = uploaded.public_id || '';
      }
    }

    const cat = await Category.create({
      name: normalizedName,
      slug: normalizedSlug,
      type: resolvedType,
      description: String(description || '').trim(),
      image: finalImage,
      imagePublicId,
      parentCategory:
        parentCategory && mongoose.Types.ObjectId.isValid(parentCategory)
          ? parentCategory
          : null,
      sortOrder: Number(sortOrder) || 0,
      isActive: isActive === undefined ? true : isActive === true || isActive === 'true',
    });

    res.status(201).json(cat);
  } catch (err) {
    next(err);
  }
};

const updateCategoryAdmin = async (req, res, next) => {
  try {
    const cat = await Category.findById(req.params.id);
    if (!cat) {
      res.status(404);
      return next(new Error('Category not found'));
    }

    const oldName = cat.name;
    const oldImagePublicId = cat.imagePublicId || '';
    const { name, slug, type, description, image, parentCategory, sortOrder, isActive, removeImage } =
      req.body;

    const nextType =
      type && ['category', 'occasion', 'craft'].includes(type) ? type : cat.type || 'category';
    const nextName = name !== undefined ? String(name).trim() : cat.name;
    if (!nextName) {
      res.status(400);
      return next(new Error('Category name is required'));
    }
    const nextSlug =
      slug !== undefined ? Category.normalizeSlug(slug) : cat.slug || Category.normalizeSlug(nextName);

    const duplicate = await findCategoryDuplicate({
      type: nextType,
      name: nextName,
      slug: nextSlug,
      excludeId: cat._id,
    });
    if (duplicate) {
      res.status(409);
      return next(
        new Error(
          `Another ${nextType} with this name or slug already exists ("${duplicate.name}")`
        )
      );
    }

    cat.name = nextName;
    cat.slug = nextSlug;
    cat.type = nextType;
    if (description !== undefined) cat.description = String(description).trim();
    if (sortOrder !== undefined) cat.sortOrder = Number(sortOrder) || 0;
    if (isActive !== undefined) {
      cat.isActive = isActive === true || isActive === 'true';
    }
    if (parentCategory !== undefined) {
      cat.parentCategory =
        parentCategory &&
        mongoose.Types.ObjectId.isValid(parentCategory) &&
        String(parentCategory) !== String(cat._id)
          ? parentCategory
          : null;
    }

    let shouldDeleteOldImage = false;
    if (req.file) {
      const [uploaded] = await uploadProductImages([req.file], req);
      if (uploaded) {
        cat.image = uploaded.url;
        cat.imagePublicId = uploaded.public_id || '';
        shouldDeleteOldImage = Boolean(oldImagePublicId && oldImagePublicId !== cat.imagePublicId);
      }
    } else if (removeImage === true || removeImage === 'true') {
      cat.image = '';
      cat.imagePublicId = '';
      shouldDeleteOldImage = Boolean(oldImagePublicId);
    } else if (image !== undefined) {
      cat.image = String(image).trim();
    }

    await cat.save();

    if (shouldDeleteOldImage && oldImagePublicId) {
      await deleteProductImage(oldImagePublicId).catch(() => {});
    }

    if (oldName !== cat.name && cat.type === 'category') {
      await Product.updateMany(
        { $or: [{ categoryId: cat._id }, { category: oldName }] },
        { $set: { category: cat.name, categoryId: cat._id } }
      ).catch(() => {});
    }

    res.json(cat);
  } catch (err) {
    next(err);
  }
};

const reassignCategoryProductsAdmin = async (req, res, next) => {
  try {
    const sourceCat = await Category.findById(req.params.id);
    if (!sourceCat) {
      res.status(404);
      return next(new Error('Source category not found'));
    }

    const { targetCategoryId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(targetCategoryId) || String(targetCategoryId) === String(sourceCat._id)) {
      res.status(400);
      return next(new Error('Please select a different target category'));
    }

    const targetCat = await Category.findById(targetCategoryId);
    if (!targetCat) {
      res.status(404);
      return next(new Error('Target category not found'));
    }

    const allProducts = await Product.find();
    let updatedCount = 0;

    for (const p of allProducts) {
      if (!reassignProductCategory(p, sourceCat, targetCat)) continue;
      await p.save();
      updatedCount += 1;
    }

    res.json({ message: `Reassigned ${updatedCount} product(s) to "${targetCat.name}"`, updatedCount });
  } catch (err) {
    next(err);
  }
};

const deleteCategoryAdmin = async (req, res, next) => {
  try {
    const cat = await Category.findById(req.params.id);
    if (!cat) {
      res.status(404);
      return next(new Error('Category not found'));
    }

    const allProducts = await Product.find()
      .select('category categoryId occasion occasionIds workType fabric craftIds')
      .lean();
    const assignedProducts = allProducts.filter((p) => productMatchesCategory(p, cat)).length;

    if (assignedProducts > 0) {
      res.status(400);
      return next(
        new Error(
          `Cannot delete "${cat.name}" because ${assignedProducts} product(s) are assigned to it. Reassign those products first.`
        )
      );
    }

    const childCategories = await Category.countDocuments({ parentCategory: cat._id });
    if (childCategories > 0) {
      res.status(400);
      return next(
        new Error(
          `Cannot delete "${cat.name}" because ${childCategories} sub-category(ies) link to it.`
        )
      );
    }

    if (cat.imagePublicId) {
      await deleteProductImage(cat.imagePublicId).catch(() => {});
    }
    await cat.deleteOne();
    res.json({ message: 'Category deleted successfully' });
  } catch (err) {
    next(err);
  }
};

const getDuplicateCategoriesAdmin = async (req, res, next) => {
  try {
    const [categories, products] = await Promise.all([
      Category.find()
        .populate('parentCategory', 'name slug')
        .sort({ sortOrder: 1, createdAt: 1, name: 1 })
        .lean(),
      Product.find()
        .select('name sku price images image category categoryId occasion occasionIds workType fabric craftIds')
        .lean(),
    ]);

    const groups = buildDuplicateCategoryGroups(categories, products);
    res.json({ groups });
  } catch (err) {
    next(err);
  }
};

const mergeCategoriesAdmin = async (req, res, next) => {
  try {
    const { primaryCategoryId, duplicateCategoryIds } = req.body;

    if (!mongoose.Types.ObjectId.isValid(primaryCategoryId)) {
      res.status(400);
      return next(new Error('Valid primary category ID is required'));
    }

    const dupIds = Array.isArray(duplicateCategoryIds)
      ? Array.from(new Set(duplicateCategoryIds.map((id) => String(id))))
      : [];

    if (dupIds.length === 0 || dupIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      res.status(400);
      return next(new Error('Select at least one valid duplicate category to merge'));
    }

    if (dupIds.includes(String(primaryCategoryId))) {
      res.status(400);
      return next(new Error('Primary category cannot also be in the duplicate list'));
    }

    const [primaryCat, duplicateCats] = await Promise.all([
      Category.findById(primaryCategoryId),
      Category.find({ _id: { $in: dupIds } }),
    ]);

    if (!primaryCat) {
      res.status(404);
      return next(new Error('Primary category not found'));
    }
    if (duplicateCats.length !== dupIds.length) {
      res.status(404);
      return next(new Error('One or more duplicate categories were not found'));
    }

    const primaryType = primaryCat.type || 'category';
    const mismatch = duplicateCats.find((c) => (c.type || 'category') !== primaryType);
    if (mismatch) {
      res.status(400);
      return next(
        new Error(
          `Cannot merge "${mismatch.name}" (${mismatch.type}) into "${primaryCat.name}" (${primaryType}) because their category types differ`
        )
      );
    }

    const allProducts = await Product.find();
    let reassignedProductsCount = 0;

    for (const p of allProducts) {
      let modified = false;
      for (const dupCat of duplicateCats) {
        if (reassignProductCategory(p, dupCat, primaryCat)) {
          modified = true;
        }
      }
      if (modified) {
        await p.save();
        reassignedProductsCount += 1;
      }
    }

    await Category.updateMany(
      { parentCategory: { $in: duplicateCats.map((c) => c._id) } },
      { $set: { parentCategory: primaryCat._id } }
    );

    for (const dupCat of duplicateCats) {
      if (dupCat.imagePublicId) {
        await deleteProductImage(dupCat.imagePublicId).catch(() => {});
      }
      await dupCat.deleteOne();
    }

    res.json({
      message: `Merged ${duplicateCats.length} duplicate(s) into "${primaryCat.name}" and reassigned ${reassignedProductsCount} product(s).`,
      primaryCategory: primaryCat,
      mergedCount: duplicateCats.length,
      reassignedProductsCount,
      deletedCategoryIds: dupIds,
    });
  } catch (err) {
    next(err);
  }
};

// Reviews
const getReviewsAdmin = async (req, res, next) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 }).lean();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

const updateReviewAdmin = async (req, res, next) => {
  try {
    const updates = {};
    if (['pending', 'approved', 'rejected'].includes(req.body?.status)) {
      updates.status = req.body.status;
    }
    if (req.body?.verified !== undefined) {
      updates.verified = Boolean(req.body.verified);
    }
    const review = await Review.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!review) {
      res.status(404);
      return next(new Error('Review not found'));
    }
    res.json(review);
  } catch (err) {
    next(err);
  }
};

const deleteReviewAdmin = async (req, res, next) => {
  try {
    await Review.findByIdAndDelete(req.params.id);
    res.json({ message: 'Review deleted' });
  } catch (err) {
    next(err);
  }
};

// Wishlist Insights
const getWishlistInsightsAdmin = async (req, res, next) => {
  try {
    const entries = await Wishlist.find()
      .populate('productId', 'name images category price discountPrice variants status')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ entries });
  } catch (err) {
    next(err);
  }
};

// Notifications
const syncRecentAdminNotifications = async () => {
  const [orders, products, reviews] = await Promise.all([
    Order.find({ orderStatus: { $in: ['Placed', 'Pending', 'Return Requested'] } })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    Product.find({ isActive: true }).lean(),
    Review.find().sort({ createdAt: -1 }).limit(5).lean(),
  ]);

  const ops = [];
  for (const o of orders) {
    if (o.orderStatus === 'Placed' || o.orderStatus === 'Pending') {
      ops.push({
        updateOne: {
          filter: { eventKey: `order:${o._id}:placed` },
          update: {
            $setOnInsert: {
              recipientRole: 'admin',
              type: 'order',
              title: `New Order ${o.orderId}`,
              description: `${o.shippingAddress?.fullName || 'Customer'} • ₹${o.totalAmount}`,
              link: '/admin/orders',
              orderId: o._id,
              eventKey: `order:${o._id}:placed`,
              createdAt: o.createdAt,
            },
          },
          upsert: true,
        },
      });
    } else if (o.orderStatus === 'Return Requested') {
      ops.push({
        updateOne: {
          filter: { eventKey: `order:${o._id}:return` },
          update: {
            $setOnInsert: {
              recipientRole: 'admin',
              type: 'return',
              title: `Return Requested: ${o.orderId}`,
              description: `${o.shippingAddress?.fullName || 'Customer'} requested a return`,
              link: '/admin/orders',
              orderId: o._id,
              eventKey: `order:${o._id}:return`,
              createdAt: o.updatedAt || o.createdAt,
            },
          },
          upsert: true,
        },
      });
    }
  }

  for (const p of products) {
    for (const v of p.variants || []) {
      if (Number(v.stock) <= 2) {
        const key = `stock:${p._id}:${v.ageGroup}`;
        ops.push({
          updateOne: {
            filter: { eventKey: key },
            update: {
              $setOnInsert: {
                recipientRole: 'admin',
                type: 'stock',
                title: `Low Stock: ${p.name} (${v.ageGroup})`,
                description: v.stock === 0 ? 'Out of stock' : `Only ${v.stock} left`,
                link: '/admin/inventory',
                eventKey: key,
                createdAt: p.updatedAt || p.createdAt,
              },
            },
            upsert: true,
          },
        });
      }
    }
  }

  for (const r of reviews) {
    const key = `review:${r._id}`;
    ops.push({
      updateOne: {
        filter: { eventKey: key },
        update: {
          $setOnInsert: {
            recipientRole: 'admin',
            type: 'review',
            title: `New ${r.rating}★ Review on ${r.productName}`,
            description: `By ${r.name} (${r.city || 'Verified'})`,
            link: '/admin/reviews',
            eventKey: key,
            createdAt: r.createdAt,
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length > 0) {
    await Notification.bulkWrite(ops, { ordered: false }).catch(() => {});
  }
};

const getNotificationsAdmin = async (req, res, next) => {
  try {
    await syncRecentAdminNotifications();
    const adminId = String(req.user._id);

    const [docs, unreadCount] = await Promise.all([
      Notification.find({ recipientRole: 'admin' })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
      Notification.countDocuments({
        recipientRole: 'admin',
        readBy: { $ne: req.user._id },
      }),
    ]);

    const notifications = docs.map((n) => ({
      _id: n._id,
      id: String(n._id),
      type: n.type,
      title: n.title,
      description: n.description,
      timestamp: n.createdAt,
      link: n.link,
      isRead: (n.readBy || []).some((id) => String(id) === adminId),
    }));

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
};

const getUnreadNotificationCountAdmin = async (req, res, next) => {
  try {
    await syncRecentAdminNotifications();
    const unreadCount = await Notification.countDocuments({
      recipientRole: 'admin',
      readBy: { $ne: req.user._id },
    });
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
};

const markNotificationReadAdmin = async (req, res, next) => {
  try {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientRole: 'admin' },
      { $addToSet: { readBy: req.user._id } },
      { new: true }
    );
    if (!updated) {
      res.status(404);
      return next(new Error('Notification not found'));
    }
    const unreadCount = await Notification.countDocuments({
      recipientRole: 'admin',
      readBy: { $ne: req.user._id },
    });
    res.json({ unreadCount, notificationId: updated._id });
  } catch (err) {
    next(err);
  }
};

const markAllNotificationsReadAdmin = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipientRole: 'admin', readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );
    res.json({ unreadCount: 0 });
  } catch (err) {
    next(err);
  }
};

// Reels
const getReelsAdmin = async (req, res, next) => {
  try {
    const reels = await Reel.find()
      .populate('productId', 'name images price')
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean();
    res.json({ reels });
  } catch (err) {
    next(err);
  }
};

const createReelAdmin = async (req, res, next) => {
  try {
    const {
      title,
      description,
      videoUrl,
      thumbnailUrl,
      productId,
      sortOrder,
      isFeatured,
      isPublished,
      isActive,
    } = req.body;

    if (!title || !String(title).trim()) {
      res.status(400);
      return next(new Error('Reel title is required'));
    }

    let finalVideoUrl = (videoUrl || '').trim();
    let videoPublicId = '';
    let finalThumbUrl = (thumbnailUrl || '').trim();
    let thumbnailPublicId = '';

    const videoFile = req.files?.video?.[0];
    const thumbFile = req.files?.thumbnail?.[0];

    if (videoFile) {
      const uploaded = await uploadReelFile(videoFile, 'video');
      finalVideoUrl = uploaded.url;
      videoPublicId = uploaded.public_id || '';
    }
    if (thumbFile) {
      const uploaded = await uploadReelFile(thumbFile, 'image');
      finalThumbUrl = uploaded.url;
      thumbnailPublicId = uploaded.public_id || '';
    }

    if (!finalVideoUrl) {
      res.status(400);
      return next(new Error('Please upload a video file or provide a video URL'));
    }

    const reel = await Reel.create({
      title: String(title).trim(),
      description: String(description || '').trim(),
      videoUrl: finalVideoUrl,
      videoPublicId,
      thumbnailUrl: finalThumbUrl,
      thumbnailPublicId,
      productId: productId && mongoose.Types.ObjectId.isValid(productId) ? productId : null,
      sortOrder: Number(sortOrder) || 0,
      isFeatured: isFeatured === true || isFeatured === 'true',
      isPublished: isPublished === undefined ? true : isPublished === true || isPublished === 'true',
      isActive: isActive === undefined ? true : isActive === true || isActive === 'true',
    });

    const populated = await Reel.findById(reel._id)
      .populate('productId', 'name images price discountPrice variants')
      .lean();

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
};

const ALLOWED_THUMB_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_THUMB_BYTES = 5 * 1024 * 1024;

const updateReelAdmin = async (req, res, next) => {
  try {
    const reel = await Reel.findById(req.params.id);
    if (!reel) {
      res.status(404);
      return next(new Error('Reel not found'));
    }

    if (req.body?.title !== undefined && !String(req.body.title).trim()) {
      res.status(400);
      return next(new Error('Reel title is required'));
    }

    const oldVideoPublicId = reel.videoPublicId || '';
    const oldThumbnailPublicId = reel.thumbnailPublicId || '';
    let shouldDeleteOldVideo = false;
    let shouldDeleteOldThumb = false;

    const videoFile = req.files?.video?.[0];
    if (videoFile) {
      if (!ALLOWED_VIDEO_MIMES.has(videoFile.mimetype)) {
        res.status(400);
        return next(new Error('Video must be an MP4, WEBM, or MOV file'));
      }
      if (videoFile.size > MAX_VIDEO_BYTES) {
        res.status(400);
        return next(new Error('Video file must be 50MB or smaller'));
      }
      const uploadedVideo = await uploadReelFile(videoFile, 'video');
      reel.videoUrl = uploadedVideo.url;
      reel.videoPublicId = uploadedVideo.public_id || '';
      shouldDeleteOldVideo = Boolean(
        oldVideoPublicId && oldVideoPublicId !== reel.videoPublicId
      );
    }

    const thumbFile = req.files?.thumbnail?.[0] || req.file;
    if (thumbFile) {
      if (!ALLOWED_THUMB_MIMES.has(thumbFile.mimetype)) {
        res.status(400);
        return next(new Error('Thumbnail must be a JPG, PNG, or WEBP image'));
      }
      if (thumbFile.size > MAX_THUMB_BYTES) {
        res.status(400);
        return next(new Error('Thumbnail image must be 5MB or smaller'));
      }
      const uploaded = await uploadReelFile(thumbFile, 'image');
      reel.thumbnailUrl = uploaded.url;
      reel.thumbnailPublicId = uploaded.public_id || '';
      shouldDeleteOldThumb = Boolean(
        oldThumbnailPublicId && oldThumbnailPublicId !== reel.thumbnailPublicId
      );
    } else if (
      req.body?.removeThumbnail === true ||
      req.body?.removeThumbnail === 'true'
    ) {
      reel.thumbnailUrl = '';
      reel.thumbnailPublicId = '';
      shouldDeleteOldThumb = Boolean(oldThumbnailPublicId);
    }

    const allowedFields = [
      'title',
      'description',
      'videoUrl',
      'thumbnailUrl',
      'productId',
      'sortOrder',
      'isFeatured',
      'isPublished',
      'isActive',
    ];
    for (const field of allowedFields) {
      if (req.body?.[field] === undefined) continue;
      if (field === 'videoUrl' && videoFile) continue;
      if (field === 'thumbnailUrl' && thumbFile) continue;
      if (field === 'productId') {
        reel.productId =
          req.body.productId && mongoose.Types.ObjectId.isValid(req.body.productId)
            ? req.body.productId
            : null;
      } else if (field === 'sortOrder') {
        reel.sortOrder = Number(req.body.sortOrder) || 0;
      } else if (['isFeatured', 'isPublished', 'isActive'].includes(field)) {
        reel[field] = req.body[field] === true || req.body[field] === 'true';
      } else {
        reel[field] = typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field];
      }
    }

    if (!reel.videoUrl) {
      res.status(400);
      return next(new Error('Video file or URL is required'));
    }

    await reel.save();

    if (shouldDeleteOldVideo && oldVideoPublicId) {
      await deleteProductImage(oldVideoPublicId, 'video').catch(() => {});
    }
    if (shouldDeleteOldThumb && oldThumbnailPublicId) {
      await deleteProductImage(oldThumbnailPublicId, 'image').catch(() => {});
    }

    const populated = await Reel.findById(reel._id)
      .populate('productId', 'name images price discountPrice variants')
      .lean();
    res.json(populated);
  } catch (err) {
    next(err);
  }
};

const deleteReelAdmin = async (req, res, next) => {
  try {
    await Reel.findByIdAndDelete(req.params.id);
    res.json({ message: 'Reel deleted' });
  } catch (err) {
    next(err);
  }
};

// Settings
const getSettingsAdmin = async (req, res, next) => {
  try {
    let settings = await StoreSetting.findOne({ key: 'default' }).lean();
    if (!settings) {
      settings = await StoreSetting.create({ key: 'default' });
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
};

const updateSettingsAdmin = async (req, res, next) => {
  try {
    const settings = await StoreSetting.findOneAndUpdate(
      { key: 'default' },
      { $set: req.body },
      { new: true, upsert: true }
    );
    res.json({ settings });
  } catch (err) {
    next(err);
  }
};

// Admin Profile & Account Security
const ADMIN_PERMISSIONS = [
  'Manage Products & Inventory',
  'Manage Categories & Homepage',
  'Manage Orders & Refunds',
  'Manage Customers & Reviews',
  'Manage Coupons & Hero Banners',
  'View Store Analytics',
];

const formatAdminProfile = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || '',
  avatar: user.avatar || '',
  role: user.role,
  permissions: ADMIN_PERMISSIONS,
  isActive: user.isActive !== false,
  lastLoginAt: user.lastLoginAt || null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  loginHistory: (user.loginHistory || []).slice(0, 20),
  notificationPreferences: {
    newOrders: user.notificationPreferences?.newOrders !== false,
    lowStockAlerts: user.notificationPreferences?.lowStockAlerts !== false,
    customerReviews: user.notificationPreferences?.customerReviews !== false,
    securityAlerts: user.notificationPreferences?.securityAlerts !== false,
  },
});

const getAdminProfile = async (req, res, next) => {
  try {
    const [admin, activities, recentProducts, recentOrders] = await Promise.all([
      User.findById(req.user._id).select('-password').lean(),
      AdminActivity.find({ adminId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Product.find()
        .select('name updatedAt createdAt')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      Order.find()
        .select('orderId orderStatus updatedAt')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
    ]);

    if (!admin) {
      res.status(404);
      return next(new Error('Admin account not found'));
    }

    const derivedActions = [
      ...activities.map((a) => ({
        _id: a._id,
        action: a.action,
        details: a.details,
        timestamp: a.createdAt,
      })),
      ...recentProducts.map((p) => ({
        _id: `prod-${p._id}`,
        action: 'Product Updated',
        details: p.name,
        timestamp: p.updatedAt || p.createdAt,
      })),
      ...recentOrders.map((o) => ({
        _id: `ord-${o._id}`,
        action: `Order ${o.orderStatus}`,
        details: o.orderId,
        timestamp: o.updatedAt,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 20);

    res.json({
      profile: formatAdminProfile(admin),
      activities: derivedActions,
    });
  } catch (err) {
    next(err);
  }
};

const updateAdminProfile = async (req, res, next) => {
  try {
    const admin = await User.findById(req.user._id).select('+password');
    if (!admin) {
      res.status(404);
      return next(new Error('Admin account not found'));
    }

    const { name, email, phone, currentPassword, removeAvatar } = req.body;
    const changedFields = [];

    if (name !== undefined) {
      if (!String(name).trim()) {
        res.status(400);
        return next(new Error('Full name is required'));
      }
      if (String(name).trim() !== admin.name) {
        admin.name = String(name).trim();
        changedFields.push('Name');
      }
    }

    if (phone !== undefined) {
      const cleaned = String(phone).trim();
      if (cleaned && !/^\d{10}$/.test(cleaned)) {
        res.status(400);
        return next(new Error('Please enter a valid 10-digit mobile number'));
      }
      if (cleaned !== (admin.phone || '')) {
        admin.phone = cleaned;
        changedFields.push('Mobile');
      }
    }

    if (email !== undefined) {
      const normalized = String(email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        res.status(400);
        return next(new Error('Please enter a valid email address'));
      }
      if (normalized !== admin.email) {
        if (!currentPassword || !(await admin.matchPassword(currentPassword))) {
          res.status(401);
          return next(new Error('Current password is required to change your email address'));
        }
        const exists = await User.findOne({ email: normalized, _id: { $ne: admin._id } }).lean();
        if (exists) {
          res.status(400);
          return next(new Error('This email address is already in use'));
        }
        admin.email = normalized;
        changedFields.push('Email');
      }
    }

    const oldAvatarPublicId = admin.avatarPublicId || '';
    let shouldDeleteOldAvatar = false;

    if (req.file) {
      const [uploaded] = await uploadProductImages([req.file], req);
      if (uploaded) {
        admin.avatar = uploaded.url;
        admin.avatarPublicId = uploaded.public_id || '';
        shouldDeleteOldAvatar = Boolean(
          oldAvatarPublicId && oldAvatarPublicId !== admin.avatarPublicId
        );
        changedFields.push('Profile Photo');
      }
    } else if (removeAvatar === true || removeAvatar === 'true') {
      admin.avatar = '';
      admin.avatarPublicId = '';
      shouldDeleteOldAvatar = Boolean(oldAvatarPublicId);
      changedFields.push('Removed Profile Photo');
    }

    await admin.save();

    if (shouldDeleteOldAvatar && oldAvatarPublicId) {
      await deleteProductImage(oldAvatarPublicId).catch(() => {});
    }

    if (changedFields.length > 0) {
      await AdminActivity.create({
        adminId: admin._id,
        action: 'Profile Updated',
        details: `Updated: ${changedFields.join(', ')}`,
      }).catch(() => {});
    }

    res.json({ profile: formatAdminProfile(admin) });
  } catch (err) {
    next(err);
  }
};

const changeAdminPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400);
      return next(new Error('Current password and new password are required'));
    }
    if (String(newPassword).length < 6) {
      res.status(400);
      return next(new Error('New password must be at least 6 characters'));
    }

    const admin = await User.findById(req.user._id).select('+password');
    if (!admin || !(await admin.matchPassword(currentPassword))) {
      res.status(401);
      return next(new Error('Current password is incorrect'));
    }

    admin.password = newPassword;
    await admin.save();

    await AdminActivity.create({
      adminId: admin._id,
      action: 'Password Changed',
      details: 'Admin account password was updated',
    }).catch(() => {});

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
};

const logoutAllAdminSessions = async (req, res, next) => {
  try {
    const admin = await User.findById(req.user._id);
    if (!admin) {
      res.status(404);
      return next(new Error('Admin account not found'));
    }
    admin.tokenVersion = (admin.tokenVersion || 0) + 1;
    await admin.save();

    await AdminActivity.create({
      adminId: admin._id,
      action: 'Logged Out All Devices',
      details: 'Invalidated all active admin JWT sessions',
    }).catch(() => {});

    res.json({ message: 'Logged out from all devices. Please sign in again.' });
  } catch (err) {
    next(err);
  }
};

const updateAdminPreferences = async (req, res, next) => {
  try {
    const admin = await User.findById(req.user._id);
    if (!admin) {
      res.status(404);
      return next(new Error('Admin account not found'));
    }

    const prefs = req.body || {};
    admin.notificationPreferences = {
      newOrders:
        prefs.newOrders !== undefined
          ? Boolean(prefs.newOrders)
          : admin.notificationPreferences?.newOrders !== false,
      lowStockAlerts:
        prefs.lowStockAlerts !== undefined
          ? Boolean(prefs.lowStockAlerts)
          : admin.notificationPreferences?.lowStockAlerts !== false,
      customerReviews:
        prefs.customerReviews !== undefined
          ? Boolean(prefs.customerReviews)
          : admin.notificationPreferences?.customerReviews !== false,
      securityAlerts:
        prefs.securityAlerts !== undefined
          ? Boolean(prefs.securityAlerts)
          : admin.notificationPreferences?.securityAlerts !== false,
    };

    await admin.save();

    await AdminActivity.create({
      adminId: admin._id,
      action: 'Notification Preferences Updated',
      details: 'Updated admin notification settings',
    }).catch(() => {});

    res.json({
      notificationPreferences: admin.notificationPreferences,
      message: 'Preferences saved',
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAdminDashboard,
  getCustomersAdmin,
  getCustomerDetailsAdmin,
  toggleCustomerStatusAdmin,
  deleteCustomerAdmin,
  getCouponsAdmin,
  createCouponAdmin,
  updateCouponAdmin,
  deleteCouponAdmin,
  getInventoryAdmin,
  adjustInventoryAdmin,
  getCategoriesAdmin,
  getDuplicateCategoriesAdmin,
  mergeCategoriesAdmin,
  createCategoryAdmin,
  updateCategoryAdmin,
  reassignCategoryProductsAdmin,
  deleteCategoryAdmin,
  getReviewsAdmin,
  updateReviewAdmin,
  deleteReviewAdmin,
  getWishlistInsightsAdmin,
  getNotificationsAdmin,
  getUnreadNotificationCountAdmin,
  markNotificationReadAdmin,
  markAllNotificationsReadAdmin,
  getReelsAdmin,
  createReelAdmin,
  updateReelAdmin,
  deleteReelAdmin,
  getSettingsAdmin,
  updateSettingsAdmin,
  getAdminProfile,
  updateAdminProfile,
  changeAdminPassword,
  logoutAllAdminSessions,
  updateAdminPreferences,
};
