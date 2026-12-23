const mongoose = require('mongoose');

const termsSectionSchema = new mongoose.Schema(
  {
    sectionNumber: { type: Number, required: true },
    slug: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const termsPolicySchema = new mongoose.Schema(
  {
    version: { type: String, required: true, trim: true },
    versionNumber: { type: Number, required: true, min: 1 },
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'Swara Ethnics – Terms & Conditions',
    },
    effectiveDate: { type: Date, default: Date.now },
    lastUpdated: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      index: true,
    },
    isPublished: { type: Boolean, default: false, index: true },
    sections: {
      type: [termsSectionSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'Policy must contain at least one section',
      },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

termsPolicySchema.index({ isPublished: 1, versionNumber: -1 });

module.exports = mongoose.model('TermsPolicy', termsPolicySchema);
