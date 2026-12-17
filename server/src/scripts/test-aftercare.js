import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { Order } from '../models/Order.js';
import { Variant } from '../models/Variant.js';
import { AftercareRequest } from '../models/AftercareRequest.js';
import { RefundTransaction } from '../models/RefundTransaction.js';
import { InventoryAdjustment } from '../models/InventoryAdjustment.js';
import { AuditLog } from '../models/AuditLog.js';
import { Page } from '../models/Page.js';
import { STATIC_PAGES } from '../content/store-pages.js';
import { returnQuote, exchangeQuote, eligibility, nextStatuses, allocateOrder } from '../services/aftercare-math.js';
import { transitionAftercare, quoteAftercare, createAftercareRequest, parseBank } from '../services/aftercare.service.js';
import { adjustOnce } from '../services/inventory.service.js';
import { cancelMyOrder } from '../services/me.service.js';

const assert = (cond, message) => {
  if (!cond) throw new Error(message);
};

const money = returnQuote(2000);
assert(money.refundAmount === 1850 && money.returnCharge === 150 && money.reviewRequired === false, 'a 2000 payment refunds 1850');
assert(returnQuote(1800).refundAmount === 1650, 'a discounted 1800 payment refunds 1650');
assert(returnQuote(100).refundAmount === 0 && returnQuote(100).reviewRequired === true, 'non-positive refund is reviewed');
const shares = allocateOrder({
  discount: 200,
  shipping: 100,
  tax: 0,
  items: [
    { _id: 'a', lineTotal: 1000 },
    { _id: 'b', lineTotal: 3000 },
  ],
});
assert(shares[0].discountShare === 50 && shares[1].discountShare === 150, 'discount is allocated by line');
assert(shares[0].paidForGoods === 950 && shares[1].paidForGoods === 2850, 'paid amounts use the discount share');
assert(shares[0].shippingShare + shares[1].shippingShare === 100, 'shipping shares add up');
assert(returnQuote(shares[0].paidForGoods).refundAmount === 800, 'partial refund uses the paid share once');
const upiOnly = parseBank({ upi: 'aman@oksbi' });
assert(upiOnly.upi === 'aman@oksbi' && upiOnly.accountNumber === '', 'a UPI ID is enough');
const bankOnly = parseBank({
  accountHolder: 'Aman Sharma',
  accountNumber: '123456789012',
  confirmAccountNumber: '123456789012',
  ifsc: 'hdfc0001234',
});
assert(bankOnly.ifsc === 'HDFC0001234' && bankOnly.upi === '', 'a bank account is enough');
let rejected = false;
try { parseBank({ upi: 'nope' }); } catch (err) { rejected = err.message === 'Enter a valid UPI ID'; }
assert(rejected, 'a bad UPI ID is refused');

const higher = exchangeQuote(2000, 2500);
assert(higher.customerPays === 500 && higher.bankRefund === 0 && higher.exchangeCharge === 0, 'higher exchange');
const lower = exchangeQuote(2000, 1700);
assert(lower.bankRefund === 300 && lower.customerPays === 0 && lower.exchangeCharge === 0, 'lower exchange');
const equal = exchangeQuote(2000, 2000);
assert(equal.difference === 0 && equal.customerPays === 0 && equal.bankRefund === 0, 'equal exchange');
assert(exchangeQuote(2000, 2500).customerPays === 500, 'discounted purchase still uses listed prices');

assert(eligibility({ status: 'PENDING_PAYMENT', placedAt: new Date(), items: [] }, []).canCancel === true, 'pending can cancel');
assert(eligibility({ status: 'PAID', placedAt: new Date(), items: [] }, []).canCancel === true, 'paid can cancel');
assert(eligibility({ status: 'PROCESSING', placedAt: new Date(), items: [] }, []).canCancel === false, 'processing cannot cancel');
assert(eligibility({ status: 'PAID', placedAt: new Date(Date.now() - 25 * 60 * 60 * 1000), items: [] }, []).canCancel === false, 'cancel closes after 24 hours');

const itemId = new mongoose.Types.ObjectId();
const fresh = { status: 'DELIVERED', deliveredAt: new Date(), items: [{ _id: itemId }] };
assert(eligibility(fresh, []).canReturn && eligibility(fresh, []).canExchange, 'windows open after delivery');
assert(eligibility(fresh, []).returnUntil && eligibility(fresh, []).exchangeUntil, 'deadlines are calculated');
const day4 = { ...fresh, deliveredAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) };
assert(eligibility(day4, []).canReturn === false && eligibility(day4, []).canExchange === true, 'day 4');
const day8 = { ...fresh, deliveredAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) };
assert(eligibility(day8, []).canExchange === false, 'day 8');
assert(eligibility(fresh, [{ orderItemId: itemId, status: 'Requested' }]).forItem(itemId).canReturn === false, 'open request blocks');
assert(eligibility(fresh, [{ orderItemId: itemId, status: 'Rejected' }]).forItem(itemId).canReturn === true, 'rejected request does not block');

assert(nextStatuses({ status: 'Requested', type: 'return' }).includes('Under Review'), 'review');
assert(nextStatuses({ status: 'Quality Check Passed', type: 'return', reviewRequired: false }).join() === 'Refund Processing', 'return payout');
assert(nextStatuses({ status: 'Quality Check Passed', type: 'exchange', difference: 500 }).includes('Exchange Payment Pending'), 'pay difference');
assert(nextStatuses({ status: 'Quality Check Passed', type: 'exchange', difference: -300 }).includes('Refund Processing'), 'refund difference');
assert(nextStatuses({ status: 'Quality Check Passed', type: 'exchange', difference: 0 }).includes('Exchange Processing'), 'equal move');
assert(nextStatuses({ status: 'Exchange Payment Pending', exchangePaymentStatus: 'paid' }).includes('Exchange Shipped') === false, 'paid exchange is not shipped by the admin shortcut');
console.log('aftercare math ok');

await connectDb();
await AftercareRequest.syncIndexes();
await InventoryAdjustment.syncIndexes();

for (const slug of ['returns-exchanges', 'privacy', 'terms', 'faqs']) {
  const page = STATIC_PAGES[slug];
  await Page.updateOne({ slug }, { $set: { body: page.body, title: page.title } });
}

const userId = new mongoose.Types.ObjectId();
const adminId = new mongoose.Types.ObjectId();
const variants = await Variant.find({ isActive: true, stockQty: { $gte: 2 } }).limit(2);
assert(variants.length >= 1, 'need a variant with stock to test inventory');
const primary = variants[0];
const secondary = variants[1] || variants[0];
const stockBefore = new Map(variants.map((variant) => [String(variant._id), variant.stockQty]));
const orderIds = [];

const makeOrder = async (status, extra = {}) => {
  const order = await Order.create({
    orderNumber: `TRTEST${new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase()}`,
    userId,
    email: 'aftercare-check@invalid',
    status,
    paymentStatus: status === 'PAID' ? 'PAID' : 'PENDING',
    items: [
      {
        variantId: primary._id,
        productId: primary.productId,
        productName: 'Test piece',
        size: primary.size,
        colourName: primary.colourName,
        unitPrice: 2000,
        quantity: 1,
        lineTotal: 2000,
      },
    ],
    subtotal: 2000,
    grandTotal: 1800,
    discount: 200,
    couponCode: 'HIDDEN',
    shippingAddress: { fullName: 'Test', line1: '1 Road', city: 'Mumbai', state: 'MH', postalCode: '400001', country: 'IN' },
    deliveredAt: status === 'DELIVERED' ? new Date() : null,
    ...extra,
  });
  orderIds.push(order._id);
  return order;
};

try {
  const quoteOrder = await makeOrder('DELIVERED');
  const quoted = await quoteAftercare(userId, quoteOrder.orderNumber, quoteOrder.items[0]._id, {
    type: 'return',
    listedPrice: 1,
    paid: 1800,
  });
  assert(quoted.paidAmount === '1800.00', `quote ignored the amount paid: ${quoted.paidAmount}`);
  assert(quoted.originalListed === '2000.00', `quote used a client price: ${quoted.originalListed}`);
  assert(quoted.returnCharge === '150.00' && quoted.refundAmount === '1650.00', 'quote refund');
  let refused = false;
  try {
    await createAftercareRequest(userId, quoteOrder.orderNumber, quoteOrder.items[0]._id, {
      type: 'return',
      reasonCode: 'size_fit',
    }, [], '');
  } catch (err) {
    refused = err.code === 'VALIDATION_ERROR';
  }
  assert(refused, 'return without bank details and photos is refused');

  const pending = await makeOrder('PENDING_PAYMENT');
  const cancelled = await cancelMyOrder(userId, pending.orderNumber);
  assert(cancelled.status === 'CANCELLED', 'cancel before processing');
  assert(cancelled.summary?.couponCode === 'HIDDEN', 'the order summary keeps the coupon');
  assert(cancelled.summary?.grandTotal === '1800.00', 'the total stays the amount paid');
  assert(cancelled.items[0].paidForGoods === '1800.00' && cancelled.items[0].estimatedRefund === '1650.00', 'the piece refund uses the discounted amount');
  const sum = Number(cancelled.summary.subtotal) - Number(cancelled.summary.discount) + Number(cancelled.summary.shipping) + Number(cancelled.summary.tax);
  assert(sum === Number(cancelled.summary.grandTotal), 'the price rows add up to the total');
  let duplicate = false;
  try {
    await cancelMyOrder(userId, pending.orderNumber);
  } catch (err) {
    duplicate = err.statusCode === 409;
  }
  assert(duplicate, 'duplicate cancel is refused');
  const processing = await makeOrder('PROCESSING');
  let blocked = false;
  try {
    await cancelMyOrder(userId, processing.orderNumber);
  } catch (err) {
    blocked = err.statusCode === 400;
  }
  assert(blocked, 'cancel after processing is refused');

  const returned = await makeOrder('DELIVERED');
  const request = await AftercareRequest.create({
    orderId: returned._id,
    orderNumber: returned.orderNumber,
    orderItemId: returned.items[0]._id,
    userId,
    type: 'return',
    status: 'Quality Check',
    reasonCode: 'defective',
    quantity: 1,
    variantId: primary._id,
    productId: primary.productId,
    listedUnitPrice: 2000,
    listedPrice: 2000,
    returnCharge: 150,
    refundAmount: 1850,
    bankRefund: 1850,
    history: [{ status: 'Quality Check', note: 'Inspect', at: new Date() }],
  });
  let dup = false;
  try {
    await AftercareRequest.create({
      orderId: returned._id,
      orderNumber: returned.orderNumber,
      orderItemId: returned.items[0]._id,
      userId,
      type: 'return',
      status: 'Requested',
      reasonCode: 'quality',
      quantity: 1,
      variantId: primary._id,
      productId: primary.productId,
      listedUnitPrice: 2000,
      listedPrice: 2000,
    });
  } catch (err) {
    dup = err.code === 11000;
  }
  assert(dup, 'a second open request on the same piece is refused');

  await transitionAftercare(returned._id, request._id, adminId, { toStatus: 'Quality Check Passed' });
  const restocked = await Variant.findById(primary._id);
  assert(restocked.stockQty === stockBefore.get(String(primary._id)) + 1, 'inspection pass restocks once');
  const again = await adjustOnce({
    variantId: primary._id,
    delta: 1,
    reason: 'return_restock',
    orderId: returned._id,
    requestId: request._id,
    adminId,
  });
  const still = await Variant.findById(primary._id);
  assert(again.applied === false && still.stockQty === restocked.stockQty, 'restock does not apply twice');

  await transitionAftercare(returned._id, request._id, adminId, { toStatus: 'Refund Processing' });
  await transitionAftercare(returned._id, request._id, adminId, { toStatus: 'Refund Completed', reference: 'BANK1234' });
  let secondRefund = false;
  try {
    await transitionAftercare(returned._id, request._id, adminId, { toStatus: 'Refund Completed', reference: 'BANK9999' });
  } catch (err) {
    secondRefund = err.statusCode === 409 || err.statusCode === 400;
  }
  assert(secondRefund, 'a second refund is refused');
  const refund = await RefundTransaction.findOne({ requestId: request._id });
  assert(refund?.status === 'completed' && refund.amount === 1850 && refund.reference === 'BANK1234', 'refund record');

  const defective = await makeOrder('DELIVERED');
  const bad = await AftercareRequest.create({
    orderId: defective._id,
    orderNumber: defective.orderNumber,
    orderItemId: defective.items[0]._id,
    userId,
    type: 'return',
    status: 'Quality Check',
    reasonCode: 'damaged',
    quantity: 1,
    variantId: primary._id,
    productId: primary.productId,
    listedUnitPrice: 2000,
    listedPrice: 2000,
    returnCharge: 150,
    refundAmount: 1850,
    history: [{ status: 'Quality Check', at: new Date() }],
  });
  const beforeFail = (await Variant.findById(primary._id)).stockQty;
  await transitionAftercare(defective._id, bad._id, adminId, { toStatus: 'Quality Check Failed' });
  const afterFail = await Variant.findById(primary._id);
  const unsellable = await InventoryAdjustment.findOne({ requestId: bad._id, reason: 'return_unsellable' });
  assert(afterFail.stockQty === beforeFail && unsellable?.delta === 0, 'a failed inspection does not restock');

  const photo = {
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
    mimetype: 'image/png',
    size: 70,
    originalname: 'piece.png',
  };
  const withPhotos = await makeOrder('DELIVERED');
  await createAftercareRequest(
    userId,
    withPhotos.orderNumber,
    withPhotos.items[0]._id,
    {
      type: 'return',
      reasonCode: 'other',
      reasonText: 'The seam opened',
      accountHolder: 'Test Customer',
      accountNumber: '123456789012',
      confirmAccountNumber: '123456789012',
      ifsc: 'HDFC0001234',
    },
    [photo, { ...photo, originalname: 'detail.png' }],
    `test-${withPhotos.orderNumber}`,
  );
  const saved = await AftercareRequest.findOne({ orderNumber: withPhotos.orderNumber });
  assert(saved?.images?.length === 2 && saved.bank?.last4 === '9012' && !saved.bank?.accountCipher?.includes('123456789012'), 'photos and masked bank details are stored');
  const { revealBank } = await import('../services/aftercare.service.js');
  const opened = await revealBank(withPhotos._id, saved._id, adminId);
  assert(opened.accountNumber === '123456789012', 'an admin can open the account');
  const { destroyMedia } = await import('../services/media.service.js');
  await Promise.all(saved.images.map((img) => destroyMedia(img.publicId)));

  if (String(secondary._id) !== String(primary._id)) {
    const exchangeOrder = await makeOrder('DELIVERED');
    const exchange = await AftercareRequest.create({
      orderId: exchangeOrder._id,
      orderNumber: exchangeOrder.orderNumber,
      orderItemId: exchangeOrder.items[0]._id,
      userId,
      type: 'exchange',
      status: 'Under Review',
      reasonCode: 'size_fit',
      quantity: 1,
      variantId: primary._id,
      productId: primary.productId,
      listedUnitPrice: 2000,
      listedPrice: 2000,
      difference: 500,
      customerPays: 500,
      replacement: { variantId: secondary._id, productId: secondary.productId, listedPrice: 2500, productName: 'Replacement' },
      history: [{ status: 'Under Review', at: new Date() }],
    });
    const beforeHold = (await Variant.findById(secondary._id)).stockQty;
    await transitionAftercare(exchangeOrder._id, exchange._id, adminId, { toStatus: 'Approved' });
    const held = await Variant.findById(secondary._id);
    assert(held.stockQty === beforeHold - 1, 'approval reserves the replacement');
    await transitionAftercare(exchangeOrder._id, exchange._id, adminId, { toStatus: 'Rejected', note: 'Not eligible' });
    const released = await Variant.findById(secondary._id);
    assert(released.stockQty === beforeHold, 'rejection releases the reservation');

    const unpaid = await AftercareRequest.create({
      orderId: exchangeOrder._id,
      orderNumber: exchangeOrder.orderNumber,
      orderItemId: new mongoose.Types.ObjectId(),
      userId,
      type: 'exchange',
      status: 'Exchange Processing',
      reasonCode: 'size_fit',
      quantity: 1,
      variantId: primary._id,
      productId: primary.productId,
      listedUnitPrice: 2000,
      listedPrice: 2000,
      difference: 500,
      customerPays: 500,
      exchangePaymentStatus: 'created',
      replacement: { variantId: secondary._id, productId: secondary.productId, listedPrice: 2500 },
      history: [],
    });
    let cashfreeRequired = false;
    try {
      await transitionAftercare(exchangeOrder._id, unpaid._id, adminId, { toStatus: 'Exchange Shipped' });
    } catch (err) {
      cashfreeRequired = err.code === 'PAYMENT_REQUIRED';
    }
    assert(cashfreeRequired, 'dispatch waits for Cashfree');
  } else {
    console.log('shortcut: only one stocked variant, exchange reserve was not run against a second variant');
  }

  console.log('aftercare flow ok');
} finally {
  await RefundTransaction.deleteMany({ orderId: { $in: orderIds } });
  await AftercareRequest.deleteMany({ orderId: { $in: orderIds } });
  await InventoryAdjustment.deleteMany({ orderId: { $in: orderIds } });
  await AuditLog.deleteMany({ adminId });
  await Order.deleteMany({ _id: { $in: orderIds } });
  for (const [id, qty] of stockBefore) {
    await Variant.updateOne({ _id: id }, { $set: { stockQty: qty } });
  }
  await mongoose.disconnect();
}
