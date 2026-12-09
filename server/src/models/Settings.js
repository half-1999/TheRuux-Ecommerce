import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'store' },
    lowStockThreshold: { type: Number, default: 5 },
    shippingStandardInr: { type: Number, default: 0 },
    taxMode: { type: String, enum: ['inclusive', 'exclusive', 'none'], default: 'inclusive' },
    storePhone: { type: String, default: '' },
    supportEmail: { type: String, default: '' },
    storeAddress: { type: String, default: '' },
    storeHours: { type: String, default: '' },
    responseTime: { type: String, default: '' },
    instagramUrl: { type: String, default: 'https://instagram.com/theruux' },
    birthdayEmails: { type: Boolean, default: false },
    anniversaryEmails: { type: Boolean, default: false },
    currency: { type: String, default: 'INR' },
    paymentMethods: [
      {
        id: String,
        label: String,
        detail: String,
        enabled: { type: Boolean, default: true },
      },
    ],
    shippingMethods: [
      {
        id: String,
        name: String,
        priceInr: { type: Number, default: 0 },
        estimate: String,
        enabled: { type: Boolean, default: true },
      },
    ],
    adminNav: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', settingsSchema);
