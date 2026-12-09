import { ContactMessage } from '../models/ContactMessage.js';
import { User } from '../models/User.js';
import { Offer } from '../models/Offer.js';
import { CouponRedemption } from '../models/CouponRedemption.js';
import { CelebrationSend } from '../models/CelebrationSend.js';
import { Settings } from '../models/Settings.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { AppError } from '../utils/errors.js';
import { formatMoney, toMoney } from '../utils/money.js';
import { writeAudit } from '../middleware/audit.js';
import { eligibleSubtotal, quoteDiscount } from './offer-math.js';

const CATEGORIES = ['order', 'product', 'size', 'shipping', 'returns', 'payment', 'general', 'other'];
const RESERVE_MS = 2 * 60 * 60 * 1000;

const istDate = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

const monthDay = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(5) : '');

const daysUntil = (iso, today = istDate()) => {
  const key = monthDay(iso);
  if (!key) return null;
  const [year, month, day] = today.split('-').map(Number);
  const [mm, dd] = key.split('-').map(Number);
  let nextYear = year;
  const todayIndex = month * 100 + day;
  if (mm * 100 + dd < todayIndex) nextYear += 1;
  const next = Date.parse(`${nextYear}-${key}T00:00:00+05:30`);
  const start = Date.parse(`${today}T00:00:00+05:30`);
  return Math.round((next - start) / 86400000);
};

const pageParams = (query, fallback = 25) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(query.pageSize) || fallback, 1), 100);
  return { page, pageSize, skip: (page - 1) * pageSize };
};

const idOf = (doc) => doc?._id?.toString?.() || null;

const storeSettings = async () => Settings.findOne({ key: 'store' }).lean();

export const publicContactInfo = async () => {
  const settings = await storeSettings();
  return {
    phone: settings?.storePhone || '',
    email: settings?.supportEmail || '',
    address: settings?.storeAddress || '',
    hours: settings?.storeHours || '',
    responseTime: settings?.responseTime || '',
    instagramUrl: settings?.instagramUrl || '',
  };
};

const referenceFor = () => `CQ-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export const submitContact = async (body, user) => {
  const email = String(body.email || '').toLowerCase().trim();
  const subject = String(body.subject || '').trim();
  const message = String(body.message || '').trim();
  const since = new Date(Date.now() - 2 * 60 * 1000);
  const duplicate = await ContactMessage.findOne({ email, subject, message, createdAt: { $gte: since } });
  if (duplicate) return { reference: duplicate.reference, duplicate: true };

  const category = CATEGORIES.includes(body.category) ? body.category : 'general';
  let reference = referenceFor();
  let saved;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      saved = await ContactMessage.create({
        reference,
        name: String(body.name || '').trim(),
        email,
        phone: String(body.phone || '').trim(),
        category,
        orderNumber: String(body.orderNumber || '').trim(),
        subject,
        message,
        userId: user?._id || null,
        status: 'new',
        history: [{ status: 'new', note: 'Submitted', byName: String(body.name || '').trim() }],
      });
      break;
    } catch (err) {
      if (err?.code !== 11000) throw err;
      reference = referenceFor();
    }
  }
  const { sendContactAck } = await import('./email.service.js');
  sendContactAck({ name: saved.name, email: saved.email, reference: saved.reference }).catch((err) =>
    console.error('[contact] ack email failed:', err.message),
  );
  return { reference: saved.reference, duplicate: false };
};

const queryFilter = (query) => {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(`${query.to}T23:59:59.999+05:30`);
  }
  if (query.q) {
    const rx = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { reference: rx }];
  }
  return filter;
};

const presentQuery = (row, order) => ({
  id: idOf(row),
  reference: row.reference || '',
  name: row.name,
  email: row.email,
  phone: row.phone || '',
  category: row.category || 'general',
  orderNumber: row.orderNumber || '',
  orderId: order ? idOf(order) : null,
  subject: row.subject || '',
  message: row.message,
  status: row.status,
  assignedTo: row.assignedTo ? String(row.assignedTo) : '',
  assignedName: row.assignedName || '',
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  notes: row.notes || [],
  replies: row.replies || [],
  history: row.history || [],
});

export const listQueries = async (query) => {
  const { page, pageSize, skip } = pageParams(query);
  const filter = queryFilter(query);
  const sort = query.sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  const [items, total, counts] = await Promise.all([
    ContactMessage.find(filter).sort(sort).skip(skip).limit(pageSize).lean(),
    ContactMessage.countDocuments(filter),
    ContactMessage.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const byStatus = Object.fromEntries(counts.map((row) => [row._id, row.count]));
  const totalAll = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  return {
    items: items.map((row) => presentQuery(row)),
    page,
    pageSize,
    total,
    summary: {
      total: totalAll,
      new: byStatus.new || 0,
      inProgress: byStatus.in_progress || 0,
      pending: byStatus.waiting || 0,
      resolved: byStatus.resolved || 0,
    },
  };
};

export const getQuery = async (id) => {
  const row = await ContactMessage.findById(id).lean();
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Query not found');
  const order = row.orderNumber ? await Order.findOne({ orderNumber: row.orderNumber }).select('_id orderNumber status grandTotal').lean() : null;
  return presentQuery(row, order);
};

const pushHistory = (row, status, note, byName) => {
  row.history.push({ status, note, byName, at: new Date() });
};

export const updateQuery = async (id, body, admin) => {
  const row = await ContactMessage.findById(id);
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Query not found');
  const byName = admin.name || admin.email;
  if (body.status && body.status !== row.status) {
    row.status = body.status;
    pushHistory(row, body.status, 'Status updated', byName);
  }
  if (body.assignedTo !== undefined) {
    const next = body.assignedTo || null;
    const current = row.assignedTo ? String(row.assignedTo) : null;
    if (next !== current) {
      if (!next) {
        row.assignedTo = null;
        row.assignedName = '';
        pushHistory(row, row.status, 'Unassigned', byName);
      } else {
        const staff = await User.findOne({ _id: next, role: 'admin', status: 'active' }).select('name email');
        if (!staff) throw new AppError(400, 'VALIDATION_ERROR', 'Choose an active admin.');
        row.assignedTo = staff._id;
        row.assignedName = staff.name || staff.email;
        pushHistory(row, row.status, `Assigned to ${row.assignedName}`, byName);
      }
    }
  }
  if (body.note) {
    row.notes.push({ body: body.note, authorId: admin._id, authorName: byName, at: new Date() });
    pushHistory(row, row.status, 'Internal note added', byName);
  }
  if (body.reply) {
    row.replies.push({ body: body.reply, authorId: admin._id, authorName: byName, at: new Date() });
    if (row.status === 'new') row.status = 'waiting';
    pushHistory(row, row.status, 'Reply sent', byName);
    const { sendContactReply } = await import('./email.service.js');
    sendContactReply({ name: row.name, email: row.email, reference: row.reference, reply: body.reply }).catch((err) =>
      console.error('[contact] reply email failed:', err.message),
    );
  }
  await row.save();
  await writeAudit({ adminId: admin._id, action: 'update', entityType: 'contact_query', entityId: id });
  return getQuery(id);
};

export const deleteQuery = async (id, admin) => {
  const row = await ContactMessage.findByIdAndDelete(id);
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Query not found');
  await writeAudit({ adminId: admin._id, action: 'delete', entityType: 'contact_query', entityId: id });
  return { ok: true };
};

export const listStaff = async () => {
  const rows = await User.find({ role: 'admin', status: 'active' }).select('name email').sort({ name: 1 }).lean();
  return { items: rows.map((row) => ({ id: idOf(row), name: row.name, email: row.email })) };
};

const celebrationRows = (user, sends) => {
  const kinds = [
    ['birthday', user.dateOfBirth],
    ['anniversary', user.weddingAnniversary],
  ];
  return kinds
    .filter(([, iso]) => monthDay(iso))
    .map(([kind, iso]) => {
      const history = sends.filter((send) => String(send.userId) === String(user._id) && send.kind === kind);
      return {
        userId: idOf(user),
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        birthday: user.dateOfBirth || '',
        anniversary: user.weddingAnniversary || '',
        marketingConsent: Boolean(user.marketingConsent),
        kind,
        nextDate: monthDay(iso),
        daysRemaining: daysUntil(iso),
        sent: history.length,
        lastSentAt: history.sort((a, b) => b.year - a.year)[0]?.sentAt || null,
      };
    });
};

export const listCelebrations = async (query) => {
  const filter = { role: 'customer', $or: [{ dateOfBirth: { $nin: [null, ''] } }, { weddingAnniversary: { $nin: [null, ''] } }] };
  if (query.q) {
    const rx = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [{ $or: filter.$or }, { $or: [{ name: rx }, { email: rx }] }];
    delete filter.$or;
  }
  const users = await User.find(filter).select('name email phone dateOfBirth weddingAnniversary marketingConsent').lean();
  const sends = users.length
    ? await CelebrationSend.find({ userId: { $in: users.map((user) => user._id) } }).lean()
    : [];
  let rows = users.flatMap((user) => celebrationRows(user, sends));
  if (query.kind) rows = rows.filter((row) => row.kind === query.kind);
  const range = query.range || 'upcoming';
  if (range === 'today') rows = rows.filter((row) => row.daysRemaining === 0);
  else if (range === 'week') rows = rows.filter((row) => row.daysRemaining <= 7);
  else if (range === 'month') rows = rows.filter((row) => row.daysRemaining <= 31);
  else rows = rows.filter((row) => row.daysRemaining <= 366);
  rows.sort((a, b) => a.daysRemaining - b.daysRemaining);
  const { page, pageSize, skip } = pageParams(query);
  const settings = await storeSettings();
  return {
    items: rows.slice(skip, skip + pageSize),
    page,
    pageSize,
    total: rows.length,
    automation: {
      birthdayEmails: Boolean(settings?.birthdayEmails),
      anniversaryEmails: Boolean(settings?.anniversaryEmails),
    },
  };
};

export const setCelebrationAutomation = async (body, admin) => {
  await Settings.findOneAndUpdate(
    { key: 'store' },
    { $set: { birthdayEmails: Boolean(body.birthdayEmails), anniversaryEmails: Boolean(body.anniversaryEmails) } },
    { upsert: true },
  );
  await writeAudit({ adminId: admin._id, action: 'update', entityType: 'celebration_automation', entityId: 'store' });
  return { birthdayEmails: Boolean(body.birthdayEmails), anniversaryEmails: Boolean(body.anniversaryEmails) };
};

const offerForKind = async (kind) => {
  const campaign = kind === 'birthday' ? 'birthday' : 'anniversary';
  return Offer.findOne({ status: 'active', $or: [{ campaign }, { audience: campaign }] }).sort({ updatedAt: -1 }).lean();
};

const sendGreeting = async (user, kind, year) => {
  if (!user.marketingConsent) return { skipped: 'consent' };
  const existing = await CelebrationSend.findOne({ userId: user._id, kind, year });
  if (existing) return { skipped: 'sent' };
  const offer = await offerForKind(kind);
  try {
    await CelebrationSend.create({ userId: user._id, kind, year, offerCode: offer?.code || '' });
  } catch (err) {
    if (err?.code === 11000) return { skipped: 'sent' };
    throw err;
  }
  const { sendCelebrationEmail } = await import('./email.service.js');
  sendCelebrationEmail({
    name: user.name,
    email: user.email,
    kind,
    code: offer?.code || '',
    title: offer?.title || '',
  }).catch((err) => console.error('[celebration] email failed:', err.message));
  return { sent: true };
};

export const greetCustomer = async (userId, kind, admin) => {
  const user = await User.findOne({ _id: userId, role: 'customer' });
  if (!user) throw new AppError(404, 'NOT_FOUND', 'Customer not found');
  const iso = kind === 'birthday' ? user.dateOfBirth : user.weddingAnniversary;
  if (!monthDay(iso)) throw new AppError(400, 'VALIDATION_ERROR', 'That date is not on the account.');
  if (!user.marketingConsent) throw new AppError(400, 'CONSENT_REQUIRED', 'This customer has not opted in to celebration messages.');
  const year = Number(istDate().slice(0, 4));
  const result = await sendGreeting(user, kind, year);
  if (result.skipped === 'sent') throw new AppError(409, 'ALREADY_SENT', 'A greeting was already sent for this celebration year.');
  await writeAudit({ adminId: admin._id, action: 'greet', entityType: 'celebration', entityId: userId, meta: { kind, year } });
  return { ok: true };
};

export const runDueCelebrations = async () => {
  const settings = await storeSettings();
  const today = istDate();
  const year = Number(today.slice(0, 4));
  const key = today.slice(5);
  const kinds = [];
  if (settings?.birthdayEmails) kinds.push('birthday');
  if (settings?.anniversaryEmails) kinds.push('anniversary');
  await CouponRedemption.find({ status: 'reserved', createdAt: { $lt: new Date(Date.now() - RESERVE_MS) } }).then(async (rows) => {
    for (const row of rows) await releaseCoupon(row.orderNumber);
  });
  if (!kinds.length) return { sent: 0 };
  const users = await User.find({ role: 'customer', marketingConsent: true, status: 'active' })
    .select('name email dateOfBirth weddingAnniversary marketingConsent')
    .lean();
  let sent = 0;
  for (const user of users) {
    for (const kind of kinds) {
      const iso = kind === 'birthday' ? user.dateOfBirth : user.weddingAnniversary;
      if (monthDay(iso) !== key) continue;
      const result = await sendGreeting(user, kind, year);
      if (result.sent) sent += 1;
    }
  }
  return { sent };
};

let sweepTimer = null;
export const startEngagementSweep = () => {
  if (sweepTimer) return;
  const tick = () => {
    runDueCelebrations().catch((err) => console.error('[celebration] sweep failed:', err.message));
    import('./aftercare.service.js')
      .then((mod) => mod.expireUnpaidExchanges())
      .catch((err) => console.error('[aftercare] sweep failed:', err.message));
  };
  tick();
  sweepTimer = setInterval(tick, 60 * 60 * 1000);
  sweepTimer.unref?.();
};

const presentOffer = (offer) => ({
  id: idOf(offer),
  name: offer.name,
  title: offer.title,
  description: offer.description || '',
  code: offer.code,
  discountType: offer.discountType,
  value: offer.value,
  minOrder: offer.minOrder,
  maxDiscount: offer.maxDiscount,
  startsAt: offer.startsAt,
  endsAt: offer.endsAt,
  usageLimit: offer.usageLimit,
  perCustomerLimit: offer.perCustomerLimit,
  productIds: (offer.productIds || []).map(String),
  categoryIds: (offer.categoryIds || []).map(String),
  audience: offer.audience,
  campaign: offer.campaign,
  status: offer.status,
  usageCount: offer.usageCount || 0,
  expiringSoon: Boolean(offer.endsAt && offer.endsAt.getTime() - Date.now() < 7 * 86400000 && offer.endsAt > new Date() && offer.status === 'active'),
});

const cleanOffer = (body, existing) => {
  const code = String(body.code ?? existing?.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3,24}$/.test(code)) throw new AppError(400, 'VALIDATION_ERROR', 'Use a code of 3–24 letters or numbers.');
  const discountType = body.discountType || existing?.discountType;
  const value = Number(body.value ?? existing?.value ?? 0);
  if (discountType === 'percent' && (value <= 0 || value > 100)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Percentage must be between 1 and 100.');
  }
  if (discountType === 'fixed' && value <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'Enter a discount amount.');
  const dateOrNull = (value) => (value ? new Date(value) : null);
  return {
    name: String(body.name ?? existing?.name ?? '').trim(),
    title: String(body.title ?? existing?.title ?? '').trim(),
    description: String(body.description ?? existing?.description ?? '').trim(),
    code,
    discountType,
    value: discountType === 'free_shipping' ? 0 : value,
    minOrder: Math.max(0, Number(body.minOrder ?? existing?.minOrder ?? 0) || 0),
    maxDiscount: Math.max(0, Number(body.maxDiscount ?? existing?.maxDiscount ?? 0) || 0),
    startsAt: body.startsAt !== undefined ? dateOrNull(body.startsAt) : existing?.startsAt || null,
    endsAt: body.endsAt !== undefined ? dateOrNull(body.endsAt) : existing?.endsAt || null,
    usageLimit: Math.max(0, Number(body.usageLimit ?? existing?.usageLimit ?? 0) || 0),
    perCustomerLimit: Math.max(0, Number(body.perCustomerLimit ?? existing?.perCustomerLimit ?? 1) || 0),
    productIds: body.productIds ?? existing?.productIds ?? [],
    categoryIds: body.categoryIds ?? existing?.categoryIds ?? [],
    audience: body.audience || existing?.audience || 'all',
    campaign: body.campaign || existing?.campaign || 'custom',
    status: body.status || existing?.status || 'active',
  };
};

export const listOffers = async (query) => {
  const { page, pageSize, skip } = pageParams(query);
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.q) {
    const rx = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { title: rx }, { code: rx }];
  }
  const [items, total] = await Promise.all([
    Offer.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(pageSize).lean(),
    Offer.countDocuments(filter),
  ]);
  return { items: items.map(presentOffer), page, pageSize, total };
};

export const saveOffer = async (body, admin, id) => {
  const existing = id ? await Offer.findById(id) : null;
  if (id && !existing) throw new AppError(404, 'NOT_FOUND', 'Offer not found');
  const next = cleanOffer(body, existing);
  if (!next.name || !next.title) throw new AppError(400, 'VALIDATION_ERROR', 'Name and title are required.');
  const taken = await Offer.findOne({ code: next.code, ...(id ? { _id: { $ne: id } } : {}) }).select('_id');
  if (taken) throw new AppError(409, 'CODE_TAKEN', 'That coupon code is already in use.');
  const offer = id ? Object.assign(existing, next) : new Offer(next);
  if (id) Object.assign(existing, next);
  try {
    await (id ? existing.save() : offer.save());
  } catch (err) {
    if (err?.code === 11000) throw new AppError(409, 'CODE_TAKEN', 'That coupon code is already in use.');
    throw err;
  }
  const saved = id ? existing : offer;
  await writeAudit({ adminId: admin._id, action: id ? 'update' : 'create', entityType: 'offer', entityId: saved._id });
  return presentOffer(saved);
};

export const setOfferStatus = async (id, status, admin) => {
  const offer = await Offer.findByIdAndUpdate(id, { status }, { new: true });
  if (!offer) throw new AppError(404, 'NOT_FOUND', 'Offer not found');
  await writeAudit({ adminId: admin._id, action: status, entityType: 'offer', entityId: id });
  return presentOffer(offer);
};

export const deleteOffer = async (id, admin) => {
  const offer = await Offer.findById(id);
  if (!offer) throw new AppError(404, 'NOT_FOUND', 'Offer not found');
  if (offer.usageCount > 0) throw new AppError(409, 'OFFER_USED', 'Deactivate an offer that has already been used.');
  await offer.deleteOne();
  await writeAudit({ adminId: admin._id, action: 'delete', entityType: 'offer', entityId: id });
  return { ok: true };
};

const loadLines = async (items) => {
  const ids = (items || []).map((item) => item.product?.id || item.productId).filter(Boolean);
  const products = ids.length ? await Product.find({ _id: { $in: ids } }).select('categoryIds').lean() : [];
  const categories = Object.fromEntries(products.map((product) => [String(product._id), (product.categoryIds || []).map(String)]));
  return (items || []).map((item) => {
    const productId = String(item.product?.id || item.productId || '');
    return { productId, categoryIds: categories[productId] || item.categoryIds || [], lineTotal: Number(item.lineTotal) || 0 };
  });
};

const audienceAllows = async (offer, user) => {
  if (!offer.audience || offer.audience === 'all') return { ok: true };
  if (!user) return { ok: false, message: 'Sign in to use this offer.' };
  if ((offer.audience === 'birthday' || offer.audience === 'anniversary') && !user.marketingConsent) {
    return { ok: false, message: 'Turn on celebration messages in account details to use this offer.' };
  }
  if (offer.audience === 'birthday') {
    if (monthDay(user.dateOfBirth) !== istDate().slice(5)) return { ok: false, message: 'This birthday offer is available on your birthday.' };
    return { ok: true, personal: 'Happy birthday. This offer is available today.' };
  }
  if (offer.audience === 'anniversary') {
    if (monthDay(user.weddingAnniversary) !== istDate().slice(5)) {
      return { ok: false, message: 'This anniversary offer is available on your anniversary.' };
    }
    return { ok: true, personal: 'Happy anniversary. This offer is available today.' };
  }
  const placed = await Order.countDocuments({ userId: user._id, status: { $nin: ['CANCELLED', 'FAILED'] } });
  if (offer.audience === 'first_order') {
    return placed === 0 ? { ok: true } : { ok: false, message: 'This offer is for a first order.' };
  }
  const paid = await Order.countDocuments({
    userId: user._id,
    $or: [{ paymentStatus: 'PAID' }, { status: { $in: ['DELIVERED', 'COMPLETED'] } }],
  });
  return paid > 0 ? { ok: true } : { ok: false, message: 'This offer is for customers who have ordered before.' };
};

const explainOffer = async (offer, { user, lines, subtotal, shipping }) => {
  const now = new Date();
  if (offer.status !== 'active') return { ok: false, message: 'This offer is not active.' };
  if (offer.startsAt && offer.startsAt > now) return { ok: false, message: 'This offer has not started.' };
  if (offer.endsAt && offer.endsAt < now) return { ok: false, message: 'This offer has expired.' };
  if (offer.usageLimit > 0 && offer.usageCount >= offer.usageLimit) return { ok: false, message: 'This offer has reached its limit.' };
  if (toMoney(subtotal) < toMoney(offer.minOrder || 0)) {
    return { ok: false, message: `Add ${formatMoney(toMoney(offer.minOrder) - toMoney(subtotal))} more to use this offer.` };
  }
  const audience = await audienceAllows(offer, user);
  if (!audience.ok) return audience;
  if (offer.perCustomerLimit > 0 && user) {
    const used = await CouponRedemption.countDocuments({
      offerId: offer._id,
      userId: user._id,
      status: { $in: ['reserved', 'redeemed'] },
    });
    if (used >= offer.perCustomerLimit) return { ok: false, message: 'You have already used this offer.' };
  }
  const eligible = eligibleSubtotal(offer, lines, subtotal);
  if ((offer.productIds?.length || offer.categoryIds?.length) && eligible <= 0) {
    return { ok: false, message: 'This offer does not apply to the items in your bag.' };
  }
  const priced = quoteDiscount({
    discountType: offer.discountType,
    value: offer.value,
    maxDiscount: offer.maxDiscount,
    subtotal,
    shipping,
    eligibleSubtotal: eligible,
  });
  return { ok: true, offer, personal: audience.personal || '', ...priced };
};

const publicOffer = (result) => ({
  id: idOf(result.offer),
  title: result.offer.title,
  description: result.offer.description || '',
  code: result.offer.code,
  discountType: result.offer.discountType,
  value: result.offer.value,
  endsAt: result.offer.endsAt,
  message: result.personal || result.offer.description || '',
});

export const listCheckoutOffers = async ({ userId, items, subtotal, shipping }) => {
  const user = userId ? await User.findById(userId) : null;
  const lines = await loadLines(items);
  const offers = await Offer.find({ status: 'active' }).sort({ updatedAt: -1 }).lean();
  const applicable = [];
  for (const offer of offers) {
    const result = await explainOffer(offer, { user, lines, subtotal, shipping });
    if (result.ok) applicable.push(publicOffer(result));
  }
  return { offers: applicable };
};

export const quoteCoupon = async ({ userId, code, items, subtotal, shipping }) => {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return null;
  const offer = await Offer.findOne({ code: normalized }).lean();
  if (!offer) throw new AppError(400, 'COUPON_INVALID', 'That coupon code is not recognised.');
  const user = userId ? await User.findById(userId) : null;
  const lines = await loadLines(items);
  const result = await explainOffer(offer, { user, lines, subtotal, shipping });
  if (!result.ok) throw new AppError(400, 'COUPON_INVALID', result.message);
  return result;
};

const opts = (session) => (session ? { session } : {});

export const reserveCoupon = async ({ userId, email, code, items, subtotal, shipping, orderNumber, session }) => {
  const result = await quoteCoupon({ userId, code, items, subtotal, shipping });
  const claimed = await Offer.findOneAndUpdate(
    {
      _id: result.offer._id,
      status: 'active',
      $expr: { $or: [{ $lte: ['$usageLimit', 0] }, { $lt: ['$usageCount', '$usageLimit'] }] },
    },
    { $inc: { usageCount: 1 } },
    { new: true, ...opts(session) },
  );
  if (!claimed) throw new AppError(400, 'COUPON_LIMIT', 'This offer has reached its limit.');
  // shortcut: two checkouts in the same instant can both pass this count. A unique partial index is the upgrade if it shows up.
  if (claimed.perCustomerLimit > 0 && userId) {
    let countQuery = CouponRedemption.countDocuments({
      offerId: claimed._id,
      userId,
      status: { $in: ['reserved', 'redeemed'] },
    });
    if (session) countQuery = countQuery.session(session);
    const used = await countQuery;
    if (used >= claimed.perCustomerLimit) {
      await Offer.updateOne({ _id: claimed._id, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } }, opts(session));
      throw new AppError(400, 'COUPON_LIMIT', 'You have already used this offer.');
    }
  }
  const savings = toMoney(result.discount + result.shippingDiscount);
  try {
    await CouponRedemption.create(
      [
        {
          offerId: claimed._id,
          code: claimed.code,
          userId: userId || null,
          email: email || '',
          orderNumber,
          orderAmount: toMoney(subtotal),
          discount: savings,
          status: 'reserved',
        },
      ],
      opts(session),
    );
  } catch (err) {
    await Offer.updateOne({ _id: claimed._id, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } }, opts(session));
    if (err?.code === 11000) throw new AppError(409, 'COUPON_USED', 'This order already has a coupon.');
    throw err;
  }
  return { ...result, offer: claimed };
};

export const settleCoupon = async (orderNumber, orderId, session) => {
  if (!orderNumber) return;
  await CouponRedemption.updateOne(
    { orderNumber, status: 'reserved' },
    { $set: { status: 'redeemed', orderId: orderId || null, redeemedAt: new Date() } },
    session ? { session } : {},
  );
};

export const releaseCoupon = async (orderNumber) => {
  const row = await CouponRedemption.findOneAndUpdate(
    { orderNumber, status: 'reserved' },
    { $set: { status: 'void' } },
  );
  if (!row) return;
  await Offer.updateOne({ _id: row.offerId, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } });
};

export const listRedemptions = async (query) => {
  const { page, pageSize, skip } = pageParams(query);
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.offerId) filter.offerId = query.offerId;
  if (query.q) {
    const rx = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ code: rx }, { email: rx }, { orderNumber: rx }];
  }
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(`${query.to}T23:59:59.999+05:30`);
  }
  const [items, total] = await Promise.all([
    CouponRedemption.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(),
    CouponRedemption.countDocuments(filter),
  ]);
  const offerIds = [...new Set(items.map((row) => String(row.offerId)))];
  const userIds = [...new Set(items.map((row) => row.userId).filter(Boolean).map(String))];
  const numbers = items.map((row) => row.orderNumber);
  const [offers, users, orders] = await Promise.all([
    Offer.find({ _id: { $in: offerIds } }).select('name').lean(),
    User.find({ _id: { $in: userIds } }).select('name email').lean(),
    Order.find({ orderNumber: { $in: numbers } }).select('orderNumber').lean(),
  ]);
  const offerName = Object.fromEntries(offers.map((offer) => [String(offer._id), offer.name]));
  const userName = Object.fromEntries(users.map((user) => [String(user._id), user]));
  const orderId = Object.fromEntries(orders.map((order) => [order.orderNumber, idOf(order)]));
  return {
    items: items.map((row) => ({
      id: idOf(row),
      code: row.code,
      offerName: offerName[String(row.offerId)] || '',
      customerName: userName[String(row.userId)]?.name || '',
      email: row.email || userName[String(row.userId)]?.email || '',
      orderNumber: row.orderNumber,
      orderId: row.orderId ? String(row.orderId) : orderId[row.orderNumber] || null,
      orderAmount: row.orderAmount,
      discount: row.discount,
      status: row.status,
      redeemedAt: row.redeemedAt || row.createdAt,
    })),
    page,
    pageSize,
    total,
  };
};

export const engagementHome = async () => {
  const today = istDate();
  const [queries, offers, redeemed, recentQueries, recentRedemptions, users] = await Promise.all([
    ContactMessage.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Offer.find({ status: 'active' }).sort({ endsAt: 1 }).limit(5).lean(),
    CouponRedemption.countDocuments({ status: 'redeemed' }),
    ContactMessage.find().sort({ createdAt: -1 }).limit(5).lean(),
    CouponRedemption.find({ status: 'redeemed' }).sort({ redeemedAt: -1 }).limit(5).lean(),
    User.find({ role: 'customer', $or: [{ dateOfBirth: { $nin: [null, ''] } }, { weddingAnniversary: { $nin: [null, ''] } }] })
      .select('name dateOfBirth weddingAnniversary')
      .lean(),
  ]);
  const byStatus = Object.fromEntries(queries.map((row) => [row._id, row.count]));
  const celebrations = users.flatMap((user) => celebrationRows(user, [])).filter((row) => row.daysRemaining <= 30);
  celebrations.sort((a, b) => a.daysRemaining - b.daysRemaining);
  return {
    totalQueries: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
    newQueries: byStatus.new || 0,
    pendingQueries: byStatus.waiting || 0,
    birthdaysToday: celebrations.filter((row) => row.kind === 'birthday' && row.daysRemaining === 0).length,
    upcomingBirthdays: celebrations.filter((row) => row.kind === 'birthday' && row.daysRemaining > 0).length,
    upcomingAnniversaries: celebrations.filter((row) => row.kind === 'anniversary' && row.daysRemaining <= 30).length,
    activeOffers: await Offer.countDocuments({ status: 'active' }),
    couponsRedeemed: redeemed,
    recentQueries: recentQueries.map((row) => presentQuery(row)),
    celebrations: celebrations.slice(0, 5),
    offers: offers.map(presentOffer),
    redemptions: recentRedemptions.map((row) => ({
      id: idOf(row),
      code: row.code,
      email: row.email,
      orderNumber: row.orderNumber,
      discount: row.discount,
      redeemedAt: row.redeemedAt,
    })),
  };
};
