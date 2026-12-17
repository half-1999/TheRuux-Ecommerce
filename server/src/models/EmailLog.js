import mongoose from 'mongoose';

const emailLogSchema = new mongoose.Schema(
  {
    to: { type: String, required: true, index: true },
    subject: { type: String, default: '' },
    type: { type: String, default: 'message', index: true },
    orderNumber: { type: String, default: '', index: true },
    idempotencyKey: { type: String, sparse: true, unique: true },
    status: { type: String, enum: ['sent', 'failed', 'skipped'], default: 'sent', index: true },
    provider: { type: String, default: '' },
    providerId: { type: String, default: '' },
    error: { type: String, default: '' },
    html: { type: String, default: '' },
    text: { type: String, default: '' },
  },
  { timestamps: true },
);

export const EmailLog = mongoose.model('EmailLog', emailLogSchema);
