const mongoose = require('mongoose');

const ORDER_STATUSES = [
  'Pending',
  'Placed',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Payment Failed',
  'Return Requested',
  'Returned',
  'Refunded',
];

const PAYMENT_METHODS = ['COD', 'Razorpay', 'WhatsApp'];
const PAYMENT_STATUSES = [
  'Pending',
  'Under Review',
  'Paid',
  'Rejected',
  'Failed',
  'Refunded',
];

const ORDER_SOURCES = ['Website', 'WhatsApp'];

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true },
    image: { type: String, default: '' },
    ageGroup: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const billingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    street: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, unique: true, required: true },
    invoiceNumber: { type: String, unique: true, sparse: true, trim: true },
    invoiceGeneratedAt: { type: Date, default: null },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    shippingAddress: { type: shippingAddressSchema, required: true },
    billingAddress: { type: billingAddressSchema, default: null },
    billingSameAsShipping: { type: Boolean, default: true },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    subtotalAmount: { type: Number, min: 0, default: 0 },
    shippingAmount: { type: Number, min: 0, default: 0 },
    codCharges: { type: Number, min: 0, default: 0 },
    gstAmount: { type: Number, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    couponCode: { type: String, trim: true, uppercase: true, default: '' },
    discountAmount: { type: Number, min: 0, default: 0 },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'WhatsApp' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'Pending' },
    razorpayOrderId: { type: String, default: '' },
    razorpayPaymentId: { type: String, default: '' },
    transactionId: { type: String, trim: true, default: '' },
    paymentReference: { type: String, trim: true, default: '' },
    paymentScreenshot: { type: String, trim: true, default: '' },
    paymentScreenshotPublicId: { type: String, trim: true, default: '' },
    paymentSubmittedAt: { type: Date, default: null },
    paymentVerifiedAt: { type: Date, default: null },
    paymentVerifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paymentRejectionReason: { type: String, trim: true, default: '' },
    orderStatus: { type: String, enum: ORDER_STATUSES, default: 'Pending' },
    stockReleased: { type: Boolean, default: false },
    orderSource: { type: String, enum: ORDER_SOURCES, default: 'Website' },
    courierName: { type: String, trim: true, default: '' },
    trackingId: { type: String, trim: true, default: '' },
    trackingUrl: { type: String, trim: true, default: '' },
    shippedAt: { type: Date, default: null },
    emailNotificationsSent: { type: [String], default: [] },
    termsAcceptance: {
      accepted: { type: Boolean, default: false },
      version: { type: String, default: '' },
      policyId: { type: mongoose.Schema.Types.ObjectId, ref: 'TermsPolicy', default: null },
      acceptedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
module.exports.ORDER_SOURCES = ORDER_SOURCES;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
