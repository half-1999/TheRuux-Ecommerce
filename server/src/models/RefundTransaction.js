import mongoose from 'mongoose';

const refundSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'AftercareRequest', required: true, unique: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    method: { type: String, enum: ['bank'], default: 'bank' },
    status: { type: String, enum: ['processing', 'completed'], default: 'processing' },
    reference: { type: String, default: '' },
    accountLast4: { type: String, default: '' },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const RefundTransaction = mongoose.model('RefundTransaction', refundSchema);
