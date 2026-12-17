import { formatMoney } from '../utils/money.js';
import { buttons, emailImageUrl, esc, heading, layout, links, muted, row, table } from './email.layout.js';
import { trackingTarget } from './tracking.js';

const money = (value) => `₹${formatMoney(value)}`;

const when = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const paymentName = (order) => {
  if (order?.paymentMethod === 'cod') return 'Cash on delivery';
  if (order?.paymentMethod === 'cashfree') return 'Cashfree';
  if (order?.paymentMethod === 'exchange') return 'Exchange';
  return order?.paymentMethod || '—';
};

const addressLine = (order) => {
  const address = order?.shippingAddress || {};
  return [address.fullName, address.line1, address.line2, address.city, address.state, address.postalCode, address.country]
    .filter(Boolean)
    .join(', ');
};

const pieceLine = (item) => {
  const variant = [item.colourName, item.size].filter(Boolean).join(' / ');
  return [item.productName || item.productTitle, variant, item.quantity ? `Qty ${item.quantity}` : '']
    .filter(Boolean)
    .join(' · ');
};

const itemRows = (order) =>
  (order.items || [])
    .map((item) => {
      const src = emailImageUrl(item.imageUrl);
      const image = src
        ? `<img src="${esc(src)}" alt="${esc(item.productName || 'Product')}" width="72" height="96" style="display:block;border:0;width:72px;height:96px;" />`
        : '';
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #E8E6E0;width:64px;vertical-align:top;">${image}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E8E6E0;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#171717;vertical-align:top;">${esc(pieceLine(item))}</td>
        <td style="padding:10px 0;border-bottom:1px solid #E8E6E0;text-align:right;font-family:Helvetica,Arial,sans-serif;font-size:13px;vertical-align:top;">${esc(money(item.lineTotal))}</td>
      </tr>`;
    })
    .join('');

const orderFacts = (order) => {
  const rows = [
    row('Order', esc(order.orderNumber)),
    row('Placed', esc(when(order.placedAt || order.createdAt) || '—')),
    row('Payment', esc(paymentName(order))),
    row('Payment status', esc(order.paymentStatus || '—')),
  ];
  if (order.paymentMethod === 'cod') rows.push(row('Payment method', 'CASH ON DELIVERY'));
  return table(rows.join(''));
};

const totals = (order) => {
  const rows = [row('Subtotal', esc(money(order.subtotal)))];
  if (Number(order.discount)) rows.push(row('Discount', esc(`−${money(order.discount)}`)));
  rows.push(row('Shipping', Number(order.shipping) ? esc(money(order.shipping)) : 'Free'));
  rows.push(row('Total', `<strong>${esc(money(order.grandTotal))}</strong>`));
  return table(rows.join(''));
};

const mail = ({ subject, title, preheader, html, text }) => ({
  subject,
  html: layout({ title, preheader, body: html }),
  text,
});

export const welcomeEmail = ({ name }) =>
  mail({
    subject: 'Welcome · TheRuux',
    title: 'Welcome',
    preheader: 'Your account is ready.',
    html: `${heading('WELCOME.')}${muted(`${esc(name || 'Hello')}, your account is ready.`)}
      ${buttons([{ href: links.shop(), label: 'Shop' }])}`,
    text: `WELCOME.\n${name || 'Hello'}, your account is ready.\n${links.shop()}`,
  });

export const orderConfirmationEmail = (order) => {
  const where = addressLine(order);
  const cod = order.paymentMethod === 'cod';
  return mail({
    subject: `Your TheRuux order is confirmed — ${order.orderNumber}`,
    title: 'Order confirmed',
    preheader: `Order ${order.orderNumber} is confirmed.`,
    html: `${heading('GOOD CHOICE.')}
      ${muted('Thank you for shopping with TheRuux. We’ll handle the rest.')}
      ${orderFacts(order)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;">${itemRows(order)}</table>
      ${totals(order)}
      ${where ? muted(`<span style="color:#777777;">Ships to ${esc(where)}</span>`) : ''}
      ${cod ? muted('Pay with cash when the order arrives.') : ''}
      ${buttons([
        { href: links.order(order.orderNumber), label: 'View order' },
        { href: links.shop(), label: 'Continue shopping' },
      ])}`,
    text: `GOOD CHOICE.\nThank you for shopping with TheRuux.\nOrder ${order.orderNumber}\nPayment: ${paymentName(order)}${cod ? '\nPAYMENT METHOD: CASH ON DELIVERY' : ''}\nTotal ${money(order.grandTotal)}${where ? `\nShips to ${where}` : ''}\n${links.order(order.orderNumber)}`,
  });
};

export const shippedEmail = (order) => {
  const track = trackingTarget(order);
  const href = track.external ? track.url : links.order(order.orderNumber);
  return mail({
    subject: `Your TheRuux order is on its way — ${order.orderNumber}`,
    title: 'Shipped',
    preheader: `Order ${order.orderNumber} has shipped.`,
    html: `${heading("IT'S ON THE MOVE.")}
      ${muted(`Order ${esc(order.orderNumber)} has left us.`)}
      ${table(
        [
          row('Order', esc(order.orderNumber)),
          row('Courier', esc(track.carrier || 'Assigned by the store')),
          row('Tracking number', esc(track.number || 'Not added yet')),
          row('Shipped', esc(when(new Date()) || '—')),
        ].join(''),
      )}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;">${itemRows(order)}</table>
      ${buttons([{ href, label: 'Track your order' }, { href: links.order(order.orderNumber), label: 'View order' }])}`,
    text: `IT'S ON THE MOVE.\nOrder ${order.orderNumber}\nCourier: ${track.carrier || '—'}\nTracking: ${track.number || 'Not added yet'}\n${href}`,
  });
};

export const deliveredEmail = (order) =>
  mail({
    subject: `Your TheRuux order has been delivered — ${order.orderNumber}`,
    title: 'Delivered',
    preheader: `Order ${order.orderNumber} was delivered.`,
    html: `${heading('KNOCK KNOCK.')}
      ${muted('Your order has been marked delivered.')}
      ${table(
        [
          row('Order', esc(order.orderNumber)),
          row('Delivered', esc(when(order.deliveredAt) || when(new Date()))),
        ].join(''),
      )}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;">${itemRows(order)}</table>
      ${muted('If the package did not arrive, write to us and include the order number.')}
      ${buttons([
        { href: links.order(order.orderNumber), label: 'View order' },
        { href: links.contact(), label: 'Contact support' },
      ])}`,
    text: `KNOCK KNOCK.\nOrder ${order.orderNumber} was delivered.\n${links.order(order.orderNumber)}\nSupport: ${links.contact()}`,
  });

const originalPiece = (order, request) => {
  const item = (order?.items || []).find((line) => String(line._id) === String(request?.orderItemId));
  return item || {};
};

const reasonOf = (request) => request?.reason || request?.reasonText || request?.reasonCode || '';

export const aftercareEmail = (order, request = null) => {
  const kind = (request?.type || order.aftercare?.type) === 'exchange' ? 'Exchange' : 'Return';
  const piece = originalPiece(order, request);
  const variant = [piece.colourName, piece.size].filter(Boolean).join(' / ');
  return mail({
    subject: `We've received your ${kind.toLowerCase()} request — ${order.orderNumber}`,
    title: `${kind} received`,
    preheader: `${kind} request for ${order.orderNumber}.`,
    html: `${heading(`${kind.toUpperCase()} RECEIVED.`)}
      ${muted('We have the request. The piece will be inspected, and we will write when that changes.')}
      ${table(
        [
          row('Order', esc(order.orderNumber)),
          row('Request', esc(request?._id || request?.id || '—')),
          row('Piece', esc(piece.productName || 'The piece on this order')),
          row('Variant', esc(variant || '—')),
          row('Reason', esc(reasonOf(request) || order.aftercare?.reason || '—')),
          row('Requested', esc(when(request?.createdAt || order.aftercare?.requestedAt) || when(new Date()))),
        ].join(''),
      )}
      ${buttons([{ href: links.order(order.orderNumber), label: kind === 'Exchange' ? 'View exchange status' : 'View return status' }])}`,
    text: `${kind.toUpperCase()} RECEIVED.\nOrder ${order.orderNumber}\n${reasonOf(request) || order.aftercare?.reason || ''}\n${links.order(order.orderNumber)}`,
  });
};

const updateCopy = (request) => {
  const kind = request?.type === 'exchange' ? 'Exchange' : 'Return';
  const status = request?.status || 'Updated';
  const note = (request?.history || []).slice(-1)[0]?.note || '';
  if (status === 'Rejected') {
    return {
      heading: `${kind.toUpperCase()} REJECTED.`,
      lead: 'This request will not go ahead.',
      next: note || 'The note on the request explains why. You can write to us if you need help.',
    };
  }
  if (status === 'Quality Check Failed') {
    return {
      heading: `${kind.toUpperCase()} · QUALITY CHECK FAILED.`,
      lead: 'The inspection did not pass.',
      next: note || 'The piece will not be refunded or replaced from this request.',
    };
  }
  if (status === 'Quality Check Passed' || status === 'Approved') {
    return {
      heading: `${kind.toUpperCase()} ${status === 'Approved' ? 'APPROVED.' : '· QUALITY CHECK PASSED.'}`,
      lead: 'The request moved forward.',
      next: note || 'We will write again when the next step is done.',
    };
  }
  if (status === 'Exchange Shipped') {
    return {
      heading: 'EXCHANGE · EXCHANGE SHIPPED.',
      lead: 'The replacement has been shipped.',
      next: note || 'The tracking number is on the new order once it is added.',
    };
  }
  if (status === 'Exchange Completed') {
    return {
      heading: 'EXCHANGE · EXCHANGE COMPLETED.',
      lead: 'The exchange is complete.',
      next: note || 'The replacement order is in your account.',
    };
  }
  if (status === 'Refund Completed') {
    return {
      heading: `${kind.toUpperCase()} · REFUND COMPLETED.`,
      lead: 'The refund for this request has been recorded.',
      next: note || 'The reference, when one was entered, is on the order.',
    };
  }
  return {
    heading: `${kind.toUpperCase()} · ${status.toUpperCase()}.`,
    lead: 'Your request was updated.',
    next: note,
  };
};

export const aftercareUpdateEmail = (order, request) => {
  const copy = updateCopy(request);
  const piece = originalPiece(order, request);
  const replacement = request?.replacement?.productName
    ? `${request.replacement.productName}${[request.replacement.colourName, request.replacement.size].filter(Boolean).length ? ` · ${[request.replacement.colourName, request.replacement.size].filter(Boolean).join(' / ')}` : ''}`
    : '';
  const trackOrder = request?.exchangeOrderNumber || order.orderNumber;
  return mail({
    subject: `Your TheRuux ${request?.type === 'exchange' ? 'exchange' : 'return'} request has been updated — ${order.orderNumber}`,
    title: 'Request updated',
    preheader: `${request?.status || 'Updated'} · ${order.orderNumber}`,
    html: `${heading(copy.heading)}
      ${muted(copy.lead)}
      ${table(
        [
          row('Order', esc(order.orderNumber)),
          row('Request', esc(request?._id || request?.id || '—')),
          row('Status', esc(request?.status || '—')),
          row('Piece', esc(piece.productName || '—')),
          replacement ? row('Replacement', esc(replacement)) : '',
          request?.exchangeOrderNumber ? row('New order', esc(request.exchangeOrderNumber)) : '',
          request?.trackingNumber ? row('Tracking number', esc(request.trackingNumber)) : '',
          request?.carrier ? row('Courier', esc(request.carrier)) : '',
          request?.refundReference ? row('Reference', esc(request.refundReference)) : '',
        ]
          .filter(Boolean)
          .join(''),
      )}
      ${copy.next ? muted(esc(copy.next)) : ''}
      ${buttons([
        request?.status === 'Exchange Shipped'
          ? { href: trackingTarget(request).external ? trackingTarget(request).url : links.order(trackOrder), label: 'Track replacement' }
          : null,
        { href: links.order(trackOrder), label: 'View order' },
        { href: links.contact(), label: 'Contact support' },
      ])}`,
    text: `${copy.heading}\nOrder ${order.orderNumber}\n${request?.status || ''}\n${copy.next || ''}\n${links.order(trackOrder)}`,
  });
};

export const cancelledEmail = (order) =>
  mail({
    subject: `Your TheRuux order was cancelled — ${order.orderNumber}`,
    title: 'Order cancelled',
    preheader: `Order ${order.orderNumber} was cancelled.`,
    html: `${heading('ORDER CANCELLED.')}
      ${muted(`Order ${esc(order.orderNumber)} will not be shipped.`)}
      ${order.statusReason ? muted(esc(order.statusReason)) : ''}
      ${buttons([{ href: links.shop(), label: 'Continue shopping' }, { href: links.contact(), label: 'Contact support' }])}`,
    text: `ORDER CANCELLED.\nOrder ${order.orderNumber} will not be shipped.\n${order.statusReason || ''}\n${links.shop()}`,
  });

export const refundedEmail = (order) =>
  mail({
    subject: `Your TheRuux refund is recorded — ${order.orderNumber}`,
    title: 'Refund recorded',
    preheader: `Refund recorded for ${order.orderNumber}.`,
    html: `${heading('REFUND RECORDED.')}
      ${muted('The refund for this order has been recorded. A paid online order is returned through the original payment method.')}
      ${table(
        [
          row('Order', esc(order.orderNumber)),
          row('Amount', esc(money(order.grandTotal))),
          row('Payment', esc(paymentName(order))),
          row('Reference', esc(order.statusReason || 'Recorded on the order')),
        ].join(''),
      )}
      ${buttons([{ href: links.order(order.orderNumber), label: 'View order' }, { href: links.contact(), label: 'Contact support' }])}`,
    text: `REFUND RECORDED.\nOrder ${order.orderNumber}\nAmount ${money(order.grandTotal)}\nPayment ${paymentName(order)}\n${order.statusReason || ''}\n${links.order(order.orderNumber)}`,
  });

export const passwordResetEmail = ({ resetUrl }) =>
  mail({
    subject: 'Reset your TheRuux password',
    title: 'Reset your password',
    preheader: 'This link works for 30 minutes.',
    html: `${heading('Reset your password')}
      ${muted('A password reset was requested for your account. The button works for 30 minutes.')}
      ${buttons([{ href: resetUrl, label: 'Reset password' }])}
      <p style="margin:18px 0 0;font-size:13px;color:#777777;">Or copy this address:<br /><a href="${esc(resetUrl)}" style="color:#171717;word-break:break-all;">${esc(resetUrl)}</a></p>
      <p style="margin:18px 0 0;font-size:13px;color:#777777;">If you did not request this, ignore the email. Your password stays the same.</p>`,
    text: `Reset your TheRuux password.\nThis link works for 30 minutes.\n${resetUrl}\nIf you did not request this, ignore the email.`,
  });

export const newsletterWelcomeEmail = () =>
  mail({
    subject: 'Stay in the loop · TheRuux',
    title: 'Newsletter',
    preheader: 'New drops. No unnecessary emails.',
    html: `${heading('STAY IN THE LOOP.')}${muted('New drops. New stories. No unnecessary emails.')}`,
    text: 'STAY IN THE LOOP.\nNew drops. New stories. No unnecessary emails.',
  });

export const contactAckEmail = ({ name, reference }) =>
  mail({
    subject: 'We got your note · TheRuux',
    title: 'Contact',
    preheader: 'We read every note.',
    html: `${heading(`Thanks, ${name || 'there'}.`)}
      ${muted('We read every note. Someone from TheRuux will reply.')}
      ${reference ? muted(`Your reference is <strong>${esc(reference)}</strong>.`) : ''}`,
    text: `Thanks, ${name}. We read every note.${reference ? ` Reference ${reference}.` : ''}`,
  });

export const contactReplyEmail = ({ name, reference, reply }) =>
  mail({
    subject: `Reply to ${reference || 'your note'} · TheRuux`,
    title: 'Reply',
    preheader: reference ? `Reference ${reference}` : 'A reply from TheRuux',
    html: `${heading(`Hello, ${name || 'there'}.`)}
      <p style="margin:0 0 12px;white-space:pre-wrap;">${esc(reply)}</p>
      ${reference ? muted(`Reference ${esc(reference)}`) : ''}`,
    text: `Hello, ${name}.\n\n${reply}\n\n${reference ? `Reference ${reference}` : ''}`,
  });

export const celebrationEmail = ({ name, kind, code, title }) =>
  mail({
    subject: kind === 'anniversary' ? 'Happy anniversary · TheRuux' : 'Happy birthday · TheRuux',
    title: 'A note from TheRuux',
    preheader: title || 'A note from TheRuux',
    html: `${heading(kind === 'anniversary' ? `Happy anniversary, ${name || ''}.` : `Happy birthday, ${name || ''}.`)}
      ${muted(esc(title || 'A small note from TheRuux.'))}
      ${code ? muted(`Use code <strong>${esc(code)}</strong> at checkout today.`) : ''}
      ${buttons([{ href: links.shop(), label: 'Shop' }])}`,
    text: `${kind === 'anniversary' ? 'Happy anniversary' : 'Happy birthday'}, ${name}.${code ? ` Use code ${code} at checkout today.` : ''}`,
  });
