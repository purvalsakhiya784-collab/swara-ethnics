const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const InventoryLog = require('../models/InventoryLog');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { ensureDefaultPublishedTerms } = require('./termsController');
const { emitToAdmins, emitToUser } = require('../socket');
const { uploadProductImages } = require('../middleware/uploadMiddleware');
const { createCustomerNotification } = require('../utils/customerNotifications');
const {
  sendOrderConfirmationEmail,
  sendOrderStatusUpdateEmail,
  sendOrderCancelledEmail,
  sendPaymentSuccessEmail,
  sendPaymentFailureEmail,
  sendPaymentUnderReviewEmail,
  sendAdminNewOrderEmail,
  sendAdminOrderCancelledEmail,
  validateSmtpConfig,
  getGmailApiConfig,
} = require('../utils/emailService');

const inFlightOrderEmails = new Set();

const isOrderEmailSent = (order, eventKey) => {
  if (!order || !eventKey) return true;
  const sentList = Array.isArray(order.emailNotificationsSent)
    ? order.emailNotificationsSent
    : [];
  if (sentList.includes(eventKey)) return true;
  if (order._id && inFlightOrderEmails.has(`${order._id}:${eventKey}`)) return true;
  return false;
};

const markOrderEmailSent = async (order, eventKey) => {
  if (!order || !eventKey) return;
  const sentList = Array.isArray(order.emailNotificationsSent)
    ? order.emailNotificationsSent
    : [];
  if (!sentList.includes(eventKey)) {
    order.emailNotificationsSent = [...sentList, eventKey];
  }
  if (
    order._id &&
    typeof Order.updateOne === 'function' &&
    (mongoose.connection.readyState === 1 || Order.__isMocked === true)
  ) {
    await Order.updateOne(
      { _id: order._id },
      { $addToSet: { emailNotificationsSent: eventKey } }
    ).catch(() => {});
  }
};

const extractRecipientDomain = (email) => {
  const value = String(email || '').trim();
  const atIndex = value.lastIndexOf('@');
  if (atIndex === -1 || atIndex === value.length - 1) return 'unknown';
  return value.slice(atIndex + 1).toLowerCase();
};

const logOrderEmailSkipped = ({ event, recipientType = 'customer', order, reason }) => {
  console.warn('[EmailAudit] Skipped:', {
    event,
    recipientType,
    recipientDomain: 'missing',
    orderId: order?.orderId || null,
    delivered: false,
    reason,
  });
};

const dispatchOrderEmail = ({ event, recipientType, recipientDomain, order, eventKey, sendFn }) => {
  const lockKey = order?._id && eventKey ? `${order._id}:${eventKey}` : null;
  if (eventKey && isOrderEmailSent(order, eventKey)) {
    return;
  }
  if (lockKey) inFlightOrderEmails.add(lockKey);

  Promise.resolve()
    .then(async () => {
      const result = await sendFn();
      if (result?.delivered !== true) {
        throw new Error('Email provider did not confirm delivery acceptance');
      }
      if (eventKey) {
        await markOrderEmailSent(order, eventKey);
      }
      console.info('[EmailAudit] Delivered:', {
        event,
        recipientType,
        recipientDomain: recipientDomain || 'unknown',
        orderId: order?.orderId || null,
        provider: result?.transport || 'unknown',
        httpStatus: result?.status || null,
        status: 'accepted',
        messageId: result?.messageId || null,
        delivered: true,
      });
    })
    .catch((err) => {
      const failedProvider = String(err?.code || '').startsWith('GMAIL_')
        ? 'gmail_api'
        : err?.code === 'RESEND_API_ERROR'
          ? 'resend'
          : 'smtp';
      console.error('[EmailAudit] Delivery failed:', {
        event,
        recipientType,
        recipientDomain: recipientDomain || 'unknown',
        orderId: order?.orderId || null,
        provider: failedProvider,
        status: err?.status || err?.code || 'ERROR',
        delivered: false,
        reason: err?.message || 'Email dispatch failed',
      });
    })
    .finally(() => {
      if (lockKey) inFlightOrderEmails.delete(lockKey);
    });
};

const resolveOrderCustomerContact = async (order, reqUser = null) => {
  let email = '';
  let name = '';

  if (order?.user && typeof order.user === 'object' && order.user.email) {
    email = String(order.user.email).trim();
    name = String(order.user.name || '').trim();
  } else if (order?.user && typeof User.findById === 'function') {
    try {
      const dbUser = await User.findById(order.user).select('name email').lean();
      if (dbUser) {
        email = String(dbUser.email || '').trim();
        name = String(dbUser.name || '').trim();
      }
    } catch {
      // non-blocking
    }
  }

  if (!email && reqUser?.email) {
    email = String(reqUser.email).trim();
    name = name || String(reqUser.name || '').trim();
  }
  if (!email && order?.billingAddress?.email) {
    email = String(order.billingAddress.email).trim();
  }
  if (!name) {
    name =
      String(order?.billingAddress?.fullName || '').trim() ||
      String(order?.shippingAddress?.fullName || '').trim() ||
      'Valued Customer';
  }

  return { email, name };
};

const resolveAdminNotificationEmails = async () => {
  const configured = String(process.env.ADMIN_NOTIFICATION_EMAIL || '').trim();
  if (configured) {
    return configured
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  const emails = new Set();
  if (typeof User.find === 'function') {
    try {
      const admins = await User.find({ role: 'admin', isActive: { $ne: false } })
        .select('email')
        .lean();
      for (const adm of admins || []) {
        if (adm?.email) emails.add(String(adm.email).trim());
      }
    } catch {
      // non-blocking
    }
  }
  return Array.from(emails);
};

const generateUniqueInvoiceNumber = async () => {
  const year = new Date().getFullYear();
  const count = await Order.countDocuments({
    invoiceNumber: { $exists: true, $nin: [null, ''] },
  });
  let seq = count + 1;
  while (true) {
    const candidate = `INV-${year}-${String(seq).padStart(4, '0')}`;
    const exists = await Order.findOne({ invoiceNumber: candidate }).select('_id').lean();
    if (!exists) return candidate;
    seq += 1;
  }
};

const ensureOrderInvoiceNumber = async (order) => {
  if (!order || order.invoiceNumber) return order?.invoiceNumber || '';
  order.invoiceNumber = await generateUniqueInvoiceNumber();
  order.invoiceGeneratedAt = order.invoiceGeneratedAt || new Date();
  await order.save();
  return order.invoiceNumber;
};
const StoreSetting = require('../models/StoreSetting');
const { isRazorpayEnabled, getRazorpayInstance } = require('../config/razorpay');
const { getEffectivePaymentSettings } = require('./paymentSettingsController');

const computeCouponDiscount = async ({ code, subtotal, userId }) => {
  if (!code || !String(code).trim()) return { discountAmount: 0, coupon: null };
  const normalized = String(code).trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalized });
  if (!coupon || !coupon.isActive) {
    throw new Error('Invalid or inactive coupon code');
  }
  const now = new Date();
  if (coupon.startDate && now < new Date(coupon.startDate)) {
    throw new Error('This coupon is not active yet');
  }
  if (coupon.expiryDate && now > new Date(coupon.expiryDate)) {
    throw new Error('This coupon has expired');
  }
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    throw new Error('Coupon usage limit reached');
  }
  if (coupon.minPurchaseAmount > 0 && subtotal < coupon.minPurchaseAmount) {
    throw new Error(`Minimum purchase of ₹${coupon.minPurchaseAmount} required`);
  }
  if (userId && coupon.perCustomerLimit > 0) {
    const entry = (coupon.usedBy || []).find(
      (u) => String(u.userId) === String(userId)
    );
    if (entry && entry.count >= coupon.perCustomerLimit) {
      throw new Error('You have already reached the usage limit for this coupon');
    }
  }
  if (!['percentage', 'fixed'].includes(coupon.discountType) || !(Number(coupon.discountValue) > 0)) {
    throw new Error('Invalid coupon discount configuration');
  }
  let discount =
    coupon.discountType === 'percentage'
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : Number(coupon.discountValue) || 0;
  if (coupon.maxDiscountAmount > 0) {
    discount = Math.min(discount, coupon.maxDiscountAmount);
  }
  discount = Math.max(0, Math.min(discount, subtotal));
  return { discountAmount: discount, coupon };
};

const validateCouponPublic = async (req, res, next) => {
  try {
    const { code, subtotal } = req.body;
    if (!code || !String(code).trim()) {
      res.status(400);
      return next(new Error('Please enter a coupon code'));
    }
    const result = await computeCouponDiscount({
      code,
      subtotal: Number(subtotal) || 0,
      userId: req.user?._id,
    });
    res.json({
      valid: true,
      code: result.coupon?.code || '',
      title: result.coupon?.title || '',
      discountType: result.coupon?.discountType || '',
      discountValue: result.coupon?.discountValue || 0,
      discountAmount: result.discountAmount,
    });
  } catch (err) {
    res.status(400);
    next(err);
  }
};

const getActiveCouponsPublic = async (req, res, next) => {
  try {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ expiryDate: null }, { expiryDate: { $gte: now } }] },
      ],
    })
      .select('code title discountType discountValue minPurchaseAmount maxDiscountAmount expiryDate isOfferBanner usageLimit usedCount')
      .sort({ isOfferBanner: -1, createdAt: -1 })
      .lean();

    const available = coupons
      .filter((c) => !(c.usageLimit > 0 && c.usedCount >= c.usageLimit))
      .map(({ usageLimit, usedCount, ...rest }) => rest);

    res.json({ coupons: available });
  } catch (err) {
    next(err);
  }
};

const generateReadableOrderId = async () => {
  const year = new Date().getFullYear();
  const prefix = `ORD-${year}-`;
  const existingOrders = await Order.find({ orderId: new RegExp(`^${prefix}`) })
    .select('orderId')
    .lean();

  let maxNumber = 1000;
  for (const ord of existingOrders) {
    const parts = (ord.orderId || '').split('-');
    const num = parseInt(parts[2], 10);
    if (!Number.isNaN(num) && num > maxNumber) {
      maxNumber = num;
    }
  }
  return `${prefix}${maxNumber + 1}`;
};

const rollbackStock = async (decremented) => {
  for (const entry of decremented) {
    await Product.updateOne(
      { _id: entry.productId, 'variants.ageGroup': entry.ageGroup },
      { $inc: { 'variants.$.stock': entry.quantity } }
    ).catch(() => {});
  }
};

const DEFAULT_ANNOUNCEMENT_TEXT =
  'Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders';

const getStoreConfig = async (req, res) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Surrogate-Control': 'no-store',
  });

  let homepageSections = null;
  let announcement = {
    enabled: true,
    isVisible: true,
    text: DEFAULT_ANNOUNCEMENT_TEXT,
    bgColor: '#8B1E3F',
    textColor: '#FEF3C7',
    marquee: false,
  };
  try {
    const setting = await StoreSetting.findOne({ key: 'default' })
      .select(
        'homepageSections announcementBar announcementEnabled announcementBgColor announcementTextColor announcementMarquee'
      )
      .lean();
    homepageSections = setting?.homepageSections || null;
    if (setting) {
      const visible = setting.announcementEnabled !== false;
      announcement = {
        enabled: visible,
        isVisible: visible,
        text: setting.announcementBar || DEFAULT_ANNOUNCEMENT_TEXT,
        bgColor: setting.announcementBgColor || '#8B1E3F',
        textColor: setting.announcementTextColor || '#FEF3C7',
        marquee: Boolean(setting.announcementMarquee),
      };
    }
  } catch {
    homepageSections = null;
  }
  res.json({
    razorpayEnabled: isRazorpayEnabled(),
    razorpayKeyId: isRazorpayEnabled() ? process.env.RAZORPAY_KEY_ID : '',
    storeWhatsappNumber: process.env.STORE_WHATSAPP_NUMBER || '919925917011',
    storeName: process.env.STORE_NAME || 'SwaraEthnics',
    homepageSections,
    announcement,
  });
};

const createOrder = async (req, res, next) => {
  const decremented = [];

  try {
    if (req.user && req.user.isActive === false) {
      res.status(403);
      return next(new Error('Your account has been deactivated. You cannot place new orders.'));
    }

    const {
      shippingAddress,
      billingAddress,
      billingSameAsShipping = true,
      items,
      paymentMethod,
      couponCode,
      termsAccepted,
    } = req.body;

    if (termsAccepted !== true) {
      res.status(400);
      return next(new Error('Please accept the Terms & Conditions before placing your order'));
    }

    if (!shippingAddress || !Array.isArray(items) || items.length === 0) {
      res.status(400);
      return next(new Error('Shipping address and at least one order item are required'));
    }

    if (!/^\d{10}$/.test(String(shippingAddress.phone || '').trim())) {
      res.status(400);
      return next(new Error('Please enter a valid 10-digit mobile number'));
    }

    let resolvedBilling = null;
    const sameAsShipping = billingSameAsShipping !== false && billingSameAsShipping !== 'false';
    if (sameAsShipping) {
      resolvedBilling = {
        fullName: String(shippingAddress.fullName || '').trim(),
        phone: String(shippingAddress.phone || '').trim(),
        email: String(billingAddress?.email || req.user?.email || '').trim(),
        street: String(shippingAddress.street || '').trim(),
        city: String(shippingAddress.city || '').trim(),
        state: String(shippingAddress.state || '').trim(),
        pincode: String(shippingAddress.pincode || '').trim(),
      };
    } else {
      if (
        !billingAddress ||
        !String(billingAddress.fullName || '').trim() ||
        !String(billingAddress.street || '').trim() ||
        !String(billingAddress.city || '').trim() ||
        !String(billingAddress.state || '').trim() ||
        !String(billingAddress.pincode || '').trim()
      ) {
        res.status(400);
        return next(new Error('Complete billing address details are required'));
      }
      if (!/^\d{10}$/.test(String(billingAddress.phone || '').trim())) {
        res.status(400);
        return next(new Error('Please enter a valid 10-digit billing mobile number'));
      }
      resolvedBilling = {
        fullName: String(billingAddress.fullName).trim(),
        phone: String(billingAddress.phone).trim(),
        email: String(billingAddress.email || req.user?.email || '').trim(),
        street: String(billingAddress.street).trim(),
        city: String(billingAddress.city).trim(),
        state: String(billingAddress.state).trim(),
        pincode: String(billingAddress.pincode).trim(),
      };
    }

    const paymentSettings = await getEffectivePaymentSettings();
    const isPaymentMethodAllowed =
      (paymentMethod === 'COD' && paymentSettings.codEnabled) ||
      (paymentMethod === 'WhatsApp' && paymentSettings.whatsappEnabled) ||
      (paymentMethod === 'Razorpay' && paymentSettings.razorpayEnabled);

    if (!isPaymentMethodAllowed) {
      res.status(400);
      return next(
        new Error(
          `${paymentMethod || 'Selected'} payment is currently unavailable. Please select an enabled payment method.`
        )
      );
    }

    const orderItems = [];
    let totalAmount = 0;

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!item.product || !item.ageGroup || !qty || qty < 1) {
        await rollbackStock(decremented);
        res.status(400);
        return next(new Error('Each order item must specify product, ageGroup, and valid quantity'));
      }

      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: item.product,
          isActive: true,
          variants: {
            $elemMatch: {
              ageGroup: item.ageGroup,
              stock: { $gte: qty },
            },
          },
        },
        { $inc: { 'variants.$.stock': -qty } },
        { new: true }
      );

      if (!updatedProduct) {
        await rollbackStock(decremented);
        const existing = await Product.findById(item.product).lean();
        res.status(400);
        if (!existing) {
          return next(new Error('One of the requested products is no longer available'));
        }
        const matchedVariant = existing.variants.find((v) => v.ageGroup === item.ageGroup);
        if (!matchedVariant) {
          return next(new Error(`Size ${item.ageGroup} is unavailable for ${existing.name}`));
        }
        return next(
          new Error(
            `Only ${matchedVariant.stock} left in stock for ${existing.name} (${item.ageGroup})`
          )
        );
      }

      decremented.push({
        productId: updatedProduct._id,
        ageGroup: item.ageGroup,
        quantity: qty,
      });

      const variant = updatedProduct.variants.find((v) => v.ageGroup === item.ageGroup);
      const unitPrice = Number(variant.price);
      totalAmount += unitPrice * qty;

      orderItems.push({
        product: updatedProduct._id,
        name: updatedProduct.name,
        image: updatedProduct.images?.[0]?.url || '',
        ageGroup: item.ageGroup,
        price: unitPrice,
        quantity: qty,
      });
    }

    let discountAmount = 0;
    let appliedCoupon = null;
    if (couponCode && String(couponCode).trim()) {
      try {
        const couponRes = await computeCouponDiscount({
          code: couponCode,
          subtotal: totalAmount,
          userId: req.user?._id,
        });
        discountAmount = couponRes.discountAmount;
        appliedCoupon = couponRes.coupon;
      } catch (couponErr) {
        await rollbackStock(decremented);
        res.status(400);
        return next(couponErr);
      }
    }

    const shippingAmount = 0;
    const finalAmount = Math.max(0, totalAmount - discountAmount + shippingAmount);
    const orderId = await generateReadableOrderId();
    let razorpayOrder = null;

    if (paymentMethod === 'Razorpay') {
      const rzp = getRazorpayInstance();
      razorpayOrder = await rzp.orders.create({
        amount: Math.round(finalAmount * 100),
        currency: 'INR',
        receipt: orderId,
      });
    }

    const activePolicy = await ensureDefaultPublishedTerms();

    const order = await Order.create({
      orderId,
      user: req.user ? req.user._id : null,
      shippingAddress,
      billingAddress: resolvedBilling,
      billingSameAsShipping: sameAsShipping,
      items: orderItems,
      subtotalAmount: totalAmount,
      shippingAmount,
      totalAmount: finalAmount,
      couponCode: appliedCoupon ? appliedCoupon.code : '',
      discountAmount,
      paymentMethod,
      paymentStatus: 'Pending',
      razorpayOrderId: razorpayOrder ? razorpayOrder.id : '',
      orderStatus: 'Pending',
      termsAcceptance: {
        accepted: true,
        version: activePolicy?.version || '1.0',
        policyId: activePolicy?._id || null,
        acceptedAt: new Date(),
      },
    });

    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
      if (req.user?._id) {
        const idx = (appliedCoupon.usedBy || []).findIndex(
          (u) => String(u.userId) === String(req.user._id)
        );
        if (idx >= 0) {
          appliedCoupon.usedBy[idx].count += 1;
        } else {
          appliedCoupon.usedBy.push({ userId: req.user._id, count: 1 });
        }
      }
      await appliedCoupon.save().catch(() => {});
    }

    try {
      const notif = await Notification.create({
        recipientRole: 'admin',
        type: 'order',
        title: `New Order ${order.orderId}`,
        description: `${shippingAddress?.fullName || 'Customer'} • ₹${finalAmount}`,
        link: '/admin/orders',
        orderId: order._id,
        eventKey: `order:${order._id}:placed`,
      });
      emitToAdmins('admin:notification', { notification: notif });
    } catch {
      // ignore duplicate or non-blocking notification failure
    }

    if (order.user) {
      createCustomerNotification({
        customerId: order.user,
        title: `Order Placed (${order.orderId})`,
        message: `Thank you! Your order ${order.orderId} for ₹${finalAmount} has been received.`,
        category: 'Orders',
        relatedOrderId: order._id,
        actionUrl: `/orders?orderId=${order.orderId}`,
        actionLabel: 'View Order',
        eventKey: `cust:order:${order._id}:placed`,
      });
      createCustomerNotification({
        customerId: order.user,
        title:
          paymentMethod === 'COD'
            ? `COD Order Confirmed (${order.orderId})`
            : `Payment Pending (${order.orderId})`,
        message:
          paymentMethod === 'COD'
            ? `Cash on Delivery selected for order ${order.orderId} (₹${finalAmount}).`
            : `Complete your WhatsApp/UPI payment for order ${order.orderId} (₹${finalAmount}).`,
        category: 'Payments',
        relatedOrderId: order._id,
        actionUrl: `/orders?orderId=${order.orderId}`,
        actionLabel: 'Order Details',
        eventKey: `cust:order:${order._id}:payment-init`,
      });
    }

    const contact = await resolveOrderCustomerContact(order, req.user);
    if (contact.email) {
      dispatchOrderEmail({
        event: 'order_placed',
        recipientType: 'customer',
        recipientDomain: extractRecipientDomain(contact.email),
        order,
        eventKey: 'order_confirmation',
        sendFn: () =>
          sendOrderConfirmationEmail({
            to: contact.email,
            customerName: contact.name,
            order,
          }),
      });
    } else {
      logOrderEmailSkipped({
        event: 'order_placed',
        order,
        reason: 'missing_customer_email',
      });
    }
    resolveAdminNotificationEmails()
      .then((adminEmails) => {
        if (adminEmails.length > 0) {
          dispatchOrderEmail({
            event: 'admin_new_order',
            recipientType: 'admin',
            recipientDomain: extractRecipientDomain(adminEmails[0]),
            order,
            eventKey: 'admin_new_order',
            sendFn: async () => {
              const results = await Promise.all(
                adminEmails.map((adminEmail) =>
                  sendAdminNewOrderEmail({
                    to: adminEmail,
                    order,
                    customerName: contact.name,
                    customerEmail: contact.email,
                  })
                )
              );
              return results[0] || { delivered: false };
            },
          });
        }
      })
      .catch(() => {});

    res.status(201).json({
      order,
      storeWhatsappNumber: process.env.STORE_WHATSAPP_NUMBER || '919925917011',
      upiId: process.env.STORE_UPI_ID || '',
      razorpayOrder,
      razorpayKeyId: isRazorpayEnabled() ? process.env.RAZORPAY_KEY_ID : '',
    });
  } catch (err) {
    await rollbackStock(decremented);
    next(err);
  }
};

const verifyRazorpayPayment = async (req, res, next) => {
  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!isRazorpayEnabled()) {
      res.status(400);
      return next(new Error('Razorpay is not enabled'));
    }

    const order = await Order.findById(orderId);
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const previousPaymentStatus = order.paymentStatus;
    const previousOrderStatus = order.orderStatus;
    if (expectedSignature !== razorpay_signature) {
      order.paymentStatus = 'Failed';
      await order.save();
      if (previousPaymentStatus !== 'Failed') {
        const contact = await resolveOrderCustomerContact(order, req.user);
        if (contact.email) {
          dispatchOrderEmail({
            event: 'payment_failed',
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order,
            eventKey: 'payment:Failed',
            sendFn: () =>
              sendPaymentFailureEmail({
                to: contact.email,
                customerName: contact.name,
                order,
                reason: 'Invalid Razorpay payment signature',
              }),
          });
        }
      }
      res.status(400);
      return next(new Error('Invalid payment signature'));
    }

    order.paymentStatus = 'Paid';
    order.razorpayPaymentId = razorpay_payment_id;
    if (order.orderStatus === 'Placed') {
      order.orderStatus = 'Confirmed';
    }
    await order.save();

    if (previousPaymentStatus !== 'Paid') {
      const contact = await resolveOrderCustomerContact(order, req.user);
      if (contact.email) {
        dispatchOrderEmail({
          event: 'payment_success',
          recipientType: 'customer',
          recipientDomain: extractRecipientDomain(contact.email),
          order,
          eventKey: 'payment:Paid',
          sendFn: () =>
            sendPaymentSuccessEmail({
              to: contact.email,
              customerName: contact.name,
              order,
            }),
        });
        if (order.orderStatus === 'Confirmed' && previousOrderStatus !== 'Confirmed') {
          dispatchOrderEmail({
            event: 'order_confirmed',
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order,
            eventKey: 'status:Confirmed',
            sendFn: () =>
              sendOrderStatusUpdateEmail({
                to: contact.email,
                customerName: contact.name,
                order,
              }),
          });
        }
      }
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
};

const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
};

const getOrderInvoice = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate(
      'user',
      'name email phone'
    );
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    const ownerId = order.user?._id || order.user;
    const isOwner = ownerId && String(ownerId) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      res.status(403);
      return next(new Error('You are not authorized to access this invoice'));
    }

    if (order.orderStatus === 'Cancelled' && !order.invoiceNumber) {
      res.status(400);
      return next(new Error('Invoice is not available for cancelled unpaid orders'));
    }

    await ensureOrderInvoiceNumber(order);

    const setting = await StoreSetting.findOne({ key: 'default' }).lean().catch(() => null);
    res.json({
      order,
      store: {
        storeName: setting?.storeName || process.env.STORE_NAME || 'Swara Ethnics',
        tagline: setting?.tagline || 'Little Elegance, Big Traditions',
        businessAddress:
          setting?.businessAddress ||
          process.env.STORE_ADDRESS ||
          'CG Road, Ahmedabad, Gujarat 380009',
        whatsappNumber: setting?.whatsappNumber || process.env.STORE_WHATSAPP_NUMBER || '919925917011',
        supportEmail: setting?.supportEmail || 'support@swaraethnics.in',
        gstin: (setting?.gstin || process.env.STORE_GSTIN || '').trim(),
        websiteUrl: (process.env.CLIENT_URL || '').split(',')[0].trim() || 'https://swara-ethnics-frontend.onrender.com',
      },
    });
  } catch (err) {
    next(err);
  }
};

const getAllOrdersAdmin = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'All') {
      filter.orderStatus = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [
        { orderId: regex },
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.phone': regex },
      ];
    }

    const orders = await Order.find(filter)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });

    res.json({ orders, total: orders.length });
  } catch (err) {
    next(err);
  }
};

const getAdminDashboardStats = async (req, res, next) => {
  try {
    const [orders, products] = await Promise.all([
      Order.find().sort({ createdAt: -1 }).lean(),
      Product.find({ isActive: true }).lean(),
    ]);

    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) =>
      ['Placed', 'Confirmed', 'Packed', 'Shipped'].includes(o.orderStatus)
    ).length;
    const deliveredOrders = orders.filter((o) => o.orderStatus === 'Delivered').length;
    const totalRevenue = orders
      .filter((o) => o.orderStatus !== 'Cancelled')
      .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

    const lowStockAlerts = [];
    for (const product of products) {
      for (const variant of product.variants || []) {
        if (variant.stock <= 2) {
          lowStockAlerts.push({
            productId: product._id,
            productName: product.name,
            category: product.category,
            image: product.images?.[0]?.url || '',
            ageGroup: variant.ageGroup,
            stock: variant.stock,
            price: variant.price,
          });
        }
      }
    }

    lowStockAlerts.sort((a, b) => a.stock - b.stock);

    res.json({
      totalOrders,
      pendingOrders,
      deliveredOrders,
      totalRevenue,
      totalProducts: products.length,
      lowStockAlerts,
      recentOrders: orders.slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
};

const createManualOrderAdmin = async (req, res, next) => {
  try {
    const {
      fullName,
      phone,
      email,
      street,
      city,
      state,
      pincode,
      productName,
      ageGroup,
      quantity,
      totalAmount,
      paymentStatus,
      orderStatus,
    } = req.body;

    if (!fullName?.trim() || !phone?.trim() || !productName?.trim()) {
      res.status(400);
      return next(new Error('Customer name, phone, and product name are required'));
    }

    if (!/^\d{10}$/.test(String(phone || '').trim())) {
      res.status(400);
      return next(new Error('Please enter a valid 10-digit mobile number'));
    }

    const numericAmount = Number(totalAmount);
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      res.status(400);
      return next(new Error('Valid total amount is required'));
    }

    const qty = Math.max(1, Number(quantity) || 1);
    const orderId = `ORD-WA-${Date.now().toString().slice(-6)}`;
    const customerEmail = String(email || '').trim();

    const order = await Order.create({
      orderId,
      orderSource: 'WhatsApp',
      shippingAddress: {
        fullName: fullName.trim(),
        phone: phone.trim(),
        street: street?.trim() || 'WhatsApp Order',
        city: city?.trim() || 'Gujarat',
        state: state?.trim() || 'Gujarat',
        pincode: pincode?.trim() || '380009',
      },
      billingAddress: customerEmail
        ? {
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: customerEmail,
          }
        : null,
      items: [
        {
          product: null,
          name: productName.trim(),
          ageGroup: ageGroup?.trim() || 'Standard',
          price: Math.round(numericAmount / qty),
          quantity: qty,
        },
      ],
      totalAmount: numericAmount,
      paymentMethod: 'WhatsApp',
      paymentStatus: paymentStatus || 'Pending',
      orderStatus: orderStatus || 'Confirmed',
    });

    if (customerEmail) {
      dispatchOrderEmail({
        event: 'manual_order_placed',
        recipientType: 'customer',
        recipientDomain: extractRecipientDomain(customerEmail),
        order,
        eventKey: 'order_confirmation',
        sendFn: () =>
          sendOrderConfirmationEmail({
            to: customerEmail,
            customerName: fullName.trim(),
            order,
          }),
      });
    } else {
      logOrderEmailSkipped({
        event: 'manual_order_placed',
        order,
        reason: 'missing_customer_email',
      });
    }

    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
};

const updateOrderStatusAdmin = async (req, res, next) => {
  try {
    const { orderStatus, paymentStatus, courierName, trackingId, trackingUrl } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    const previousStatus = order.orderStatus;
    const previousPaymentStatus = order.paymentStatus;

    if (orderStatus) {
      if (
        ['Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'].includes(
          orderStatus
        ) &&
        order.paymentStatus !== 'Paid'
      ) {
        res.status(400);
        return next(
          new Error('Order cannot be confirmed or shipped before payment is verified as Paid')
        );
      }
      order.orderStatus = orderStatus;
      if (orderStatus === 'Shipped' && !order.shippedAt) {
        order.shippedAt = new Date();
      }
    }
    if (paymentStatus) {
      if (
        paymentStatus === 'Paid' &&
        order.paymentMethod === 'Razorpay' &&
        !order.razorpayPaymentId
      ) {
        res.status(400);
        return next(
          new Error('Cannot manually mark an unverified Razorpay payment as Paid')
        );
      }
      order.paymentStatus = paymentStatus;
    }
    if (courierName !== undefined) {
      order.courierName = String(courierName).trim();
    }
    if (trackingId !== undefined) {
      order.trackingId = String(trackingId).trim();
    }
    if (trackingUrl !== undefined) {
      order.trackingUrl = String(trackingUrl).trim();
    }

    if (
      ['Cancelled', 'Returned'].includes(orderStatus) &&
      !order.stockReleased &&
      !['Cancelled', 'Returned'].includes(previousStatus)
    ) {
      order.stockReleased = true;
      await rollbackStock(
        order.items
          .filter((item) => item.product)
          .map((item) => ({
            productId: item.product,
            ageGroup: item.ageGroup,
            quantity: item.quantity,
          }))
      );
      for (const item of order.items) {
        if (!item.product) continue;
        await InventoryLog.create({
          productId: item.product,
          productName: item.name,
          ageGroup: item.ageGroup,
          change: item.quantity,
          previousStock: 0,
          newStock: item.quantity,
          reason: `Order ${order.orderId} ${orderStatus}`,
          updatedBy: req.user?._id || null,
        }).catch(() => {});
      }
    }

    const updated = await order.save();

    if (updated.user) {
      emitToUser(updated.user, 'order:statusUpdated', {
        order: updated,
        previousStatus,
      });
      if (orderStatus && orderStatus !== previousStatus) {
        const isShipping = ['Shipped', 'Out for Delivery', 'Delivered'].includes(orderStatus);
        createCustomerNotification({
          customerId: updated.user,
          title: `Order ${orderStatus} (${updated.orderId})`,
          message: `Your order ${updated.orderId} status is now "${orderStatus}".`,
          category: isShipping ? 'Shipping' : 'Orders',
          relatedOrderId: updated._id,
          actionUrl: `/orders?orderId=${updated.orderId}`,
          actionLabel: 'Track Order',
          eventKey: `cust:order:${updated._id}:status:${orderStatus}`,
        });
      }
    }

    if (orderStatus && orderStatus !== previousStatus) {
      const emailableStatuses = new Set([
        'Confirmed',
        'Processing',
        'Packed',
        'Shipped',
        'Out for Delivery',
        'Delivered',
        'Cancelled',
        'Return Requested',
        'Returned',
        'Refunded',
      ]);
      if (emailableStatuses.has(orderStatus)) {
        const contact = await resolveOrderCustomerContact(updated);
        if (contact.email) {
          dispatchOrderEmail({
            event: `order_status_${orderStatus}`,
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order: updated,
            eventKey: `status:${orderStatus}`,
            sendFn: () =>
              orderStatus === 'Cancelled'
                ? sendOrderCancelledEmail({
                    to: contact.email,
                    customerName: contact.name,
                    order: updated,
                  })
                : sendOrderStatusUpdateEmail({
                    to: contact.email,
                    customerName: contact.name,
                    order: updated,
                  }),
          });
        } else {
          logOrderEmailSkipped({
            event: `order_status_${orderStatus}`,
            order: updated,
            reason: 'missing_customer_email',
          });
        }
        if (orderStatus === 'Cancelled') {
          resolveAdminNotificationEmails()
            .then((adminEmails) => {
              if (adminEmails.length > 0) {
                dispatchOrderEmail({
                  event: 'admin_order_cancelled',
                  recipientType: 'admin',
                  recipientDomain: extractRecipientDomain(adminEmails[0]),
                  order: updated,
                  eventKey: 'admin:status:Cancelled',
                  sendFn: async () => {
                    const results = await Promise.all(
                      adminEmails.map((adminEmail) =>
                        sendAdminOrderCancelledEmail({
                          to: adminEmail,
                          order: updated,
                          customerName: contact.name,
                          customerEmail: contact.email,
                        })
                      )
                    );
                    return results[0] || { delivered: false };
                  },
                });
              }
            })
            .catch(() => {});
        }
      }
    }

    if (paymentStatus && paymentStatus !== previousPaymentStatus) {
      const contact = await resolveOrderCustomerContact(updated);
      if (contact.email) {
        if (paymentStatus === 'Paid') {
          dispatchOrderEmail({
            event: 'payment_success',
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order: updated,
            eventKey: 'payment:Paid',
            sendFn: () =>
              sendPaymentSuccessEmail({
                to: contact.email,
                customerName: contact.name,
                order: updated,
              }),
          });
        } else if (['Failed', 'Rejected'].includes(paymentStatus)) {
          dispatchOrderEmail({
            event: `payment_${paymentStatus.toLowerCase()}`,
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order: updated,
            eventKey: `payment:${paymentStatus}`,
            sendFn: () =>
              sendPaymentFailureEmail({
                to: contact.email,
                customerName: contact.name,
                order: updated,
                reason: updated.paymentRejectionReason || '',
              }),
          });
        } else if (paymentStatus === 'Refunded') {
          dispatchOrderEmail({
            event: 'payment_refunded',
            recipientType: 'customer',
            recipientDomain: extractRecipientDomain(contact.email),
            order: updated,
            eventKey: 'payment:Refunded',
            sendFn: () =>
              sendOrderStatusUpdateEmail({
                to: contact.email,
                customerName: contact.name,
                order: { ...updated.toObject?.() || updated, orderStatus: 'Refunded' },
              }),
          });
        }
      } else {
        logOrderEmailSkipped({
          event: `payment_${paymentStatus.toLowerCase()}`,
          order: updated,
          reason: 'missing_customer_email',
        });
      }
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
};

const submitOrderPayment = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    if (!order.user || String(order.user) !== String(req.user._id)) {
      res.status(403);
      return next(new Error('You are not authorized to submit payment for this order'));
    }

    if (order.paymentStatus === 'Paid') {
      res.status(400);
      return next(new Error('Payment for this order is already verified and Paid'));
    }

    if (order.orderStatus === 'Cancelled') {
      res.status(400);
      return next(new Error('Cannot submit payment for a cancelled order'));
    }

    const transactionId = String(req.body.transactionId || '').trim();
    const paymentReference = String(req.body.paymentReference || '').trim();

    if (!transactionId && !paymentReference && !req.file) {
      res.status(400);
      return next(
        new Error('Please enter a UPI Transaction ID / UTR, reference number, or upload a screenshot')
      );
    }

    if (req.file) {
      const [uploaded] = await uploadProductImages([req.file], req);
      if (uploaded) {
        order.paymentScreenshot = uploaded.url;
        order.paymentScreenshotPublicId = uploaded.public_id || '';
      }
    }

    order.transactionId = transactionId || order.transactionId;
    order.paymentReference = paymentReference || order.paymentReference;
    order.paymentStatus = 'Under Review';
    order.orderStatus = 'Pending';
    order.paymentSubmittedAt = new Date();
    order.paymentRejectionReason = '';

    const updated = await order.save();

    try {
      const notif = await Notification.create({
        recipientRole: 'admin',
        type: 'order',
        title: `Payment Proof Submitted: ${order.orderId}`,
        description: `UTR/Ref: ${transactionId || paymentReference || 'Screenshot'} • ₹${order.totalAmount}`,
        link: '/admin/orders',
        orderId: order._id,
        eventKey: `order:${order._id}:payment:${Date.now()}`,
      });
      emitToAdmins('admin:notification', { notification: notif });
    } catch {
      // ignore non-blocking notification failure
    }

    const contact = await resolveOrderCustomerContact(updated, req.user);
    if (contact.email) {
      dispatchOrderEmail({
        event: 'payment_under_review',
        recipientType: 'customer',
        recipientDomain: extractRecipientDomain(contact.email),
        order: updated,
        sendFn: () =>
          sendPaymentUnderReviewEmail({
            to: contact.email,
            customerName: contact.name,
            order: updated,
          }),
      });
    } else {
      logOrderEmailSkipped({
        event: 'payment_under_review',
        order: updated,
        reason: 'missing_customer_email',
      });
    }

    res.json({
      order: updated,
      message: 'Payment details submitted! Waiting for Admin Confirmation.',
    });
  } catch (err) {
    next(err);
  }
};

const getOrderPaymentStatus = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).lean();
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    const isOwner = order.user && String(order.user) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      res.status(403);
      return next(new Error('Not authorized to view this payment status'));
    }

    res.json({
      orderId: order.orderId,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      transactionId: order.transactionId || '',
      paymentReference: order.paymentReference || '',
      paymentScreenshot: order.paymentScreenshot || '',
      paymentSubmittedAt: order.paymentSubmittedAt,
      paymentVerifiedAt: order.paymentVerifiedAt,
      paymentRejectionReason: order.paymentRejectionReason || '',
    });
  } catch (err) {
    next(err);
  }
};

const approveOrderPaymentAdmin = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    if (order.paymentStatus === 'Paid') {
      res.status(400);
      return next(new Error('Order payment has already been verified as Paid'));
    }

    if (order.orderStatus === 'Cancelled') {
      res.status(400);
      return next(new Error('Cannot approve payment for a cancelled order'));
    }

    const previousStatus = order.orderStatus;
    const previousPaymentStatus = order.paymentStatus;
    order.paymentStatus = 'Paid';
    order.orderStatus = 'Confirmed';
    order.paymentVerifiedAt = new Date();
    order.paymentVerifiedBy = req.user._id;
    order.paymentRejectionReason = '';
    if (!order.invoiceNumber) {
      order.invoiceNumber = await generateUniqueInvoiceNumber();
      order.invoiceGeneratedAt = new Date();
    }

    const updated = await order.save();

    if (updated.user) {
      emitToUser(updated.user, 'order:statusUpdated', {
        order: updated,
        previousStatus,
      });
      createCustomerNotification({
        customerId: updated.user,
        title: `Payment Verified (${updated.orderId})`,
        message: `Your payment for order ${updated.orderId} is verified and your order is confirmed!`,
        category: 'Payments',
        relatedOrderId: updated._id,
        actionUrl: `/orders?orderId=${updated.orderId}`,
        actionLabel: 'View Invoice',
        eventKey: `cust:order:${updated._id}:payment-verified`,
      });
    }

    const contact = await resolveOrderCustomerContact(updated);
    if (contact.email) {
      dispatchOrderEmail({
        event: 'payment_success',
        recipientType: 'customer',
        recipientDomain: extractRecipientDomain(contact.email),
        order: updated,
        eventKey: 'payment:Paid',
        sendFn: () =>
          sendPaymentSuccessEmail({
            to: contact.email,
            customerName: contact.name,
            order: updated,
          }),
      });
      if (previousStatus !== 'Confirmed') {
        dispatchOrderEmail({
          event: 'order_confirmed',
          recipientType: 'customer',
          recipientDomain: extractRecipientDomain(contact.email),
          order: updated,
          eventKey: 'status:Confirmed',
          sendFn: () =>
            sendOrderStatusUpdateEmail({
              to: contact.email,
              customerName: contact.name,
              order: updated,
            }),
        });
      }
    } else {
      logOrderEmailSkipped({
        event: 'payment_success',
        order: updated,
        reason: 'missing_customer_email',
      });
    }

    res.json({ order: updated, message: 'Payment approved and order confirmed' });
  } catch (err) {
    next(err);
  }
};

const rejectOrderPaymentAdmin = async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (!reason) {
      res.status(400);
      return next(new Error('Please provide a reason for rejecting the payment'));
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      res.status(404);
      return next(new Error('Order not found'));
    }

    if (order.paymentStatus === 'Paid') {
      res.status(400);
      return next(new Error('Cannot reject an already verified Paid order'));
    }

    const previousStatus = order.orderStatus;
    const previousPaymentStatus = order.paymentStatus;
    order.paymentStatus = 'Rejected';
    order.orderStatus = 'Payment Failed';
    order.paymentRejectionReason = reason;
    order.paymentVerifiedAt = new Date();
    order.paymentVerifiedBy = req.user._id;

    const updated = await order.save();

    if (updated.user) {
      emitToUser(updated.user, 'order:statusUpdated', {
        order: updated,
        previousStatus,
      });
      createCustomerNotification({
        customerId: updated.user,
        title: `Payment Rejected (${updated.orderId})`,
        message: `Payment verification failed for ${updated.orderId}: ${reason}`,
        category: 'Payments',
        relatedOrderId: updated._id,
        actionUrl: `/orders?orderId=${updated.orderId}`,
        actionLabel: 'Resubmit Payment',
        eventKey: `cust:order:${updated._id}:payment-rejected:${Date.now()}`,
      });
    }

    const contact = await resolveOrderCustomerContact(updated);
    if (contact.email) {
      dispatchOrderEmail({
        event: 'payment_rejected',
        recipientType: 'customer',
        recipientDomain: extractRecipientDomain(contact.email),
        order: updated,
        sendFn: () =>
          sendPaymentFailureEmail({
            to: contact.email,
            customerName: contact.name,
            order: updated,
            reason,
          }),
      });
    } else {
      logOrderEmailSkipped({
        event: 'payment_rejected',
        order: updated,
        reason: 'missing_customer_email',
      });
    }

    res.json({ order: updated, message: 'Payment rejected and customer notified' });
  } catch (err) {
    next(err);
  }
};

const getEmailDiagnosticsAdmin = async (req, res) => {
  const smtp = validateSmtpConfig();
  const gmail = getGmailApiConfig();
  const resendFrom =
    (process.env.RESEND_FROM || '').trim() ||
    (process.env.EMAIL_FROM || '').trim() ||
    'onboarding@resend.dev';
  const adminEmails = await resolveAdminNotificationEmails();
  res.json({
    gmailApi: {
      configured: gmail.configured,
      hasClientId: Boolean(gmail.clientId),
      hasClientSecret: Boolean(gmail.clientSecret),
      hasRefreshToken: Boolean(gmail.refreshToken),
      hasUser: Boolean(gmail.user),
      userDomain: gmail.user.includes('@') ? gmail.user.split('@')[1] : 'unset',
    },
    smtp,
    resend: {
      configured: Boolean((process.env.RESEND_API_KEY || '').trim()),
      fromDomain: resendFrom.includes('@') ? resendFrom.split('@')[1].replace('>', '').trim() : 'unknown',
      usesSandboxSender: resendFrom.includes('onboarding@resend.dev'),
    },
    adminNotificationConfigured: Boolean((process.env.ADMIN_NOTIFICATION_EMAIL || '').trim()),
    adminRecipientCount: adminEmails.length,
  });
};

module.exports = {
  getStoreConfig,
  getActiveCouponsPublic,
  validateCouponPublic,
  createOrder,
  verifyRazorpayPayment,
  getMyOrders,
  getOrderInvoice,
  submitOrderPayment,
  getOrderPaymentStatus,
  getAllOrdersAdmin,
  getAdminDashboardStats,
  createManualOrderAdmin,
  updateOrderStatusAdmin,
  approveOrderPaymentAdmin,
  rejectOrderPaymentAdmin,
  getEmailDiagnosticsAdmin,
};
