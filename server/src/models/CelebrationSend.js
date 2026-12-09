import mongoose from 'mongoose';

const celebrationSendSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['birthday', 'anniversary'], required: true },
    year: { type: Number, required: true },
    offerCode: { type: String, default: '' },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

celebrationSendSchema.index({ userId: 1, kind: 1, year: 1 }, { unique: true });

export const CelebrationSend = mongoose.model('CelebrationSend', celebrationSendSchema);
