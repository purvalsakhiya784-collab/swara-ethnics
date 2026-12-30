const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const addressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    slug: { type: String, default: '' },
    image: { type: String, default: '' },
    category: { type: String, default: '' },
    color: { type: String, default: '' },
    ageGroup: { type: String, required: true },
    lengthInches: { type: Number, default: 0 },
    price: { type: Number, required: true },
    mrp: { type: Number, default: 0 },
    maxStock: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    firstName: { type: String, trim: true, default: '' },
    lastName: { type: String, trim: true, default: '' },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    password: {
      type: String,
      minlength: 6,
      select: false,
      required: function () {
        return !this.googleId;
      },
    },
    googleId: { type: String, trim: true, default: '' },
    avatar: { type: String, trim: true, default: '' },
    avatarPublicId: { type: String, trim: true, default: '' },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    authProviders: {
      type: [String],
      enum: ['email', 'google'],
      default: [],
    },
    isEmailVerified: { type: Boolean, default: true },
    emailVerifiedAt: { type: Date, default: null },
    emailOtpHash: { type: String, default: '', select: false },
    emailOtpExpiresAt: { type: Date, default: null },
    emailOtpAttempts: { type: Number, default: 0 },
    emailOtpLockedUntil: { type: Date, default: null },
    emailOtpLastSentAt: { type: Date, default: null },
    adminResetOtpHash: { type: String, default: '', select: false },
    adminResetOtpExpiresAt: { type: Date, default: null },
    adminResetOtpAttempts: { type: Number, default: 0 },
    adminResetOtpLockedUntil: { type: Date, default: null },
    adminResetOtpLastSentAt: { type: Date, default: null },
    adminResetTokenHash: { type: String, default: '', select: false },
    adminResetTokenExpiresAt: { type: Date, default: null },
    customerResetOtpHash: { type: String, default: '', select: false },
    customerResetOtpExpiresAt: { type: Date, default: null },
    customerResetOtpAttempts: { type: Number, default: 0 },
    customerResetOtpLockedUntil: { type: Date, default: null },
    customerResetOtpLastSentAt: { type: Date, default: null },
    customerResetTokenHash: { type: String, default: '', select: false },
    customerResetTokenExpiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    deactivatedAt: { type: Date, default: null },
    deactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reactivatedAt: { type: Date, default: null },
    reactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    loginHistory: [
      {
        timestamp: { type: Date, default: Date.now },
        userAgent: { type: String, default: '' },
        ip: { type: String, default: '' },
        method: { type: String, default: 'Password' },
      },
    ],
    notificationPreferences: {
      newOrders: { type: Boolean, default: true },
      lowStockAlerts: { type: Boolean, default: true },
      customerReviews: { type: Boolean, default: true },
      securityAlerts: { type: Boolean, default: true },
    },
    addresses: [addressSchema],
    cart: [cartItemSchema],
    termsAccepted: { type: Boolean, default: false },
    termsAcceptedAt: { type: Date, default: null },
    termsVersion: { type: String, trim: true, default: '' },
    termsAcceptance: {
      accepted: { type: Boolean, default: false },
      version: { type: String, default: '' },
      policyId: { type: mongoose.Schema.Types.ObjectId, ref: 'TermsPolicy', default: null },
      acceptedAt: { type: Date, default: null },
    },
    termsAccessStatus: {
      type: String,
      enum: ['default', 'allowed', 'blocked'],
      default: 'default',
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
