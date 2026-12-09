import { toMoney } from '../utils/money.js';

/** 5% off the merchandise total when the customer pays online. Shipping is unchanged. */
export const onlinePaymentDiscount = (goods, paymentMethod) =>
  paymentMethod === 'cashfree' ? toMoney(Math.max(0, Number(goods) || 0) * 0.05) : 0;

/**
 * Split the stored order discount back into coupon savings and the online 5%.
 * couponSavings is the redemption amount (merchandise, or the shipping amount for free shipping).
 */
export const splitStoredDiscount = ({ subtotal, discount, paymentMethod, couponSavings = null, freeShipping = false }) => {
  const stored = toMoney(discount);
  if (freeShipping) {
    return { couponDiscount: 0, shippingDiscount: toMoney(couponSavings || 0), onlineDiscount: stored };
  }
  if (couponSavings != null) {
    const couponDiscount = toMoney(Math.min(stored, Math.max(0, Number(couponSavings) || 0)));
    return { couponDiscount, shippingDiscount: 0, onlineDiscount: toMoney(Math.max(0, stored - couponDiscount)) };
  }
  if (paymentMethod !== 'cashfree' || stored <= 0) {
    return { couponDiscount: stored, shippingDiscount: 0, onlineDiscount: 0 };
  }
  const sub = toMoney(subtotal);
  const target = stored;
  let lo = 0;
  let hi = Math.round(target * 100);
  let couponDiscount = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = mid / 100;
    const sum = toMoney(candidate + onlinePaymentDiscount(sub - candidate, 'cashfree'));
    if (sum <= target) {
      couponDiscount = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return { couponDiscount, shippingDiscount: 0, onlineDiscount: toMoney(target - couponDiscount) };
};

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
