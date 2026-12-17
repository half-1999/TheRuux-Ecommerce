import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { Variant } from '../models/Variant.js';
import { Payment } from '../models/Payment.js';
import { AftercareRequest } from '../models/AftercareRequest.js';
import { RefundTransaction } from '../models/RefundTransaction.js';
import { AppError } from '../utils/errors.js';
import { toMoney, formatMoney } from '../utils/money.js';
import { encryptSecret, decryptSecret } from '../utils/secret.js';
import { withTransaction } from '../utils/transaction.js';
import { writeAudit } from '../middleware/audit.js';
import { adjustOnce } from './inventory.service.js';
import { uploadMedia, destroyMedia } from './media.service.js';
import { primaryImage, unitPriceFor } from '../utils/serializers.js';
import { createCashfreeOrder, fetchCashfreeOrder, fetchCashfreePayments } from './cashfree.service.js';
import { sendAftercareNotice, sendAftercareUpdate } from './email.service.js';
import { env } from '../config/env.js';
import { generateOrderNumber } from '../utils/orderNumber.js';
import {
  RETURN_REASONS,
  eligibility,
  returnQuote,
  exchangeQuote,
  nextStatuses,
  allocateOrder,
  PAYMENT_HOLD_MS,
} from './aftercare-math.js';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const reasonLabel = (row) => row.reasonText || RETURN_REASONS[row.reasonCode] || row.reasonCode || '';

const ownedOrder = async (userId, orderNumber) => {
  const order = await Order.findOne({ orderNumber, userId });
  if (!order) throw new AppError(404, 'NOT_FOUND', 'Order not found');
  return order;
};

const itemOf = (order, itemId) => {
  const item = (order.items || []).find((row) => String(row._id) === String(itemId));
  if (!item) throw new AppError(404, 'NOT_FOUND', 'That piece is not on this order');
  return item;
};

const listedOf = async (item) => {
  const stored = toMoney(item.unitPrice);
  if (stored > 0) return { unit: stored, line: toMoney(stored * item.quantity) };
  const [variant, product] = await Promise.all([
    item.variantId ? Variant.findById(item.variantId) : null,
    item.productId ? Product.findById(item.productId) : null,
  ]);
  const unit = variant && product ? unitPriceFor(variant, product) : 0;
  return { unit, line: toMoney(unit * item.quantity) };
};

const replacementOf = async (item, replacementVariantId) => {
  if (!replacementVariantId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose a size or another product');
  }
  const variant = await Variant.findById(replacementVariantId);
  if (!variant || !variant.isActive) throw new AppError(400, 'NOT_PURCHASABLE', 'That option is not available');
  if (String(variant._id) === String(item.variantId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose a different size or variant');
  }
  const product = await Product.findById(variant.productId);
  if (!product || product.status !== 'active') throw new AppError(400, 'NOT_PURCHASABLE', 'That product is not available');
  if (product.allowsPersonalization && String(product._id) !== String(item.productId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A personalised piece can only be exchanged for another size or colour of the same piece');
  }
  if (variant.stockQty < item.quantity) throw new AppError(409, 'OUT_OF_STOCK', 'That option does not have enough stock');
  const unit = unitPriceFor(variant, product);
  const image = primaryImage(product);
  return {
    variant,
    product,
    unit,
    line: toMoney(unit * item.quantity),
    imageUrl: image?.url || '',
  };
};

const openRequests = (orderId) => AftercareRequest.find({ orderId }).lean();

const assertEligible = async (order, item, type) => {
  const requests = await openRequests(order._id);
  if (order.exchangeFor) {
    throw new AppError(400, 'NOT_ELIGIBLE', 'A replacement from an exchange cannot be returned or exchanged.');
  }
  const prior = requests.find(
    (row) => String(row.orderItemId) === String(item._id) && row.status !== 'Rejected' && row.blocking !== false,
  );
  if (prior) {
    throw new AppError(400, 'NOT_ELIGIBLE', 'This piece has already been returned or exchanged.');
  }
  const gate = eligibility(order, requests);
  const itemGate = gate.forItem(item._id);
  const open = type === 'return' ? itemGate.canReturn : itemGate.canExchange;
  if (!open) {
    throw new AppError(
      400,
      'WINDOW_CLOSED',
      type === 'return'
        ? 'A return is open for 3 days after delivery.'
        : 'An exchange is open for 7 days after delivery.',
    );
  }
  return gate;
};

const UPI_ID = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const parseBank = (body) => {
  const text = (value) => String(value ?? '').trim();
  const accountHolder = text(body.accountHolder).slice(0, 80);
  const accountNumber = text(body.accountNumber);
  const confirmAccountNumber = text(body.confirmAccountNumber);
  const ifsc = text(body.ifsc).toUpperCase();
  const upi = text(body.upi).slice(0, 80);
  const hasUpi = upi.length > 0;
  const hasBank = Boolean(accountHolder || accountNumber || confirmAccountNumber || ifsc);
  if (!hasUpi && !hasBank) throw new AppError(400, 'VALIDATION_ERROR', 'Add a UPI ID or a bank account');
  if (hasUpi && !UPI_ID.test(upi)) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid UPI ID');
  if (hasBank) {
    if (accountHolder.length < 2) throw new AppError(400, 'VALIDATION_ERROR', 'Enter the account holder name');
    if (!/^\d{9,18}$/.test(accountNumber)) throw new AppError(400, 'VALIDATION_ERROR', 'Enter an account number of 9 to 18 digits');
    if (accountNumber !== confirmAccountNumber) throw new AppError(400, 'VALIDATION_ERROR', 'Account numbers do not match');
    if (!IFSC.test(ifsc)) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid IFSC');
  }
  return {
    accountHolder: hasBank ? accountHolder : '',
    accountNumber: hasBank ? accountNumber : '',
    ifsc: hasBank ? ifsc : '',
    upi: hasUpi ? upi : '',
  };
};

const quotePayload = (type, listed, replacement, paidForGoods) => {
  if (type === 'return') {
    const quote = returnQuote(paidForGoods);
    return {
      paidAmount: formatMoney(quote.paidAmount),
      originalListed: formatMoney(listed.line),
      replacementListed: formatMoney(0),
      returnCharge: formatMoney(quote.returnCharge),
      refundAmount: formatMoney(quote.refundAmount),
      reviewRequired: quote.reviewRequired,
      difference: formatMoney(0),
      customerPays: formatMoney(0),
      bankRefund: formatMoney(quote.refundAmount),
      exchangeCharge: formatMoney(0),
      needsBank: quote.refundAmount > 0,
      numbers: quote,
    };
  }
  const quote = exchangeQuote(listed.line, replacement.line);
  return {
    originalListed: formatMoney(quote.originalListed),
    replacementListed: formatMoney(quote.replacementListed),
    returnCharge: formatMoney(0),
    refundAmount: formatMoney(quote.bankRefund),
    reviewRequired: false,
    difference: formatMoney(quote.difference),
    customerPays: formatMoney(quote.customerPays),
    bankRefund: formatMoney(quote.bankRefund),
    exchangeCharge: formatMoney(0),
    needsBank: quote.bankRefund > 0,
    numbers: quote,
  };
};

export const quoteAftercare = async (userId, orderNumber, itemId, body) => {
  const type = body.type === 'exchange' ? 'exchange' : body.type === 'return' ? 'return' : '';
  if (!type) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a return or an exchange');
  const order = await ownedOrder(userId, orderNumber);
  const item = itemOf(order, itemId);
  await assertEligible(order, item, type);
  const listed = await listedOf(item);
  const replacement = type === 'exchange' ? await replacementOf(item, body.replacementVariantId) : null;
  const paidForGoods = allocateOrder(order).find((row) => row.id === String(item._id))?.paidForGoods;
  const quote = quotePayload(type, listed, replacement, paidForGoods);
  return { ...quote, quantity: item.quantity, numbers: undefined };
};

const productCard = async (product, item) => {
  const variants = await Variant.find({ productId: product._id, isActive: true }).lean();
  const image = primaryImage(product);
  return {
    id: String(product._id),
    name: product.name,
    title: product.title,
    imageUrl: image?.url || '',
    variants: variants.map((variant) => ({
      id: String(variant._id),
      size: variant.size,
      colourName: variant.colourName,
      stockQty: variant.stockQty,
      listedPrice: formatMoney(unitPriceFor(variant, product)),
      available: variant.stockQty >= item.quantity && String(variant._id) !== String(item.variantId),
    })),
  };
};

export const exchangeOptions = async (userId, orderNumber, itemId, { mode, q } = {}) => {
  const order = await ownedOrder(userId, orderNumber);
  const item = itemOf(order, itemId);
  await assertEligible(order, item, 'exchange');
  if (mode !== 'other') {
    const product = await Product.findById(item.productId);
    return { products: product ? [await productCard(product, item)] : [] };
  }
  const query = String(q || '').trim();
  if (query.length < 2) return { products: [] };
  const rx = new RegExp(escapeRegex(query), 'i');
  const products = await Product.find({
    status: 'active',
    allowsPersonalization: { $ne: true },
    _id: { $ne: item.productId },
    $or: [{ name: rx }, { title: rx }],
  })
    .limit(12)
    .lean();
  return { products: await Promise.all(products.map((product) => productCard(product, item))) };
};

const uploadImages = async (files, orderNumber) => {
  const list = files || [];
  if (!list.length) throw new AppError(400, 'VALIDATION_ERROR', 'Upload at least one photo of the piece');
  if (list.length > 6) throw new AppError(400, 'VALIDATION_ERROR', 'Upload up to 6 photos');
  const stored = [];
  try {
    for (const file of list) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype) || file.size > 5 * 1024 * 1024) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Each photo must be a JPG, PNG, or WebP under 5 MB');
      }
      const media = await uploadMedia(file, { folder: 'returns', tags: ['return', orderNumber] });
      stored.push({ url: media.url, publicId: media.publicId || '' });
    }
  } catch (err) {
    await Promise.all(stored.map((img) => destroyMedia(img.publicId)));
    throw err;
  }
  return stored;
};

export const createAftercareRequest = async (userId, orderNumber, itemId, body, files, idempotencyKey) => {
  const key = String(idempotencyKey || '').trim().slice(0, 80);
  if (key) {
    const prior = await AftercareRequest.findOne({ idempotencyKey: key });
    if (prior) {
      if (String(prior.userId) !== String(userId)) throw new AppError(409, 'CONFLICT', 'That request was already sent');
      return { request: prior, reused: true };
    }
  }

  const type = body.type === 'exchange' ? 'exchange' : body.type === 'return' ? 'return' : '';
  if (!type) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a return or an exchange');
  if (!RETURN_REASONS[body.reasonCode]) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a reason');
  const reasonText = String(body.reasonText || '').trim().slice(0, 500);
  if (body.reasonCode === 'other' && reasonText.length < 3) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Tell us the reason');
  }
  const comment = String(body.comment || '').trim().slice(0, 500);

  const order = await ownedOrder(userId, orderNumber);
  const item = itemOf(order, itemId);
  // shortcut: the request covers the whole line. Upgrade if one unit of a multi-quantity line can be returned alone.
  await assertEligible(order, item, type);
  const listed = await listedOf(item);
  const replacement = type === 'exchange' ? await replacementOf(item, body.replacementVariantId) : null;
  const paidForGoods = allocateOrder(order).find((row) => row.id === String(item._id))?.paidForGoods;
  const quote = type === 'return' ? returnQuote(paidForGoods) : exchangeQuote(listed.line, replacement.line);
  const needsBank = type === 'return' ? quote.refundAmount > 0 : quote.bankRefund > 0;
  const bank = needsBank ? parseBank(body) : null;
  const images = await uploadImages(files, order.orderNumber);

  const now = new Date();
  const doc = {
    orderId: order._id,
    orderNumber: order.orderNumber,
    orderItemId: item._id,
    userId,
    type,
    status: 'Requested',
    reasonCode: body.reasonCode,
    reasonText,
    comment,
    images,
    quantity: item.quantity,
    variantId: item.variantId,
    productId: item.productId,
    listedUnitPrice: listed.unit,
    listedPrice: listed.line,
    returnCharge: type === 'return' ? quote.returnCharge : 0,
    refundAmount: type === 'return' ? quote.refundAmount : 0,
    reviewRequired: type === 'return' ? quote.reviewRequired : false,
    replacement: replacement
      ? {
          productId: replacement.product._id,
          variantId: replacement.variant._id,
          productName: replacement.product.name,
          sku: replacement.variant.sku,
          size: replacement.variant.size,
          colourName: replacement.variant.colourName,
          imageUrl: replacement.imageUrl,
          listedUnitPrice: replacement.unit,
          listedPrice: replacement.line,
        }
      : undefined,
    difference: type === 'exchange' ? quote.difference : 0,
    customerPays: type === 'exchange' ? quote.customerPays : 0,
    bankRefund: type === 'exchange' ? quote.bankRefund : type === 'return' ? quote.refundAmount : 0,
    exchangeCharge: 0,
    history: [{ status: 'Requested', note: reasonLabel({ reasonCode: body.reasonCode, reasonText }), at: now }],
  };
  if (bank) {
    doc.bank = bank.accountNumber
      ? {
          holder: bank.accountHolder,
          accountCipher: encryptSecret(bank.accountNumber),
          last4: bank.accountNumber.slice(-4),
          ifsc: bank.ifsc,
          upi: bank.upi || '',
        }
      : { holder: '', accountCipher: '', last4: '', ifsc: '', upi: bank.upi };
  }
  if (key) doc.idempotencyKey = key;

  try {
    const request = await AftercareRequest.create(doc);
    order.aftercare = { type, reason: reasonLabel(request), requestedAt: now };
    order.timeline.push({
      status: order.status,
      note: `${type === 'return' ? 'Return' : 'Exchange'} requested for ${item.productName || 'a piece'}`,
      at: now,
    });
    await order.save();
    sendAftercareNotice(order, { ...request.toObject(), reason: reasonLabel(request) }).catch((err) =>
      console.error('[aftercare] email failed:', err.message),
    );
    return { request, reused: false };
  } catch (err) {
    await Promise.all(images.map((img) => destroyMedia(img.publicId)));
    if (err?.code === 11000) {
      throw new AppError(409, 'AFTERCARE_EXISTS', 'This piece already has an open return or exchange');
    }
    throw err;
  }
};

export const presentCustomerRequest = (row) => ({
  id: String(row._id),
  itemId: String(row.orderItemId),
  type: row.type,
  status: row.status,
  reason: reasonLabel(row),
  reasonCode: row.reasonCode,
  comment: row.comment || '',
  images: (row.images || []).map((img) => img.url).filter(Boolean),
  quantity: row.quantity,
  listedPrice: formatMoney(row.listedPrice),
  returnCharge: formatMoney(row.returnCharge || 0),
  refundAmount: formatMoney(row.refundAmount || 0),
  reviewRequired: Boolean(row.reviewRequired),
  refundStatus: row.refundStatus || 'none',
  refundReference: row.refundReference || '',
  difference: formatMoney(row.difference || 0),
  customerPays: formatMoney(row.customerPays || 0),
  bankRefund: formatMoney(row.bankRefund || 0),
  exchangeCharge: formatMoney(row.exchangeCharge || 0),
  exchangeOrderNumber: row.exchangeOrderNumber || '',
  exchangePaymentStatus: row.exchangePaymentStatus || 'none',
  canPay: row.status === 'Exchange Payment Pending' && row.exchangePaymentStatus !== 'paid' && Number(row.customerPays) > 0,
  replacement: row.replacement?.variantId
    ? {
        productName: row.replacement.productName || '',
        size: row.replacement.size || '',
        colourName: row.replacement.colourName || '',
        listedPrice: formatMoney(row.replacement.listedPrice || 0),
        imageUrl: row.replacement.imageUrl || '',
      }
    : null,
  bank: row.bank?.last4 || row.bank?.upi
    ? { holder: row.bank.holder || '', last4: row.bank.last4 || '', ifsc: row.bank.ifsc || '', upi: row.bank.upi || '' }
    : null,
  history: (row.history || []).map((entry) => ({ status: entry.status || '', note: entry.note || '', at: entry.at || null })),
  createdAt: row.createdAt,
});

export const presentAdminRequest = (row) => ({
  ...presentCustomerRequest(row),
  exchangeOrderId: row.exchangeOrderId ? String(row.exchangeOrderId) : '',
  transitions: nextStatuses(row),
  cashfreeOrderId: row.cashfreeOrderId || '',
  paymentDueAt: row.paymentDueAt || null,
});

export const requestsForOrders = async (orderIds) => {
  if (!orderIds.length) return {};
  const rows = await AftercareRequest.find({ orderId: { $in: orderIds } }).sort({ createdAt: 1 }).lean();
  const map = {};
  for (const row of rows) {
    const key = String(row.orderId);
    (map[key] ||= []).push(row);
  }
  return map;
};

export const requestBadges = async (orderIds) => {
  const grouped = await requestsForOrders(orderIds);
  return Object.fromEntries(
    Object.entries(grouped).map(([id, rows]) => [
      id,
      rows.map((row) => ({ id: String(row._id), type: row.type, status: row.status })),
    ]),
  );
};

export const adminRequestsFor = async (orderId) => {
  const rows = await AftercareRequest.find({ orderId }).sort({ createdAt: 1 }).lean();
  return rows.map(presentAdminRequest);
};

export const listAdminAftercare = async (query = {}) => {
  const type = query.type === 'exchange' ? 'exchange' : 'return';
  const filter = { type };
  if (query.status) filter.status = String(query.status).slice(0, 40);
  const term = String(query.q || '').trim().slice(0, 40);
  if (term) filter.orderNumber = new RegExp(escapeRegex(term), 'i');
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = 25;
  const [rows, total] = await Promise.all([
    AftercareRequest.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    AftercareRequest.countDocuments(filter),
  ]);
  const orders = rows.length
    ? await Order.find({ _id: { $in: rows.map((row) => row.orderId) } })
        .select('email phone shippingAddress.fullName shippingAddress.phone shippingAddress.city shippingAddress.state items._id items.productName items.productTitle items.sku items.size items.colourName items.imageUrl items.quantity')
        .lean()
    : [];
  const byId = new Map(orders.map((order) => [String(order._id), order]));
  return {
    items: rows.map((row) => {
      const order = byId.get(String(row.orderId));
      const item = order?.items?.find((line) => String(line._id) === String(row.orderItemId));
      return {
        ...presentAdminRequest(row),
        orderId: String(row.orderId),
        orderNumber: row.orderNumber,
        email: order?.email || '',
        phone: order?.phone || order?.shippingAddress?.phone || '',
        customerName: order?.shippingAddress?.fullName || '',
        city: order?.shippingAddress?.city || '',
        state: order?.shippingAddress?.state || '',
        productName: item?.productName || '',
        productTitle: item?.productTitle || '',
        sku: item?.sku || '',
        size: item?.size || '',
        colourName: item?.colourName || '',
        imageUrl: item?.imageUrl || '',
        quantity: item?.quantity || 1,
      };
    }),
    page,
    pageSize,
    total,
  };
};

export const createMissingExchangeOrders = async () => {
  const rows = await AftercareRequest.find({
    type: 'exchange',
    status: { $nin: ['Requested', 'Under Review', 'Rejected'] },
    exchangeOrderId: null,
  });
  const made = [];
  for (const request of rows) {
    const order = await Order.findById(request.orderId);
    if (!order || !request.replacement?.variantId) continue;
    await openExchangeOrder(request, order, null, request.updatedAt || new Date(), request.status);
    await request.save();
    made.push({ from: order.orderNumber, orderNumber: request.exchangeOrderNumber, status: request.status });
  }
  return made;
};

export const aftercareSummary = async () => {
  const [returns, exchanges, orders] = await Promise.all([
    AftercareRequest.countDocuments({ type: 'return' }),
    AftercareRequest.countDocuments({ type: 'exchange' }),
    Order.countDocuments(),
  ]);
  return { returns, exchanges, orders };
};

const refundAmountOf = (request) => (request.type === 'return' ? Number(request.refundAmount) || 0 : Number(request.bankRefund) || 0);

const exchangeSnapshot = (request, toStatus) => {
  const owes = toMoney(request.customerPays) > 0 && request.exchangePaymentStatus !== 'paid';
  if (toStatus === 'Exchange Completed') return { status: 'COMPLETED', paymentStatus: 'PAID', delivered: true };
  if (toStatus === 'Exchange Shipped') return { status: 'SHIPPED', paymentStatus: owes ? 'PENDING' : 'PAID' };
  if (owes) return { status: 'PENDING_PAYMENT', paymentStatus: 'PENDING' };
  return { status: 'PROCESSING', paymentStatus: 'PAID' };
};

const openExchangeOrder = async (request, order, session, at, toStatus) => {
  if (request.exchangeOrderId || request.type !== 'exchange') return;
  if (!request.replacement?.variantId) throw new AppError(400, 'REPLACEMENT_REQUIRED', 'Choose the replacement before approving');
  const product = request.replacement.productId
    ? await Product.findById(request.replacement.productId).select('title slug').lean()
    : null;
  const listed = toMoney(request.replacement.listedPrice || 0);
  const due = toMoney(Math.max(0, request.customerPays || 0));
  const snap = exchangeSnapshot(request, toStatus);
  const [created] = await Order.create(
    [
      {
        orderNumber: generateOrderNumber(),
        userId: order.userId,
        email: order.email,
        phone: order.phone || '',
        status: snap.status,
        paymentStatus: snap.paymentStatus,
        paymentMethod: due > 0 ? 'cashfree' : 'exchange',
        paidAt: snap.paymentStatus === 'PAID' ? at : null,
        deliveredAt: snap.delivered ? at : null,
        items: [
          {
            variantId: request.replacement.variantId,
            productId: request.replacement.productId,
            sku: request.replacement.sku || '',
            productName: request.replacement.productName || '',
            productTitle: product?.title || '',
            productSlug: product?.slug || '',
            size: request.replacement.size || '',
            colourName: request.replacement.colourName || '',
            unitPrice: request.replacement.listedUnitPrice || 0,
            quantity: request.quantity,
            lineTotal: listed,
            imageUrl: request.replacement.imageUrl || '',
          },
        ],
        currency: order.currency || 'INR',
        subtotal: listed,
        discount: toMoney(Math.max(0, listed - due)),
        shipping: 0,
        tax: 0,
        grandTotal: due,
        shippingAddress: order.shippingAddress,
        billingAddress: order.billingAddress || order.shippingAddress,
        shippingMethodId: order.shippingMethodId || 'standard',
        exchangeFor: order.orderNumber,
        statusReason: `Exchange for ${order.orderNumber}`,
        placedAt: at,
        timeline: [
          {
            status: snap.status,
            note: `Exchange for ${order.orderNumber}. ${request.replacement.productName || 'The replacement'} is a new order.`,
            at,
          },
        ],
      },
    ],
    session ? { session } : undefined,
  );
  request.exchangeOrderId = created._id;
  request.exchangeOrderNumber = created.orderNumber;
};

const syncExchangeOrder = async (request, toStatus, at, session) => {
  if (!request.exchangeOrderId) return;
  const map = {
    'Exchange Processing': { status: 'PROCESSING', paymentStatus: 'PAID', paidAt: at },
    'Exchange Shipped': { status: 'SHIPPED' },
    'Exchange Completed': { status: 'COMPLETED', deliveredAt: at },
    Rejected: { status: 'CANCELLED', cancelledAt: at },
    'Quality Check Failed': { status: 'CANCELLED', cancelledAt: at },
  };
  const patch = map[toStatus];
  if (!patch) return;
  await Order.updateOne(
    { _id: request.exchangeOrderId },
    { $set: patch, $push: { timeline: { status: patch.status, note: `Exchange · ${toStatus}`, at } } },
    session ? { session } : undefined,
  );
};

const releaseReplacement = async (request, session, adminId) => {
  if (!request.stockReserved || request.stockDispatched || !request.replacement?.variantId) return;
  await adjustOnce({
    variantId: request.replacement.variantId,
    delta: request.quantity,
    reason: 'exchange_release',
    orderId: request.orderId,
    requestId: request._id,
    adminId,
    session,
  });
  request.stockReserved = false;
};

export const transitionAftercare = async (orderId, requestId, adminId, { toStatus, note, reference } = {}) => {
  const reason = String(note || '').trim().slice(0, 500);
  const ref = String(reference || '').trim().slice(0, 80);
  if (toStatus === 'Rejected' && reason.length < 3) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter the rejection reason');
  }

  const saved = await withTransaction(async (session) => {
    let query = AftercareRequest.findOne({ _id: requestId, orderId });
    if (session) query = query.session(session);
    const request = await query;
    if (!request) throw new AppError(404, 'NOT_FOUND', 'Request not found');
    if (!nextStatuses(request).includes(toStatus)) {
      throw new AppError(400, 'INVALID_TRANSITION', `This request cannot move to ${toStatus}`);
    }
    let orderQuery = Order.findById(request.orderId);
    if (session) orderQuery = orderQuery.session(session);
    const order = await orderQuery;
    if (!order) throw new AppError(404, 'NOT_FOUND', 'Order not found');

    const at = new Date();
    if (toStatus === 'Approved' && request.type === 'exchange') {
      await adjustOnce({
        variantId: request.replacement.variantId,
        delta: -request.quantity,
        reason: 'exchange_reserve',
        orderId: request.orderId,
        requestId: request._id,
        adminId,
        session,
      });
      request.stockReserved = true;
      await openExchangeOrder(request, order, session, at, toStatus);
    }
    if (toStatus === 'Rejected' || toStatus === 'Quality Check Failed') {
      await releaseReplacement(request, session, adminId);
    }
    if (toStatus === 'Rejected') request.blocking = false;
    if (toStatus === 'Quality Check Failed') {
      await adjustOnce({
        variantId: request.variantId,
        delta: 0,
        reason: 'return_unsellable',
        orderId: request.orderId,
        requestId: request._id,
        adminId,
        session,
      });
    }
    if (toStatus === 'Quality Check Passed') {
      await adjustOnce({
        variantId: request.variantId,
        delta: request.quantity,
        reason: 'return_restock',
        orderId: request.orderId,
        requestId: request._id,
        adminId,
        session,
      });
      request.stockRestocked = true;
    }
    if (toStatus === 'Exchange Payment Pending') {
      request.paymentDueAt = new Date(Date.now() + PAYMENT_HOLD_MS);
    }

    const payout = refundAmountOf(request);
    if (toStatus === 'Refund Processing') {
      if (payout <= 0) throw new AppError(400, 'REVIEW_REQUIRED', 'This refund needs a manual review before it can be processed');
      await RefundTransaction.findOneAndUpdate(
        { requestId: request._id },
        {
          $setOnInsert: {
            requestId: request._id,
            orderId: request.orderId,
            userId: request.userId,
            amount: payout,
            method: 'bank',
            status: 'processing',
            accountLast4: request.bank?.last4 || '',
            adminId: adminId || null,
          },
        },
        { upsert: true, new: true, ...(session ? { session } : {}) },
      );
      request.refundStatus = 'processing';
    }
    if (toStatus === 'Refund Completed') {
      // shortcut: the transfer itself is manual. This records it once. Upgrade when a bank payout API is connected.
      if (payout > 0 && ref.length < 4) throw new AppError(400, 'VALIDATION_ERROR', 'Enter the bank transfer reference');
      let refundQuery = RefundTransaction.findOne({ requestId: request._id });
      if (session) refundQuery = refundQuery.session(session);
      const existing = await refundQuery;
      if (existing?.status === 'completed') throw new AppError(409, 'ALREADY_REFUNDED', 'This refund is already recorded');
      const referenceValue = payout > 0 ? ref : 'NO_PAYOUT';
      await RefundTransaction.findOneAndUpdate(
        { requestId: request._id, status: { $ne: 'completed' } },
        {
          $set: {
            status: 'completed',
            reference: referenceValue,
            amount: payout,
            completedAt: new Date(),
            adminId: adminId || null,
            accountLast4: request.bank?.last4 || '',
          },
          $setOnInsert: {
            requestId: request._id,
            orderId: request.orderId,
            userId: request.userId,
            method: 'bank',
          },
        },
        { upsert: true, ...(session ? { session } : {}) },
      );
      request.refundStatus = 'completed';
      request.refundReference = referenceValue;
    }
    if (toStatus === 'Exchange Shipped') {
      if (request.customerPays > 0 && request.exchangePaymentStatus !== 'paid') {
        throw new AppError(400, 'PAYMENT_REQUIRED', 'The Cashfree difference has not been confirmed');
      }
      if (request.bankRefund > 0 && request.refundStatus !== 'completed') {
        throw new AppError(400, 'REFUND_REQUIRED', 'Complete the bank refund before dispatch');
      }
      request.stockDispatched = true;
      request.stockReserved = false;
    }

    if (toStatus !== 'Approved') await syncExchangeOrder(request, toStatus, at, session);
    request.status = toStatus;
    request.history.push({ status: toStatus, note: reason, at, by: adminId || null });
    await request.save(session ? { session } : undefined);
    const orderNote = request.exchangeOrderNumber && toStatus === 'Approved'
      ? `New order ${request.exchangeOrderNumber}`
      : '';
    order.timeline.push({
      status: toStatus,
      note: `${request.type === 'return' ? 'Return' : 'Exchange'} · ${toStatus}${orderNote ? ` · ${orderNote}` : ''}${reason ? ` — ${reason}` : ''}`,
      at,
    });
    await order.save(session ? { session } : undefined);
    return request.toObject();
  });

  if (adminId) {
    await writeAudit({
      adminId,
      action: 'aftercare.transition',
      entityType: 'AftercareRequest',
      entityId: String(requestId),
      meta: { toStatus, orderId: String(orderId) },
    });
  }
  if (
    [
      'Approved',
      'Quality Check Passed',
      'Quality Check Failed',
      'Rejected',
      'Refund Completed',
      'Exchange Payment Pending',
      'Exchange Shipped',
      'Exchange Completed',
    ].includes(toStatus)
  ) {
    const order = await Order.findById(saved.orderId);
    let payload = saved;
    if (toStatus === 'Exchange Shipped' && saved.exchangeOrderId) {
      const replacement = await Order.findById(saved.exchangeOrderId).select('trackingNumber carrier').lean();
      if (replacement?.trackingNumber) {
        payload = { ...saved, trackingNumber: replacement.trackingNumber, carrier: replacement.carrier || '' };
      }
    }
    if (order) sendAftercareUpdate(order, payload).catch((err) => console.error('[aftercare] email failed:', err.message));
  }
  return presentAdminRequest(saved);
};

export const revealBank = async (orderId, requestId, adminId) => {
  const request = await AftercareRequest.findOne({ _id: requestId, orderId });
  if (!request?.bank?.accountCipher) throw new AppError(404, 'NOT_FOUND', 'No bank account is stored on this request');
  await writeAudit({
    adminId,
    action: 'aftercare.reveal_bank',
    entityType: 'AftercareRequest',
    entityId: String(requestId),
    meta: { last4: request.bank.last4 },
  });
  return {
    accountHolder: request.bank.holder,
    accountNumber: decryptSecret(request.bank.accountCipher),
    ifsc: request.bank.ifsc,
    upi: request.bank.upi || '',
  };
};

const paidPayment = (payments) =>
  (payments || []).find((row) => ['SUCCESS', 'PAID'].includes(String(row.payment_status || row.paymentStatus || '').toUpperCase()));

export const settleExchangePayment = async (cashfreeOrderId, { payload } = {}) => {
  const request = await AftercareRequest.findOne({ cashfreeOrderId });
  if (!request) return { ignored: true };
  if (request.exchangePaymentStatus === 'paid') return { outcome: 'paid', duplicate: true };

  const [remote, payments] = await Promise.all([
    fetchCashfreeOrder(cashfreeOrderId),
    fetchCashfreePayments(cashfreeOrderId),
  ]);
  const success = paidPayment(payments);
  const paid = String(remote?.order_status || '').toUpperCase() === 'PAID' && Boolean(success);
  if (!paid) {
    const failed =
      ['EXPIRED', 'TERMINATED'].includes(String(remote?.order_status || '').toUpperCase()) ||
      (payments || []).some((row) => ['FAILED', 'USER_DROPPED'].includes(String(row.payment_status || '').toUpperCase()));
    if (failed) {
      await Payment.updateOne({ cashfreeOrderId }, { $set: { status: 'failed', rawWebhook: payload || null } });
      await AftercareRequest.updateOne(
        { _id: request._id, exchangePaymentStatus: { $ne: 'paid' } },
        { $set: { exchangePaymentStatus: 'failed' } },
      );
    }
    return { outcome: failed ? 'failed' : 'pending' };
  }
  if (toMoney(remote.order_amount) !== toMoney(request.customerPays)) {
    throw new AppError(409, 'AMOUNT_MISMATCH', 'Cashfree amount does not match the exchange difference');
  }

  const at = new Date();
  const next = request.status === 'Exchange Payment Pending' ? 'Exchange Processing' : request.status;
  const updated = await AftercareRequest.findOneAndUpdate(
    { _id: request._id, exchangePaymentStatus: { $ne: 'paid' } },
    {
      $set: { exchangePaymentStatus: 'paid', status: next, paidAt: at },
      $push: { history: { status: next, note: 'Cashfree payment confirmed', at } },
    },
    { new: true },
  );
  if (!updated) return { outcome: 'paid', duplicate: true };
  await Payment.updateOne(
    { cashfreeOrderId },
    { $set: { status: 'paid', cashfreePaymentId: success.cf_payment_id ? String(success.cf_payment_id) : '', rawWebhook: payload || null } },
  );
  await Order.updateOne(
    { _id: request.orderId },
    { $push: { timeline: { status: next, note: 'Exchange difference paid through Cashfree', at } } },
  );
  if (request.exchangeOrderId) {
    await Order.updateOne(
      { _id: request.exchangeOrderId },
      {
        $set: { status: 'PROCESSING', paymentStatus: 'PAID', paidAt: at },
        $push: { timeline: { status: 'PROCESSING', note: 'Exchange difference paid through Cashfree', at } },
      },
    );
  }
  return { outcome: 'paid', duplicate: false };
};

export const startExchangePayment = async (userId, orderNumber, requestId) => {
  const order = await ownedOrder(userId, orderNumber);
  const request = await AftercareRequest.findOne({ _id: requestId, orderId: order._id, userId });
  if (!request) throw new AppError(404, 'NOT_FOUND', 'Request not found');
  if (request.type !== 'exchange' || !(request.customerPays > 0)) {
    throw new AppError(400, 'PAYMENT_NOT_REQUIRED', 'This exchange does not need a payment');
  }
  if (request.status !== 'Exchange Payment Pending') {
    throw new AppError(400, 'PAYMENT_NOT_READY', 'Payment opens after the piece is inspected');
  }
  if (request.exchangePaymentStatus === 'paid') throw new AppError(409, 'ALREADY_PAID', 'This difference is already paid');

  if (request.cashfreeOrderId && request.exchangePaymentStatus !== 'failed') {
    try {
      const remote = await fetchCashfreeOrder(request.cashfreeOrderId);
      if (String(remote?.order_status || '').toUpperCase() === 'PAID') {
        await settleExchangePayment(request.cashfreeOrderId);
        return { alreadyPaid: true };
      }
      if (String(remote?.order_status || '').toUpperCase() === 'ACTIVE') {
        const payment = await Payment.findOne({ cashfreeOrderId: request.cashfreeOrderId });
        if (payment?.paymentSessionId) {
          return {
            alreadyPaid: false,
            cashfreeOrderId: request.cashfreeOrderId,
            paymentSessionId: payment.paymentSessionId,
            mode: env.cashfreeEnv === 'production' ? 'production' : 'sandbox',
          };
        }
      }
    } catch (err) {
      console.error('[aftercare] previous payment session was not reusable:', err.message);
    }
  }

  const cashfreeOrderId = request.cashfreeOrderId ? `EX${request._id}R${Date.now().toString(36)}` : `EX${request._id}`;
  const session = await createCashfreeOrder({
    orderId: cashfreeOrderId,
    amount: request.customerPays,
    customerId: `u${userId}`,
    customerPhone: order.phone || order.shippingAddress?.phone,
    customerEmail: order.email,
    customerName: order.shippingAddress?.fullName,
    returnUrl: `${env.clientUrl}/account/orders/${order.orderNumber}?order_id={order_id}`,
  });
  await Payment.create({
    orderId: order._id,
    provider: 'cashfree',
    kind: 'exchange',
    cashfreeOrderId,
    paymentSessionId: session.paymentSessionId,
    amount: request.customerPays,
    currency: 'INR',
    status: 'created',
    idempotencyKey: `exchange:${request._id}:${cashfreeOrderId}`,
  });
  request.cashfreeOrderId = cashfreeOrderId;
  request.exchangePaymentStatus = 'created';
  await request.save();
  return { alreadyPaid: false, cashfreeOrderId, paymentSessionId: session.paymentSessionId, mode: session.mode };
};

export const confirmExchangePayment = async (userId, orderNumber, cashfreeOrderId) => {
  const order = await ownedOrder(userId, orderNumber);
  const request = await AftercareRequest.findOne({ cashfreeOrderId, orderId: order._id, userId });
  if (!request) throw new AppError(404, 'NOT_FOUND', 'Payment not found on this order');
  return settleExchangePayment(cashfreeOrderId);
};

export const expireUnpaidExchanges = async () => {
  const due = await AftercareRequest.find({
    status: 'Exchange Payment Pending',
    exchangePaymentStatus: { $ne: 'paid' },
    paymentDueAt: { $lt: new Date() },
  });
  for (const row of due) {
    try {
      await transitionAftercare(row.orderId, row._id, null, {
        toStatus: 'Rejected',
        note: 'The exchange payment window expired. The replacement hold was released.',
      });
    } catch (err) {
      console.error('[aftercare] expire failed:', err.message);
    }
  }
};
