import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { CheckoutSession } from '../models/CheckoutSession.js';
import { Product } from '../models/Product.js';
import { Variant } from '../models/Variant.js';
import { reserveOrderStock } from './inventory.service.js';
import { Address } from '../models/Address.js';
import { User } from '../models/User.js';
import { Settings } from '../models/Settings.js';
import { AppError } from '../utils/errors.js';
import { formatMoney, toMoney } from '../utils/money.js';
import { generateOrderNumber } from '../utils/orderNumber.js';
import { unitPriceFor, primaryImage } from '../utils/serializers.js';
import { findOrCreateCart, serializeCart, clearCart } from './cart.service.js';
import { createCashfreeOrder } from './cashfree.service.js';
import { sendOrderConfirmation } from './email.service.js';
import { captureException } from '../config/sentry.js';
import { env } from '../config/env.js';
import { getEnabledCommerce, resolveCheckoutMethods } from './commerce-config.service.js';
import { quoteCoupon, reserveCoupon, settleCoupon, releaseCoupon, listCheckoutOffers } from './engagement.service.js';
import { onlinePaymentDiscount } from './offer-math.js';
import { withTransaction } from '../utils/transaction.js';

const shopReturnBase = (originHeader) => {
  let origin = '';
  try {
    origin = new URL(String(originHeader || '')).origin;
  } catch {
    origin = '';
  }
  const live =
    /^https:\/\/(www\.)?theruux\.in$/.test(origin) ||
    /^https:\/\/([a-z0-9-]+\.)?theruuxofficial\.workers\.dev$/.test(origin) ||
    /^https:\/\/the-ruux-ecommerce(?:-[a-z0-9-]+)?\.vercel\.app$/.test(origin);
  if (live) return origin;
  // Production Cashfree must land on the public shop. A localhost return is only for sandbox.
  if (env.cashfreeEnv === 'production' || env.nodeEnv === 'production') return env.siteUrl;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return env.siteUrl;
};

const rememberPhone = async (userId, phone) => {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!userId || digits.length !== 10) return;
  await User.updateOne({ _id: userId, phone: { $ne: digits } }, { $set: { phone: digits } });
};

const snapAddress = (addr) => ({
  fullName: addr.fullName,
  phone: addr.phone,
  line1: addr.line1,
  line2: addr.line2 || '',
  city: addr.city,
  state: addr.state,
  postalCode: addr.postalCode,
  country: addr.country || 'IN',
});

const getShipping = async (shippingMethodId) => {
  const { shippingMethods } = await getEnabledCommerce();
  const match = shippingMethods.find((method) => method.id === shippingMethodId);
  if (match) return toMoney(match.priceInr);
  const settings = await Settings.findOne({ key: 'store' }).lean();
  return toMoney(settings?.shippingStandardInr ?? env.shippingStandardInr);
};

const opts = (session) => (session ? { session } : {});

const priceBuyNow = async (buyNow) => {
  const variant = await Variant.findById(buyNow.variantId);
  const product = await Product.findById(buyNow.productId);
  if (!variant || !product || product.status !== 'active' || !variant.isActive) {
    throw new AppError(400, 'NOT_PURCHASABLE', 'An item is no longer available');
  }
  const quantity = Math.max(1, Number(buyNow.quantity) || 1);
  if (variant.stockQty < quantity) throw new AppError(409, 'OUT_OF_STOCK', `${product.name} is out of stock`);
  const lineTotal = toMoney(unitPriceFor(variant, product) * quantity);
  return {
    items: [{ product: { id: String(product._id), name: product.name }, productId: product._id, lineTotal, quantity, availableStock: variant.stockQty }],
    subtotal: lineTotal,
  };
};

export const previewCheckout = async ({ userId, guestToken, addressId, shippingMethodId, couponCode, buyNow, paymentMethod }) => {
  const priced = buyNow?.variantId ? await priceBuyNow(buyNow) : await (async () => {
    const cart = await findOrCreateCart({ userId, guestToken });
    const serialized = await serializeCart(cart);
    return { items: serialized.items, subtotal: toMoney(serialized.subtotal) };
  })();
  if (!priced.items.length) throw new AppError(400, 'CART_EMPTY', 'Cart is empty');

  for (const item of priced.items) {
    if (item.quantity > item.availableStock) {
      throw new AppError(409, 'OUT_OF_STOCK', `${item.product.name} is out of stock`);
    }
  }

  if (addressId) {
    const addr = await Address.findOne({ _id: addressId, userId });
    if (!addr) throw new AppError(404, 'NOT_FOUND', 'Address not found');
  }

  const subtotal = toMoney(priced.subtotal);
  const shipping = await getShipping(shippingMethodId);
  const tax = 0;
  let discount = 0;
  let shippingDiscount = 0;
  let shippingCharged = shipping;
  let appliedCode = '';
  if (couponCode) {
    const quote = await quoteCoupon({ userId, code: couponCode, items: priced.items, subtotal, shipping });
    discount = quote.discount;
    shippingDiscount = quote.shippingDiscount;
    shippingCharged = quote.shipping;
    appliedCode = quote.offer.code;
  }
  const onlineDiscount = onlinePaymentDiscount(subtotal - discount, paymentMethod);
  const grandTotal = toMoney(subtotal - discount - onlineDiscount + shippingCharged + tax);

  return {
    items: priced.items,
    subtotal: formatMoney(subtotal),
    discount: formatMoney(discount),
    onlineDiscount: formatMoney(onlineDiscount),
    paymentMethod: paymentMethod || '',
    shippingDiscount: formatMoney(shippingDiscount),
    couponCode: appliedCode,
    shipping: formatMoney(shippingCharged),
    tax: formatMoney(tax),
    grandTotal: formatMoney(grandTotal),
    currency: 'INR',
  };
};

export const checkoutOffers = async ({ userId, guestToken, shippingMethodId, buyNow }) => {
  const priced = buyNow?.variantId
    ? await priceBuyNow(buyNow)
    : await (async () => {
        const cart = await findOrCreateCart({ userId, guestToken });
        const serialized = await serializeCart(cart);
        return { items: serialized.items, subtotal: toMoney(serialized.subtotal) };
      })();
  const shipping = await getShipping(shippingMethodId);
  return listCheckoutOffers({ userId, items: priced.items, subtotal: priced.subtotal, shipping });
};

export const createCheckout = async ({
  userId,
  guestToken,
  email,
  phone,
  shippingAddress,
  billingAddress,
  addressId,
  shippingMethodId = 'standard',
  paymentMethod = 'cashfree',
  couponCode,
  buyNow,
  returnOrigin,
}) => {
  const cart = await findOrCreateCart({ userId, guestToken });

  let workingItems = cart.items;
  let ephemeral = false;

  if (buyNow?.variantId) {
    ephemeral = true;
    workingItems = [
      {
        _id: new mongoose.Types.ObjectId(),
        variantId: buyNow.variantId,
        productId: buyNow.productId,
        quantity: buyNow.quantity || 1,
        personalization: buyNow.personalization || null,
      },
    ];
  }

  if (!workingItems.length) throw new AppError(400, 'CART_EMPTY', 'Cart is empty');

  let shipAddr = shippingAddress;
  if (addressId) {
    const addr = await Address.findOne({ _id: addressId, userId });
    if (!addr) throw new AppError(404, 'NOT_FOUND', 'Address not found');
    shipAddr = snapAddress(addr);
  }
  if (!shipAddr?.line1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Shipping address required');
  }
  if (!/^[1-9]\d{5}$/.test(String(shipAddr.postalCode || '').trim())) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter a 6-digit Indian PIN code');
  }

  await rememberPhone(userId, phone || shipAddr.phone);

  const billAddr = billingAddress ? snapAddress(billingAddress) : shipAddr;
  const resolved = await resolveCheckoutMethods({ shippingMethodId, paymentMethod });
  const shipping = toMoney(resolved.shipping.priceInr);
  const isCashfree = resolved.payment.id === 'cashfree';
  if (!isCashfree && resolved.payment.id !== 'cod') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose Cashfree or cash on delivery');
  }

  let heldCoupon = '';
  let result;
  try {
  result = await withTransaction(async (session) => {
    const orderItems = [];
    let subtotal = 0;

    for (const item of workingItems) {
      let vQuery = Variant.findById(item.variantId);
      let pQuery = Product.findById(item.productId);
      if (session) {
        vQuery = vQuery.session(session);
        pQuery = pQuery.session(session);
      }
      const variant = await vQuery;
      const product = await pQuery;

      if (!variant || !product || product.status !== 'active' || !variant.isActive) {
        throw new AppError(400, 'NOT_PURCHASABLE', 'An item is no longer available');
      }
      if (variant.stockQty < item.quantity) {
        throw new AppError(409, 'OUT_OF_STOCK', `${product.name} is out of stock`);
      }

      const unitPrice = unitPriceFor(variant, product);
      const lineTotal = toMoney(unitPrice * item.quantity);
      subtotal = toMoney(subtotal + lineTotal);
      const img = primaryImage(product);

      orderItems.push({
        variantId: variant._id,
        productId: product._id,
        sku: variant.sku,
        productName: product.name,
        productTitle: product.title,
        productSlug: product.slug,
        size: variant.size,
        colourName: variant.colourName,
        unitPrice,
        quantity: item.quantity,
        lineTotal,
        imageUrl: img?.url || '',
        personalization: item.personalization?.textFront
          ? {
              textFront: item.personalization.textFront,
              textBack: item.personalization.textBack || undefined,
            }
          : undefined,
      });
    }

    const orderNumber = generateOrderNumber();
    if (couponCode) heldCoupon = orderNumber;
    let discount = 0;
    let shippingCharged = shipping;
    let couponCodeSaved = '';
    let offerId = null;
    if (couponCode) {
      const reserved = await reserveCoupon({
        userId,
        email,
        code: couponCode,
        items: orderItems,
        subtotal,
        shipping,
        orderNumber,
        session,
      });
      discount = reserved.discount;
      shippingCharged = reserved.shipping;
      couponCodeSaved = reserved.offer.code;
      offerId = reserved.offer._id;
    }
    const onlineDiscount = onlinePaymentDiscount(subtotal - discount, resolved.payment.id);
    const storedDiscount = toMoney(discount + onlineDiscount);
    const grandTotal = toMoney(subtotal - storedDiscount + shippingCharged);
    const address = snapAddress(shipAddr);
    const couponFields = { discount: storedDiscount, couponCode: couponCodeSaved, offerId };

    if (isCashfree) {
      const sessionPayment = await createCashfreeOrder({
        orderId: orderNumber,
        amount: grandTotal,
        customerId: userId ? `u${userId}` : `g${orderNumber}`,
        customerPhone: phone || shipAddr.phone,
        customerEmail: email,
        customerName: shipAddr.fullName,
        returnUrl: `${shopReturnBase(returnOrigin)}/order-confirmation/${orderNumber}?order_id={order_id}`,
      });

      await CheckoutSession.create(
        [
          {
            orderNumber,
            userId: userId || null,
            guestToken: userId ? null : guestToken,
            email,
            phone: phone || shipAddr.phone || '',
            items: orderItems,
            subtotal,
            ...couponFields,
            shipping: shippingCharged,
            tax: 0,
            grandTotal,
            shippingAddress: address,
            billingAddress: billAddr,
            shippingMethodId,
            cartId: ephemeral ? null : cart._id,
            cashfreeOrderId: sessionPayment.orderId,
            paymentSessionId: sessionPayment.paymentSessionId,
            status: 'awaiting',
          },
        ],
        opts(session),
      );

      return {
        orderNumber,
        payment: {
          provider: 'cashfree',
          cashfreeOrderId: sessionPayment.orderId,
          paymentSessionId: sessionPayment.paymentSessionId,
          mode: sessionPayment.mode,
          amount: formatMoney(grandTotal),
          currency: 'INR',
        },
      };
    }

    const [order] = await Order.create(
      [
        {
          orderNumber,
          userId: userId || null,
          guestToken: userId ? null : guestToken,
          email,
          phone: phone || '',
          status: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          items: orderItems,
          subtotal,
          ...couponFields,
          shipping: shippingCharged,
          tax: 0,
          grandTotal,
          shippingAddress: address,
          billingAddress: billAddr,
          shippingMethodId,
          paymentMethod: resolved.payment.id,
          cartId: ephemeral ? null : cart._id,
          timeline: [
            {
              status: 'PENDING_PAYMENT',
              note: 'Cash on delivery. Pay when the order arrives.',
            },
          ],
        },
      ],
      opts(session),
    );

    await reserveOrderStock(order, {
      session,
      reason: 'cod_reserve',
    });
    if (couponCodeSaved) await settleCoupon(order.orderNumber, order._id, session);
    if (!ephemeral && order.cartId) await clearCart(order.cartId, session);
    return {
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      payment: {
        provider: 'cod',
        method: resolved.payment.id,
        label: resolved.payment.label,
        amount: formatMoney(grandTotal),
        currency: 'INR',
      },
    };
  });
  } catch (err) {
    if (heldCoupon) await releaseCoupon(heldCoupon);
    throw err;
  }

  if (result.payment?.provider !== 'cashfree') {
    const order = await Order.findById(result.orderId);
    sendOrderConfirmation(order).catch((err) => {
      console.error('[checkout] confirmation email failed:', err.message);
      captureException(err, { orderId: result.orderId });
    });
  }

  return result;
};

export { clearCart };
