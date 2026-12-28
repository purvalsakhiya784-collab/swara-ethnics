const mongoose = require('mongoose');

const emailVerificationChallengeSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    otpHash: { type: String, default: '' },
    otpExpiresAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastSentAt: { type: Date, default: null },
    verifiedTokenHash: { type: String, default: '' },
    verifiedTokenExpiresAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  'EmailVerificationChallenge',
  emailVerificationChallengeSchema
);
