const mongoose = require('mongoose');

const storeSettingSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    storeName: { type: String, trim: true, default: 'Swara Ethnics' },
    tagline: { type: String, trim: true, default: 'Girls Kids Ethnic Wear (1–12 Years)' },
    whatsappNumber: { type: String, trim: true, default: '919925917011' },
    supportEmail: { type: String, trim: true, default: 'support@swaraethnics.in' },
    businessAddress: { type: String, trim: true, default: 'CG Road, Ahmedabad, Gujarat 380009' },
    gstin: { type: String, trim: true, default: '' },
    freeShippingThreshold: { type: Number, min: 0, default: 1499 },
    lowStockThreshold: { type: Number, min: 0, default: 2 },
    announcementBar: {
      type: String,
      trim: true,
      default: 'Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders',
    },
    announcementEnabled: { type: Boolean, default: true },
    announcementBgColor: { type: String, trim: true, default: '#8B1E3F' },
    announcementTextColor: { type: String, trim: true, default: '#FEF3C7' },
    announcementMarquee: { type: Boolean, default: false },
    codEnabled: { type: Boolean, default: true },
    heroDefaultsMigrated: { type: Boolean, default: false },
    homepageSections: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StoreSetting', storeSettingSchema);
