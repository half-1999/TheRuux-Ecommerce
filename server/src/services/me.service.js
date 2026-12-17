import bcrypt from 'bcryptjs';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Address } from '../models/Address.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { formatMoney, toMoney } from '../utils/money.js';
import { getCommerceConfig } from './commerce-config.service.js';
import { releaseOrderStock } from './inventory.service.js';
import { eligibility, allocateOrder, returnQuote, CANCEL_WINDOW_MS, CANCELLABLE_STATUSES } from './aftercare-math.js';
import { splitStoredDiscount } from './offer-math.js';
import { CouponRedemption } from '../models/CouponRedemption.js';
import { Offer } from '../models/Offer.js';
import { presentCustomerRequest, requestsForOrders } from './aftercare.service.js';
import { trackingTarget } from './tracking.js';

const trackingFields = (order) => {
  const track = trackingTarget(order);
  return {
    trackingNumber: track.number,
    carrier: track.carrier,
    trackingUrl: track.external ? track.url : '',
  };
};

export const orderActions = (order, requests = [], now = Date.now()) => {
  const gate = eligibility(order, requests, now);
  return {
    canCancel: gate.canCancel,
    cancelUntil: gate.cancelUntil,
    canReturn: gate.canReturn,
    returnUntil: gate.returnUntil,
    canExchange: gate.canExchange,
    exchangeUntil: gate.exchangeUntil,
  };
};

const presentAftercare = (aftercare) =>
  aftercare?.type
    ? { type: aftercare.type, reason: aftercare.reason || '', requestedAt: aftercare.requestedAt || null }
    : null;

const FALLBACK_PAYMENTS = {
  cashfree: { label: 'Cashfree', detail: 'UPI, cards, netbanking' },
  cod: { label: 'Cash on delivery', detail: 'Pay with cash when the order arrives' },
  exchange: { label: 'Exchange', detail: 'Replacement for an earlier order' },
};

const FALLBACK_SHIPPING = {
  standard: { label: 'Standard', estimate: '3–5 business days' },
  express: { label: 'Express', estimate: '1–2 business days' },
};

const commerceMaps = async () => {
  const config = await getCommerceConfig();
  return {
    payments: Object.fromEntries(config.paymentMethods.map((method) => [method.id, method])),
    shipping: Object.fromEntries(config.shippingMethods.map((method) => [method.id, method])),
  };
};

const paymentCopy = (id, payments) => {
  const method = payments[id] || FALLBACK_PAYMENTS[id];
  return {
    paymentMethod: id || '',
    paymentLabel: method?.label || id || '',
    paymentDetail: method?.detail || '',
  };
};

const shippingCopy = (id, shipping) => {
  const method = shipping[id];
  const fallback = FALLBACK_SHIPPING[id];
  return {
    shippingMethodId: id || '',
    shippingLabel: method?.label || method?.name || fallback?.label || id || '',
    shippingEstimate: method?.estimate || method?.detail || fallback?.estimate || '',
  };
};

const presentItem = (item) => ({
  id: item._id?.toString?.() || '',
  productId: item.productId ? String(item.productId) : '',
  productName: item.productName || '',
  productTitle: item.productTitle || '',
  productSlug: item.productSlug || '',
  sku: item.sku || '',
  size: item.size || '',
  colourName: item.colourName || '',
  quantity: item.quantity || 0,
  unitPrice: formatMoney(item.unitPrice),
  lineTotal: formatMoney(item.lineTotal),
  imageUrl: item.imageUrl || '',
  personalization:
    item.personalization?.textFront || item.personalization?.textBack
      ? {
          textFront: item.personalization.textFront || '',
          textBack: item.personalization.textBack || '',
        }
      : null,
});

const presentTimeline = (timeline) =>
  (timeline || []).map((entry) => ({
    status: entry.status || '',
    note: entry.note || '',
    at: entry.at || null,
  }));

const requestsOn = (order, grouped) => grouped[String(order._id)] || [];

export const listMyOrders = async (userId) => {
  const [orders, maps] = await Promise.all([
    Order.find({ userId }).sort({ placedAt: -1 }).lean(),
    commerceMaps(),
  ]);
  const grouped = await requestsForOrders(orders.map((order) => order._id));
  return {
    items: orders.map((order) => ({
      id: order._id.toString(),
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      statusReason: order.statusReason || '',
      exchangeFor: order.exchangeFor || '',
      ...paymentCopy(order.paymentMethod, maps.payments),
      ...shippingCopy(order.shippingMethodId, maps.shipping),
      email: order.email,
      phone: order.phone || '',
      subtotal: formatMoney(order.subtotal),
      shipping: formatMoney(order.shipping),
      tax: formatMoney(order.tax),
      grandTotal: formatMoney(order.grandTotal),
      currency: order.currency,
      placedAt: order.placedAt,
      paidAt: order.paidAt,
      deliveredAt: order.deliveredAt || null,
      aftercare: presentAftercare(order.aftercare),
      requests: requestsOn(order, grouped).map(presentCustomerRequest),
      actions: orderActions(order, requestsOn(order, grouped)),
      ...trackingFields(order),
      itemCount: (order.items || []).reduce((count, item) => count + (item.quantity || 0), 0),
      items: (order.items || []).map(presentItem),
    })),
  };
};

export const getMyOrder = async (userId, orderNumber) => {
  const [order, maps] = await Promise.all([
    Order.findOne({ orderNumber, userId }).lean(),
    commerceMaps(),
  ]);
  if (!order) throw new AppError(404, 'NOT_FOUND', 'Order not found');
  const [payment, grouped, redemption, offer] = await Promise.all([
    Payment.findOne({ orderId: order._id, kind: { $ne: 'exchange' } })
      .sort({ createdAt: 1 })
      .select('cashfreePaymentId cashfreeOrderId')
      .lean(),
    requestsForOrders([order._id]),
    order.couponCode ? CouponRedemption.findOne({ orderNumber: order.orderNumber }).select('discount').lean() : null,
    order.offerId ? Offer.findById(order.offerId).select('name discountType').lean() : null,
  ]);
  const requests = requestsOn(order, grouped);
  const gate = eligibility(order, requests);
  const byItem = new Map(requests.map((row) => [String(row.orderItemId), presentCustomerRequest(row)]));
  const split = splitStoredDiscount({
    subtotal: order.subtotal,
    discount: order.discount,
    paymentMethod: order.paymentMethod,
    couponSavings: redemption ? redemption.discount : null,
    freeShipping: offer?.discountType === 'free_shipping',
  });
  const shares = new Map(allocateOrder(order).map((row) => [row.id, row]));
  const items = (order.items || []).map((item) => {
    const share = shares.get(String(item._id)) || { discountShare: 0, paidForGoods: item.lineTotal, shippingShare: 0, taxShare: 0 };
    const refund = returnQuote(share.paidForGoods);
    const quantity = item.quantity || 0;
    return {
      ...presentItem(item),
      originalPrice: formatMoney(item.unitPrice),
      sellingPrice: formatMoney(quantity ? toMoney(share.paidForGoods / quantity) : item.unitPrice),
      discountShare: formatMoney(share.discountShare),
      paidForGoods: formatMoney(share.paidForGoods),
      shippingShare: formatMoney(share.shippingShare),
      taxShare: formatMoney(share.taxShare),
      returnCharge: formatMoney(refund.returnCharge),
      estimatedRefund: formatMoney(refund.refundAmount),
      ...gate.forItem(item._id),
      request: byItem.get(String(item._id)) || null,
    };
  });
  return {
    id: order._id.toString(),
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    statusReason: order.statusReason || '',
    exchangeFor: order.exchangeFor || '',
    email: order.email,
    phone: order.phone || '',
    currency: order.currency,
    placedAt: order.placedAt,
    paidAt: order.paidAt,
    deliveredAt: order.deliveredAt || null,
    ...trackingFields(order),
    shippingAddress: order.shippingAddress || null,
    billingAddress: order.billingAddress || null,
    ...paymentCopy(order.paymentMethod, maps.payments),
    ...shippingCopy(order.shippingMethodId, maps.shipping),
    paymentReference: payment?.cashfreePaymentId || payment?.cashfreeOrderId || '',
    grandTotal: formatMoney(order.grandTotal),
    itemCount: (order.items || []).reduce((count, item) => count + (item.quantity || 0), 0),
    items,
    summary: {
      subtotal: formatMoney(order.subtotal),
      discount: formatMoney(order.discount),
      couponCode: order.couponCode || '',
      couponName: offer?.name || '',
      couponDiscount: formatMoney(split.couponDiscount),
      onlineDiscount: formatMoney(split.onlineDiscount),
      shippingDiscount: formatMoney(split.shippingDiscount),
      shipping: formatMoney(order.shipping),
      tax: formatMoney(order.tax),
      codCharge: formatMoney(0),
      otherCharges: formatMoney(0),
      grandTotal: formatMoney(order.grandTotal),
      collected: order.paymentStatus === 'PAID' ? formatMoney(order.grandTotal) : null,
    },
    timeline: presentTimeline(order.timeline),
    aftercare: requests.length ? null : presentAftercare(order.aftercare),
    requests: requests.map(presentCustomerRequest),
    actions: orderActions(order, requests),
  };
};

const ownOrder = async (userId, orderNumber) => {
  const order = await Order.findOne({ orderNumber, userId });
  if (!order) throw new AppError(404, 'NOT_FOUND', 'Order not found');
  return order;
};

export const cancelMyOrder = async (userId, orderNumber) => {
  const existing = await ownOrder(userId, orderNumber);
  if (existing.status === 'CANCELLED') {
    throw new AppError(409, 'ALREADY_CANCELLED', 'This order is already cancelled.');
  }
  if (existing.exchangeFor) {
    throw new AppError(400, 'NOT_CANCELLABLE', 'This replacement follows the exchange. It is not cancelled from the order page.');
  }
  if (!orderActions(existing).canCancel) {
    const waiting = CANCELLABLE_STATUSES.includes(existing.status);
    throw new AppError(
      400,
      'NOT_CANCELLABLE',
      waiting
        ? 'This order can no longer be cancelled. The 24 hour window has passed.'
        : 'An order can be cancelled only before it is marked Processing.',
    );
  }
  const at = new Date();
  const reason = 'Cancelled by the customer before processing.';
  const order = await Order.findOneAndUpdate(
    {
      _id: existing._id,
      status: { $in: CANCELLABLE_STATUSES },
      placedAt: { $gte: new Date(Date.now() - CANCEL_WINDOW_MS) },
    },
    {
      $set: { status: 'CANCELLED', statusReason: reason, cancelledAt: at },
      $push: { timeline: { status: 'CANCELLED', note: reason, at } },
    },
    { new: true },
  );
  if (!order) {
    const again = await ownOrder(userId, orderNumber);
    if (again.status === 'CANCELLED') throw new AppError(409, 'ALREADY_CANCELLED', 'This order is already cancelled.');
    const waiting = CANCELLABLE_STATUSES.includes(again.status);
    throw new AppError(
      400,
      'NOT_CANCELLABLE',
      waiting
        ? 'This order can no longer be cancelled. The 24 hour window has passed.'
        : 'An order can be cancelled only before it is marked Processing.',
    );
  }
  await releaseOrderStock(order, { reason: 'customer_cancel' });
  const { sendCancelledNotice } = await import('./email.service.js');
  sendCancelledNotice(order).catch((err) => console.error('[order] cancel email failed:', err.message));
  return getMyOrder(userId, orderNumber);
};

export const requestAftercare = async () => {
  throw new AppError(400, 'VALIDATION_ERROR', 'Open the order and send the return or exchange from the piece, with photos.');
};

export const getMe = async (userId) => {
  const user = await User.findById(userId).select('-passwordHash -refreshTokenHash');
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return user.toSafeJSON();
};

export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  const matches = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
  if (!matches) throw new AppError(400, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
  if (String(newPassword) === String(currentPassword)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose a password that is different from the current one.');
  }
  user.passwordHash = await bcrypt.hash(String(newPassword), 12);
  await user.save();
  return { ok: true };
};

const blank = (value) => String(value ?? '').trim();

export const updateMe = async (userId, body) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  if (body.name != null) {
    if (!String(body.name).trim()) throw new AppError(400, 'VALIDATION_ERROR', 'Name required');
    user.name = body.name.trim();
  }
  if (body.phone != null) user.phone = blank(body.phone);
  if (body.gender != null) user.gender = body.gender;
  if (body.dateOfBirth !== undefined) {
    const dob = body.dateOfBirth;
    if (dob) {
      const parsed = new Date(`${dob}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || dob > new Date().toISOString().slice(0, 10)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid date of birth.');
      }
    }
    user.dateOfBirth = dob || null;
  }
  if (body.weddingAnniversary !== undefined) {
    const date = body.weddingAnniversary;
    if (date) {
      const parsed = new Date(`${date}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || date > new Date().toISOString().slice(0, 10)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid anniversary date.');
      }
    }
    user.weddingAnniversary = date || null;
  }
  if (body.marketingConsent != null) user.marketingConsent = Boolean(body.marketingConsent);
  if (body.username !== undefined) {
    const next = blank(body.username).toLowerCase();
    if (!next) {
      user.username = undefined;
    } else {
      const taken = await User.findOne({ username: next, _id: { $ne: user._id } }).select('_id');
      if (taken) throw new AppError(409, 'USERNAME_TAKEN', 'That username is already in use.');
      user.username = next;
    }
  }
  if (body.jobTitle != null) user.jobTitle = blank(body.jobTitle);
  if (body.department != null) user.department = blank(body.department);
  if (body.company != null) user.company = blank(body.company);
  if (body.employeeId != null) user.employeeId = blank(body.employeeId);
  await user.save();
  return user.toSafeJSON();
};

export const listAddresses = async (userId) => {
  const rows = await Address.find({ userId }).sort({ isDefault: -1, createdAt: -1 }).lean();
  return {
    items: rows.map((a) => ({ ...a, id: a._id.toString() })),
  };
};

export const createAddress = async (userId, body) => {
  if (body.isDefault) {
    await Address.updateMany({ userId }, { isDefault: false });
  }
  const addr = await Address.create({ ...body, userId });
  return { ...addr.toObject(), id: addr._id.toString() };
};

export const updateAddress = async (userId, id, body) => {
  const addr = await Address.findOne({ _id: id, userId });
  if (!addr) throw new AppError(404, 'NOT_FOUND', 'Address not found');
  if (body.isDefault) {
    await Address.updateMany({ userId }, { isDefault: false });
  }
  Object.assign(addr, body);
  await addr.save();
  return { ...addr.toObject(), id: addr._id.toString() };
};

export const deleteAddress = async (userId, id) => {
  const result = await Address.deleteOne({ _id: id, userId });
  if (!result.deletedCount) throw new AppError(404, 'NOT_FOUND', 'Address not found');
  return { ok: true };
};

export const setDefaultAddress = async (userId, id) => {
  const addr = await Address.findOne({ _id: id, userId });
  if (!addr) throw new AppError(404, 'NOT_FOUND', 'Address not found');
  await Address.updateMany({ userId }, { isDefault: false });
  addr.isDefault = true;
  await addr.save();
  return { ...addr.toObject(), id: addr._id.toString() };
};
