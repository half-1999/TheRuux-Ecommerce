import { toMoney } from '../utils/money.js';

const DAY = 24 * 60 * 60 * 1000;

export const RETURN_WINDOW_MS = 3 * DAY;
export const EXCHANGE_WINDOW_MS = 7 * DAY;
export const RETURN_CHARGE = 150;
export const EXCHANGE_CHARGE = 0;
export const PAYMENT_HOLD_MS = 48 * 60 * 60 * 1000;
export const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CANCELLABLE_STATUSES = ['PENDING_PAYMENT', 'PAID'];

export const RETURN_REASONS = {
  size_fit: 'Size does not fit',
  defective: 'Defective product',
  wrong_product: 'Wrong product received',
  damaged: 'Product damaged',
  description: 'Different from product description',
  quality: 'Quality issue',
  other: 'Other',
};

export const deliveredMoment = (order) => {
  if (!['DELIVERED', 'COMPLETED'].includes(order?.status)) return null;
  if (order.deliveredAt) return new Date(order.deliveredAt);
  const hit = (order.timeline || []).find((entry) => entry.status === 'DELIVERED' && entry.at);
  return hit ? new Date(hit.at) : null;
};

export const windows = (order, now = Date.now()) => {
  const delivered = deliveredMoment(order);
  return {
    delivered,
    returnUntil: delivered ? delivered.getTime() + RETURN_WINDOW_MS : null,
    exchangeUntil: delivered ? delivered.getTime() + EXCHANGE_WINDOW_MS : null,
  };
};

const blockingIds = (order, requests) => {
  const ids = new Set(
    (requests || []).filter((row) => row.status !== 'Rejected' && row.blocking !== false).map((row) => String(row.orderItemId)),
  );
  if (!requests?.length && order?.aftercare?.type) {
    for (const item of order.items || []) ids.add(String(item._id));
  }
  return ids;
};

const placedMoment = (order) => {
  const raw = order?.placedAt || order?.createdAt;
  if (!raw) return null;
  const time = new Date(raw).getTime();
  return Number.isNaN(time) ? null : time;
};

export const eligibility = (order, requests = [], now = Date.now()) => {
  const closed = () => ({ canReturn: false, canExchange: false });
  const placed = placedMoment(order);
  const cancelUntil = placed == null ? null : placed + CANCEL_WINDOW_MS;
  const canCancel =
    CANCELLABLE_STATUSES.includes(order?.status) && (cancelUntil == null || now <= cancelUntil);
  if (order?.exchangeFor) {
    return {
      canCancel: false,
      cancelUntil: null,
      returnUntil: null,
      exchangeUntil: null,
      canReturn: false,
      canExchange: false,
      sealed: true,
      forItem: closed,
    };
  }
  const { returnUntil, exchangeUntil } = windows(order, now);
  const blocked = blockingIds(order, requests);
  const forItem = (itemId) => {
    if (blocked.has(String(itemId))) return closed();
    return {
      canReturn: Boolean(returnUntil && now <= returnUntil),
      canExchange: Boolean(exchangeUntil && now <= exchangeUntil),
    };
  };
  const items = order?.items || [];
  return {
    canCancel,
    cancelUntil: cancelUntil ? new Date(cancelUntil).toISOString() : null,
    returnUntil: returnUntil ? new Date(returnUntil).toISOString() : null,
    exchangeUntil: exchangeUntil ? new Date(exchangeUntil).toISOString() : null,
    canReturn: items.some((item) => forItem(item._id).canReturn),
    canExchange: items.some((item) => forItem(item._id).canExchange),
    sealed: false,
    forItem,
  };
};

/** Refund is the amount paid for the piece after discounts, then one ₹150 charge. */
export const returnQuote = (paidForGoods) => {
  const paid = toMoney(Math.max(0, Number(paidForGoods) || 0));
  const raw = toMoney(paid - RETURN_CHARGE);
  if (raw <= 0) {
    return { paidAmount: paid, returnCharge: RETURN_CHARGE, refundAmount: 0, reviewRequired: true };
  }
  return { paidAmount: paid, returnCharge: RETURN_CHARGE, refundAmount: raw, reviewRequired: false };
};

/** Split an order-level amount across lines so the shares add back to the exact total. */
export const allocatePaise = (total, weights) => {
  const target = Math.round(toMoney(total) * 100);
  const basis = (weights || []).map((weight) => Math.max(0, Math.round(toMoney(weight) * 100)));
  if (!basis.length || target === 0) return basis.map(() => 0);
  const sum = basis.reduce((totalPaise, weight) => totalPaise + weight, 0);
  if (sum <= 0) return basis.map(() => 0);
  const raw = basis.map((weight) => (target * weight) / sum);
  const floors = raw.map((value) => Math.floor(value));
  let left = target - floors.reduce((totalPaise, value) => totalPaise + value, 0);
  const remainders = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const row of remainders) {
    if (left <= 0) break;
    floors[row.index] += 1;
    left -= 1;
  }
  return floors.map((paise) => paise / 100);
};

export const allocateOrder = (order) => {
  const items = order?.items || [];
  const weights = items.map((item) => toMoney(item.lineTotal));
  const discountShares = allocatePaise(order?.discount, weights);
  const shippingShares = allocatePaise(order?.shipping, weights);
  const taxShares = allocatePaise(order?.tax, weights);
  return items.map((item, index) => {
    const lineTotal = weights[index];
    const discountShare = discountShares[index];
    return {
      id: String(item._id),
      lineTotal,
      discountShare,
      paidForGoods: toMoney(lineTotal - discountShare),
      shippingShare: shippingShares[index],
      taxShare: taxShares[index],
    };
  });
};

/** Difference uses both listed lines. Positive means the customer pays. No exchange charge. */
export const exchangeQuote = (originalLine, replacementLine) => {
  const original = toMoney(Math.max(0, Number(originalLine) || 0));
  const replacement = toMoney(Math.max(0, Number(replacementLine) || 0));
  const difference = toMoney(replacement - original);
  return {
    originalListed: original,
    replacementListed: replacement,
    difference,
    exchangeCharge: EXCHANGE_CHARGE,
    customerPays: difference > 0 ? difference : 0,
    bankRefund: difference < 0 ? toMoney(-difference) : 0,
    reviewRequired: false,
  };
};

export const nextStatuses = (request) => {
  const status = request?.status;
  if (status === 'Quality Check Passed') {
    if (request.reviewRequired && request.type === 'return') return ['Refund Completed', 'Rejected'];
    if (request.type === 'return') return ['Refund Processing'];
    if (request.difference > 0) return ['Exchange Payment Pending', 'Rejected'];
    if (request.difference < 0) return ['Refund Processing', 'Rejected'];
    return ['Exchange Processing', 'Rejected'];
  }
  if (status === 'Refund Completed' && request.type === 'exchange') return ['Exchange Processing'];
  if (status === 'Exchange Payment Pending') {
    return request.exchangePaymentStatus === 'paid' ? [] : ['Rejected'];
  }
  if (status === 'Exchange Processing') return ['Exchange Shipped', 'Rejected'];
  const graph = {
    Requested: ['Under Review', 'Rejected'],
    'Under Review': ['Approved', 'Rejected'],
    Approved: ['Pickup Scheduled', 'Rejected'],
    'Pickup Scheduled': ['Product Picked Up'],
    'Product Picked Up': ['Product Received'],
    'Product Received': ['Quality Check'],
    'Quality Check': ['Quality Check Passed', 'Quality Check Failed'],
    'Refund Processing': ['Refund Completed'],
    'Exchange Shipped': ['Exchange Completed'],
  };
  return graph[status] || [];
};
