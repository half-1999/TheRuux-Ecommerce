import mongoose from 'mongoose';

const imageSchema = new mongoose.Schema(
  { url: String, publicId: { type: String, default: '' } },
  { _id: false },
);

const historySchema = new mongoose.Schema(
  {
    status: String,
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false },
);

const aftercareSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    orderItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['return', 'exchange'], required: true },
    status: { type: String, required: true, default: 'Requested', index: true },
    blocking: { type: Boolean, default: true },
    reasonCode: { type: String, required: true },
    reasonText: { type: String, default: '' },
    comment: { type: String, default: '' },
    images: [imageSchema],
    bank: {
      holder: { type: String, default: '' },
      accountCipher: { type: String, default: '' },
      last4: { type: String, default: '' },
      ifsc: { type: String, default: '' },
      upi: { type: String, default: '' },
    },
    quantity: { type: Number, required: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Variant' },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    listedUnitPrice: { type: Number, required: true },
    listedPrice: { type: Number, required: true },
    returnCharge: { type: Number, default: 0 },
    refundAmount: { type: Number, default: 0 },
    reviewRequired: { type: Boolean, default: false },
    refundStatus: { type: String, enum: ['none', 'processing', 'completed'], default: 'none' },
    refundReference: { type: String, default: '' },
    replacement: {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
      variantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Variant', default: null },
      productName: { type: String, default: '' },
      sku: { type: String, default: '' },
      size: { type: String, default: '' },
      colourName: { type: String, default: '' },
      imageUrl: { type: String, default: '' },
      listedUnitPrice: { type: Number, default: 0 },
      listedPrice: { type: Number, default: 0 },
    },
    difference: { type: Number, default: 0 },
    customerPays: { type: Number, default: 0 },
    bankRefund: { type: Number, default: 0 },
    exchangeCharge: { type: Number, default: 0 },
    exchangePaymentStatus: { type: String, enum: ['none', 'created', 'paid', 'failed'], default: 'none' },
    exchangeOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    exchangeOrderNumber: { type: String, default: '' },
    cashfreeOrderId: { type: String },
    paymentDueAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    stockReserved: { type: Boolean, default: false },
    stockRestocked: { type: Boolean, default: false },
    stockDispatched: { type: Boolean, default: false },
    idempotencyKey: { type: String },
    history: [historySchema],
  },
  { timestamps: true },
);

aftercareSchema.index(
  { orderItemId: 1 },
  { unique: true, partialFilterExpression: { blocking: true } },
);
aftercareSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
aftercareSchema.index({ cashfreeOrderId: 1 }, { unique: true, sparse: true });

export const AftercareRequest = mongoose.model('AftercareRequest', aftercareSchema);
