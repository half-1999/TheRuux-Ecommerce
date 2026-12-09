import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    body: { type: String, maxlength: 5000 },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const contactMessageSchema = new mongoose.Schema(
  {
    reference: { type: String, unique: true, sparse: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, maxlength: 32, default: '' },
    category: {
      type: String,
      enum: [
        'order',
        'product',
        'size',
        'shipping',
        'returns',
        'payment',
        'general',
        'other',
      ],
      default: 'general',
    },
    orderNumber: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, maxlength: 160, default: '' },
    message: { type: String, required: true, maxlength: 5000 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: {
      type: String,
      enum: ['new', 'in_progress', 'waiting', 'resolved', 'closed', 'read', 'archived'],
      default: 'new',
      index: true,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedName: { type: String, default: '' },
    notes: [noteSchema],
    replies: [noteSchema],
    history: [
      {
        status: String,
        note: String,
        at: { type: Date, default: Date.now },
        byName: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true },
);

export const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);
