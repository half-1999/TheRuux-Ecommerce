/**
 * Public courier pages. Used only when the order already has a tracking number
 * and the saved carrier name matches one of these trackers.
 * Anything else stays on the customer's own order page.
 */
const PUBLIC_TRACKERS = [
  [/delhivery/i, (number) => `https://www.delhivery.com/track/package/${encodeURIComponent(number)}`],
  [/shiprocket/i, (number) => `https://shiprocket.co/tracking/${encodeURIComponent(number)}`],
];

export const trackingTarget = (order) => {
  const number = String(order?.trackingNumber || '').trim();
  const carrier = String(order?.carrier || '').trim();
  const orderPath = order?.orderNumber ? `/account/orders/${encodeURIComponent(order.orderNumber)}` : '/account/orders';
  const match = number ? PUBLIC_TRACKERS.find(([pattern]) => pattern.test(carrier)) : null;
  if (!match) return { carrier, number, url: '', external: false, orderPath };
  return { carrier, number, url: match[1](number), external: true, orderPath };
};
