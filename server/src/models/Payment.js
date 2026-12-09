import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    provider: { type: String, default: 'cashfree' },
    cashfreeOrderId: { type: String, index: true, unique: true, sparse: true },
    cashfreePaymentId: { type: String, default: null },
    paymentSessionId: { type: String, default: null },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: { type: String, default: null },
    razorpaySignature: { type: String, default: null },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed', 'refunded'],
      default: 'created',
    },
    rawWebhook: { type: mongoose.Schema.Types.Mixed, default: null },
    idempotencyKey: { type: String, default: null, index: true },
    kind: { type: String, enum: ['order', 'exchange'], default: 'order' },
  },
  { timestamps: true },
);

export const Payment = mongoose.model('Payment', paymentSchema);
