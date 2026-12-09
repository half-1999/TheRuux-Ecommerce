import assert from 'node:assert/strict';
import { eligibleSubtotal, onlinePaymentDiscount, quoteDiscount, splitStoredDiscount } from '../services/offer-math.js';

const capped = quoteDiscount({
  discountType: 'percent',
  value: 10,
  maxDiscount: 50,
  subtotal: 1000,
  shipping: 100,
  eligibleSubtotal: 1000,
});
assert.equal(capped.discount, 50);
assert.equal(capped.grandTotal, 1050);

const cappedByBag = quoteDiscount({
  discountType: 'fixed',
  value: 200,
  subtotal: 150,
  shipping: 0,
  eligibleSubtotal: 150,
});
assert.equal(cappedByBag.discount, 150);
assert.equal(cappedByBag.grandTotal, 0);

const shipping = quoteDiscount({
  discountType: 'free_shipping',
  value: 0,
  subtotal: 800,
  shipping: 199,
  eligibleSubtotal: 800,
});
assert.equal(shipping.shipping, 0);
assert.equal(shipping.shippingDiscount, 199);
assert.equal(shipping.grandTotal, 800);

const lines = [
  { productId: 'a', categoryIds: ['c'], lineTotal: 400 },
  { productId: 'b', categoryIds: [], lineTotal: 100 },
];
assert.equal(eligibleSubtotal({ productIds: ['a'], categoryIds: [] }, lines, 500), 400);
assert.equal(eligibleSubtotal({ productIds: [], categoryIds: ['c'] }, lines, 500), 400);
assert.equal(eligibleSubtotal({ productIds: [], categoryIds: [] }, lines, 500), 500);

assert.equal(onlinePaymentDiscount(1000, 'cashfree'), 50);
assert.equal(onlinePaymentDiscount(1000, 'cod'), 0);
assert.equal(onlinePaymentDiscount(9496, 'cashfree'), 474.8);

const couponThenOnline = toSplit(1000, 100);
const peeled = splitStoredDiscount({
  subtotal: 1000,
  discount: couponThenOnline.stored,
  paymentMethod: 'cashfree',
});
assert.equal(peeled.couponDiscount, 100);
assert.equal(peeled.onlineDiscount, couponThenOnline.online);

const fromRedemption = splitStoredDiscount({
  subtotal: 1000,
  discount: couponThenOnline.stored,
  paymentMethod: 'cashfree',
  couponSavings: 100,
});
assert.equal(fromRedemption.couponDiscount, 100);
assert.equal(fromRedemption.onlineDiscount, couponThenOnline.online);

const freeShip = splitStoredDiscount({
  subtotal: 800,
  discount: onlinePaymentDiscount(800, 'cashfree'),
  paymentMethod: 'cashfree',
  couponSavings: 199,
  freeShipping: true,
});
assert.equal(freeShip.couponDiscount, 0);
assert.equal(freeShip.shippingDiscount, 199);
assert.equal(freeShip.onlineDiscount, 40);

console.log('offer math ok');

function toSplit(subtotal, coupon) {
  const online = onlinePaymentDiscount(subtotal - coupon, 'cashfree');
  return { online, stored: Math.round((coupon + online) * 100) / 100 };
}
