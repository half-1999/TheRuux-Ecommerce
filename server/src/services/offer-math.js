import { toMoney } from '../utils/money.js';

/** 5% off the merchandise total when the customer pays online. Shipping is unchanged. */
export const onlinePaymentDiscount = (goods, paymentMethod) =>
  paymentMethod === 'cashfree' ? toMoney(Math.max(0, Number(goods) || 0) * 0.05) : 0;

/** Pure discount math. Limits, dates, and audience are checked before this runs. */
export const quoteDiscount = ({ discountType, value, maxDiscount = 0, subtotal, shipping, eligibleSubtotal }) => {
  const base = toMoney(subtotal);
  const ship = toMoney(shipping);
  const eligible = toMoney(eligibleSubtotal);
  if (discountType === 'free_shipping') {
    return {
      discount: 0,
      shipping: 0,
      shippingDiscount: ship,
      grandTotal: base,
    };
  }
  let discount = discountType === 'percent' ? toMoney((eligible * Number(value || 0)) / 100) : toMoney(value);
  const cap = toMoney(maxDiscount);
  if (cap > 0 && discount > cap) discount = cap;
  if (discount > eligible) discount = eligible;
  if (discount > base) discount = base;
  return {
    discount,
    shipping: ship,
    shippingDiscount: 0,
    grandTotal: toMoney(base - discount + ship),
  };
};

export const eligibleSubtotal = (offer, lines, subtotal) => {
  const products = new Set((offer.productIds || []).map(String));
  const categories = new Set((offer.categoryIds || []).map(String));
  if (!products.size && !categories.size) return toMoney(subtotal);
  const total = (lines || []).reduce((sum, line) => {
    const productHit = products.size > 0 && products.has(String(line.productId));
    const categoryHit =
      categories.size > 0 && (line.categoryIds || []).some((id) => categories.has(String(id)));
    const hit =
      products.size && categories.size ? productHit || categoryHit : products.size ? productHit : categoryHit;
    return hit ? sum + Number(line.lineTotal || 0) : sum;
  }, 0);
  return toMoney(total);
};
