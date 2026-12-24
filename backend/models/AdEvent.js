const mongoose = require('mongoose');

const adEventSchema = new mongoose.Schema(
  {
    adId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Advertisement',
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: ['impression', 'click'],
      required: true,
      index: true,
    },
    visitorId: { type: String, required: true, trim: true, index: true },
    sessionId: { type: String, required: true, trim: true },
    dedupeKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

adEventSchema.index({ adId: 1, eventType: 1, createdAt: -1 });

module.exports = mongoose.model('AdEvent', adEventSchema);
