import mongoose from 'mongoose';

const offerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    code: { type: String, required: true, uppercase: true, trim: true, unique: true, maxlength: 24 },
    discountType: { type: String, enum: ['percent', 'fixed', 'free_shipping'], required: true },
    value: { type: Number, default: 0, min: 0 },
    minOrder: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 0, min: 0 },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    usageLimit: { type: Number, default: 0, min: 0 },
    perCustomerLimit: { type: Number, default: 1, min: 0 },
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    audience: {
      type: String,
      enum: ['all', 'birthday', 'anniversary', 'first_order', 'returning'],
      default: 'all',
    },
    campaign: {
      type: String,
      enum: ['custom', 'birthday', 'anniversary', 'first_order', 'returning', 'festival', 'seasonal'],
      default: 'custom',
    },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    usageCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

export const Offer = mongoose.model('Offer', offerSchema);
