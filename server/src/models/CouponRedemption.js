import mongoose from 'mongoose';

const couponRedemptionSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    orderNumber: { type: String, required: true, unique: true },
    orderAmount: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    status: { type: String, enum: ['reserved', 'redeemed', 'void'], default: 'reserved', index: true },
    redeemedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const CouponRedemption = mongoose.model('CouponRedemption', couponRedemptionSchema);
