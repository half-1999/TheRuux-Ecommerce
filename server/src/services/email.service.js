import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { env } from '../config/env.js';
import { recordLog } from '../utils/live-log.js';
import { EmailLog } from '../models/EmailLog.js';
import { loadChrome } from './email.layout.js';
import {
  aftercareEmail,
  aftercareUpdateEmail,
  cancelledEmail,
  contactAckEmail,
  contactReplyEmail,
  celebrationEmail,
  deliveredEmail,
  passwordResetEmail,
  newsletterWelcomeEmail,
  orderConfirmationEmail,
  refundedEmail,
  shippedEmail,
  welcomeEmail,
} from './email.templates.js';

let transporter;
let resend;

const getTransporter = () => {
  if (transporter) return transporter;
  if (!env.smtp.host) return null;
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  return transporter;
};

const getResend = () => {
  if (resend) return resend;
  if (!env.resendApiKey) return null;
  resend = new Resend(env.resendApiKey);
  return resend;
};

const remember = async (entry) => {
  try {
    const doc = entry.idempotencyKey
      ? await EmailLog.findOneAndUpdate({ idempotencyKey: entry.idempotencyKey }, { $set: entry }, { upsert: true, new: true })
      : await EmailLog.create(entry);
    return doc;
  } catch (err) {
    if (err?.code === 11000) return EmailLog.findOne({ idempotencyKey: entry.idempotencyKey });
    console.error('[email] log failed:', err.message);
    return null;
  }
};

const logoFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../client/public/brand/logo.png');

const readLogo = async () => {
  try {
    const bytes = await readFile(logoFile);
    return bytes.length ? bytes : null;
  } catch {
    return null;
  }
};

const fetchImage = async (url) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const type = String(response.headers.get('content-type') || '').split(';')[0];
    if (!type.startsWith('image/')) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 1_500_000) return null;
    const ext = type.includes('png') ? 'png' : type.includes('gif') ? 'gif' : 'jpg';
    return { bytes, type, ext };
  } catch {
    return null;
  }
};

/** Put images inside the message. Mail apps often refuse to load them from a website. */
export const inlineImages = async (html) => {
  const attachments = [];
  let output = html;
  const logo = await readLogo();
  if (logo && output.includes('https://theruux.in/brand/logo.png')) {
    attachments.push({ cid: 'logo', filename: 'logo.png', contentType: 'image/png', content: logo });
    output = output.replaceAll('https://theruux.in/brand/logo.png', 'cid:logo');
  }
  const srcs = [...new Set([...output.matchAll(/src="(https:\/\/[^"]+)"/g)].map((match) => match[1]))];
  let index = 0;
  for (const src of srcs) {
    const image = await fetchImage(src);
    if (!image) continue;
    const cid = `img${index++}`;
    attachments.push({ cid, filename: `${cid}.${image.ext}`, contentType: image.type, content: image.bytes });
    output = output.split(`src="${src}"`).join(`src="cid:${cid}"`);
  }
  return { html: output, attachments };
};

const deliver = async ({ to, subject, html, text }) => {
  const prepared = await inlineImages(html);
  const client = getResend();
  if (client) {
    const result = await client.emails.send({
      from: env.emailFrom,
      to: [to],
      subject,
      html: prepared.html,
      text,
      ...(prepared.attachments.length
        ? {
            attachments: prepared.attachments.map((file) => ({
              filename: file.filename,
              content: file.content.toString('base64'),
              contentType: file.contentType,
              contentId: file.cid,
            })),
          }
        : {}),
    });
    if (result?.error) {
      const message = result.error.message || 'Resend rejected the email';
      return { ok: false, provider: 'resend', error: message };
    }
    return { ok: true, provider: 'resend', id: result?.data?.id || null };
  }

  if (!env.emailEnabled) {
    return { ok: false, provider: '', error: 'RESEND_API_KEY is empty' };
  }

  const smtp = getTransporter();
  if (smtp) {
    const info = await smtp.sendMail({
      from: env.emailFrom,
      to,
      subject,
      html: prepared.html,
      text,
      attachments: prepared.attachments.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
        cid: file.cid,
        contentDisposition: 'inline',
      })),
    });
    return { ok: true, provider: 'smtp', id: info?.messageId || '' };
  }

  return { ok: true, provider: 'fallback', mocked: true, id: '' };
};

export const sendEmail = async ({ to, subject, html, text, type = 'message', orderNumber = '', idempotencyKey = '', store = true }) => {
  if (!to) return { ok: false, error: 'No recipient' };
  if (idempotencyKey) {
    const prior = await EmailLog.findOne({ idempotencyKey, status: 'sent' }).select('_id provider providerId').lean();
    if (prior) return { ok: true, skipped: true, provider: prior.provider, id: prior.providerId || null };
  }

  let result;
  try {
    result = await deliver({ to, subject, html, text });
  } catch (err) {
    result = { ok: false, provider: env.resendApiKey ? 'resend' : 'smtp', error: err.message };
  }

  if (!result.ok) {
    console.error(`[email] failed → ${to} | ${subject} | ${result.error || 'unknown'}`);
    recordLog('system', { level: 'danger', message: `Email failed for ${to}: ${result.error || 'unknown'}` });
  } else if (!result.mocked) {
    console.log(`[email] sent → ${to} | ${subject}`);
  } else {
    console.log(`[email:fallback] → ${to} | ${subject}`);
  }

  await remember({
    to,
    subject,
    type,
    orderNumber: orderNumber || '',
    ...(idempotencyKey ? { idempotencyKey } : {}),
    status: result.ok ? 'sent' : 'failed',
    provider: result.provider || '',
    providerId: result.id || '',
    error: result.error || '',
    html: store ? html : '',
    text: store ? text : '',
  });
  return result;
};

const safeSend = async (fn) => {
  try {
    await loadChrome();
    return await fn();
  } catch (err) {
    console.error('[email] failed:', err.message);
    recordLog('system', { level: 'danger', message: `Email failed: ${err.message}` });
    return { ok: false, error: err.message };
  }
};

export const sendWelcome = ({ name, email }) =>
  safeSend(async () => {
    const tpl = welcomeEmail({ name });
    return sendEmail({ to: email, ...tpl });
  });

export const sendOrderConfirmation = (order) =>
  safeSend(async () => {
    const tpl = orderConfirmationEmail(order);
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'order-confirmed',
      orderNumber: order.orderNumber,
      idempotencyKey: `order-confirmed:${order.orderNumber}`,
    });
  });

export const sendShippedNotice = (order) =>
  safeSend(async () => {
    const tpl = shippedEmail(order);
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'shipped',
      orderNumber: order.orderNumber,
      idempotencyKey: `shipped:${order.orderNumber}`,
    });
  });

export const sendDeliveredNotice = (order) =>
  safeSend(async () => {
    const tpl = deliveredEmail(order);
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'delivered',
      orderNumber: order.orderNumber,
      idempotencyKey: `delivered:${order.orderNumber}`,
    });
  });

export const sendAftercareNotice = (order, request) =>
  safeSend(async () => {
    const tpl = aftercareEmail(order, request);
    const requestId = request?._id || request?.id || order.orderNumber;
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'aftercare-received',
      orderNumber: order.orderNumber,
      idempotencyKey: `aftercare-received:${requestId}`,
    });
  });

export const sendAftercareUpdate = (order, request) =>
  safeSend(async () => {
    const tpl = aftercareUpdateEmail(order, request);
    const requestId = request?._id || request?.id || order.orderNumber;
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'aftercare-update',
      orderNumber: order.orderNumber,
      idempotencyKey: `aftercare:${requestId}:${request?.status || 'updated'}`,
    });
  });

export const sendCancelledNotice = (order) =>
  safeSend(async () => {
    const tpl = cancelledEmail(order);
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'cancelled',
      orderNumber: order.orderNumber,
      idempotencyKey: `cancelled:${order.orderNumber}`,
    });
  });

export const sendRefundedNotice = (order) =>
  safeSend(async () => {
    const tpl = refundedEmail(order);
    return sendEmail({
      to: order.email,
      ...tpl,
      type: 'refunded',
      orderNumber: order.orderNumber,
      idempotencyKey: `refunded:${order.orderNumber}`,
    });
  });

export const sendNewsletterWelcome = (email) =>
  safeSend(async () => {
    const tpl = newsletterWelcomeEmail();
    return sendEmail({ to: email, ...tpl });
  });

export const sendPasswordReset = ({ email, resetUrl }) =>
  safeSend(async () => {
    const tpl = passwordResetEmail({ resetUrl });
    return sendEmail({ to: email, ...tpl, type: 'password-reset', store: false });
  });

export const sendContactAck = ({ name, email, reference }) =>
  safeSend(async () => {
    const tpl = contactAckEmail({ name, reference });
    return sendEmail({ to: email, ...tpl });
  });

export const sendContactReply = ({ name, email, reference, reply }) =>
  safeSend(async () => {
    const tpl = contactReplyEmail({ name, reference, reply });
    return sendEmail({ to: email, ...tpl });
  });

export const sendCelebrationEmail = ({ name, email, kind, code, title }) =>
  safeSend(async () => {
    const tpl = celebrationEmail({ name, kind, code, title });
    return sendEmail({ to: email, ...tpl, type: 'celebration' });
  });

export const listEmailLogs = async ({ q = '', page = 1 } = {}) => {
  const filter = {};
  const term = String(q || '').trim().slice(0, 80);
  if (term) {
    const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ to: rx }, { orderNumber: rx }, { subject: rx }, { type: rx }];
  }
  const size = 25;
  const current = Math.max(1, Number(page) || 1);
  const [items, total] = await Promise.all([
    EmailLog.find(filter).sort({ createdAt: -1 }).skip((current - 1) * size).limit(size).select('-html -text').lean(),
    EmailLog.countDocuments(filter),
  ]);
  return {
    items: items.map((row) => ({
      id: String(row._id),
      to: row.to,
      subject: row.subject,
      type: row.type,
      orderNumber: row.orderNumber || '',
      status: row.status,
      provider: row.provider || '',
      error: row.error || '',
      createdAt: row.createdAt,
    })),
    page: current,
    pageSize: size,
    total,
  };
};

export const emailPreview = async (id) => {
  const row = await EmailLog.findById(id).select('subject html text status type').lean();
  if (!row) return null;
  return { subject: row.subject, html: row.html || '', text: row.text || '', status: row.status, type: row.type };
};

export const retryEmail = async (id) => {
  const row = await EmailLog.findById(id);
  if (!row) return null;
  if (row.status === 'sent') return { ok: false, error: 'This message was already sent.' };
  if (row.type === 'password-reset' || !row.html) {
    return { ok: false, error: 'This message cannot be sent again from the log.' };
  }
  const result = await deliver({ to: row.to, subject: row.subject, html: row.html, text: row.text });
  row.status = result.ok ? 'sent' : 'failed';
  row.provider = result.provider || row.provider;
  row.providerId = result.id || row.providerId;
  row.error = result.error || '';
  await row.save();
  return { ok: result.ok, status: row.status, error: row.error || '' };
};

export const emailSettings = async () => {
  await loadChrome();
  const { supportEmail } = await import('./email.layout.js');
  return {
    from: env.emailFrom,
    support: supportEmail(),
    provider: env.resendApiKey ? 'resend' : env.emailEnabled ? 'smtp' : 'not configured',
    statuses: ['sent', 'failed'],
  };
};

export const sendTestEmail = async (to, template) => {
  await loadChrome();
  const order = {
    orderNumber: 'SAMPLE',
    email: to,
    paymentMethod: 'cod',
    paymentStatus: 'PENDING',
    placedAt: new Date(),
    subtotal: 1890,
    discount: 0,
    shipping: 0,
    grandTotal: 1890,
    items: [{ productName: 'Sample piece', colourName: 'Ivory', size: 'M', quantity: 1, lineTotal: 1890 }],
    shippingAddress: { city: 'Mumbai', state: 'Maharashtra' },
    statusReason: 'Template test. This is not a customer order.',
  };
  const makers = {
    'order-confirmed': () => orderConfirmationEmail(order),
    shipped: () => shippedEmail(order),
    delivered: () => deliveredEmail(order),
    cancelled: () => cancelledEmail(order),
    refunded: () => refundedEmail(order),
    'aftercare-received': () => aftercareEmail(order, { type: 'exchange', reason: 'Template test', createdAt: new Date() }),
    'password-reset': () => passwordResetEmail({ resetUrl: `${env.clientUrl}/auth/reset-password` }),
  };
  const make = makers[template];
  if (!make) return { ok: false, error: 'Unknown template' };
  const tpl = make();
  return sendEmail({
    to,
    subject: `[Test] ${tpl.subject}`,
    html: tpl.html,
    text: `Template test. This is not a customer order.\n\n${tpl.text}`,
    type: 'test',
    orderNumber: 'SAMPLE',
  });
};
