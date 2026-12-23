const mongoose = require('mongoose');

const termsAcceptanceSchema = new mongoose.Schema(
  {
    actorType: {
      type: String,
      enum: ['customer', 'guest'],
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    guestId: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    policyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TermsPolicy',
      required: true,
    },
    version: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: Date.now,
    },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true }
);

termsAcceptanceSchema.index({ guestId: 1, version: 1 });
termsAcceptanceSchema.index({ userId: 1, version: 1 });

module.exports = mongoose.model('TermsAcceptance', termsAcceptanceSchema);
