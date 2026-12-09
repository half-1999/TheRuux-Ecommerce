export const RETURNS_BODY = `Return and exchange

A return opens only after the order is marked Delivered. You then have 3 days from that delivery date. An exchange opens on the same delivery date and stays open for 7 days. Each request is for one piece, and it needs a reason and photos.

Items should be unused, with the original tags. We inspect the piece before a refund or a replacement. Sellable stock is updated only after that inspection passes. A damaged or unsellable piece is recorded separately and is not added back for sale.

Return refund

The refund is the amount you paid for that piece after discounts, minus a ₹150 return service charge taken once. Shipping is not refunded with the piece. Example: a piece priced at ₹2,000 that you paid ₹1,800 for is refunded at ₹1,650. If that calculation is zero or less, the request is reviewed by the team before any refund. The refund is paid to the bank account you submit, and only after the return is approved and the piece passes inspection. Sending a request does not refund the order by itself.

Exchange

There is no exchange service charge. The difference uses the listed price of the original piece and the listed price of the replacement, not the discounted amount you paid.

If the replacement is listed higher, you pay the difference online through Cashfree after inspection. Cash on delivery is not available for that payment. The replacement is not dispatched until Cashfree confirms it.

If the replacement is listed lower, the difference is refunded to your bank account. If the listed prices are the same, there is no payment and no refund.

Cancel an order

You can cancel from your account while the order is pending or paid, until it is marked Processing. After Processing, the cancellation is refused.`;

export const PRIVACY_BODY = `TheRuux respects your data.

We collect the name, email, phone, and shipping address you give us so we can create your account, deliver the order, and send the messages in that journey: welcome, order confirmation, shipping, delivery, cancellation, and a return or exchange request.

We store the reason and photos you send for a return or an exchange, the bank account name, account number, IFSC, and optional UPI ID when a refund is due, the time you placed the order, and the time it was delivered. The account number is encrypted. Staff see a masked account unless they open the full number, and that opening is logged. Those details are used to apply the return and exchange windows and to pay a refund. We do not sell this information.

Payment details are processed by Cashfree. We do not store full card numbers. Cash-on-delivery orders record that you chose to pay on arrival.

Cookies and local storage keep your session, bag, and preferences working. You can clear them in your browser.

Questions: use Contact, or the address on your order email.`;

export const TERMS_BODY = `By using TheRuux you agree to shop in good faith: accurate details, respectful use of the site, and acceptance of the product description, price, and stock shown at checkout.

Orders

A cash-on-delivery order is confirmed when you place it. An online order is confirmed when Cashfree reports the payment as paid. We may cancel an order for fraud risk, a pricing error, or stock we cannot supply. If we cancel a paid order, the refund goes to the original payment method.

You may cancel your own order until it is marked Processing. After that, contact us.

Returns and exchanges

A return can be requested for 3 days after the order is marked Delivered. An exchange can be requested for 7 days after that same delivery. Both need a reason and photos of the piece. The piece should be unused and carry its original tags. We inspect it before a refund or a replacement.

A return refund is what you paid for that piece after discounts, minus a ₹150 return service charge taken once, paid to the bank account you provide after inspection. An exchange uses listed prices. If the replacement costs more, the difference is paid through Cashfree and is never collected as cash on delivery. If it costs less, the difference is refunded to your bank account. There is no exchange service charge. One open request per piece.

Product imagery can vary slightly by screen. TheRuux names, graphics, and site design stay with the brand.

Governing law: India.`;

export const ABOUT_BODY = `TheRuux is an Indian streetwear label. The clothes are cut clean, then given a point of view: graphics, denim, embroidery, and the details you notice up close.

We sell from theruux.in. Each piece is listed with its fabric, fit, and size run. What you see on the product page is what we ship.

Questions about an order go through the contact form.`;

export const STORY_BODY = `Udbhav is the collection about beginning again. Graphics, denim construction, embroidery, and experimental detailing, made to be worn, not just looked at.

The rest of the line follows the same idea: a name with a meaning, a cut you can live in, and a finish that holds up.`;

export const SHIPPING_BODY = `We ship across India.

Standard delivery is 3 to 5 business days. Express is 1 to 2 business days. The choice and the charge are shown at checkout before you pay.

Cash on delivery is collected when the order arrives. Online payment is taken by Cashfree, and the order is confirmed only after that payment is verified.

A tracking note is added when the order is marked shipped. Delivery times can move during festivals or if the address needs a correction.`;

export const FAQ_BODY = `Orders

A cash-on-delivery order is placed when you confirm checkout. An online order is placed when Cashfree confirms the payment.

Cancel

You can cancel until the order is marked Processing. After that, write to us through Contact.

Returns

A return opens after the order is marked Delivered, and stays open for 3 days from that date. The request needs a reason and photos. The refund is what you paid for that piece after discounts, minus a ₹150 return service charge taken once, sent to your bank account after inspection.

Exchanges

An exchange stays open for 7 days after delivery. The difference uses listed prices. There is no exchange service charge. A higher price is paid through Cashfree. A lower price is refunded to your bank account. One open request per piece.

Shipping

Standard is 3 to 5 business days inside India. Express is 1 to 2 business days.`;

export const STATIC_PAGES = {
  'about-us': { slug: 'about-us', title: 'About Us', body: ABOUT_BODY },
  'our-story': { slug: 'our-story', title: 'Our Story', body: STORY_BODY },
  'shipping-delivery': { slug: 'shipping-delivery', title: 'Shipping & Delivery', body: SHIPPING_BODY },
  'returns-exchanges': { slug: 'returns-exchanges', title: 'Returns & Exchanges', body: RETURNS_BODY },
  faqs: { slug: 'faqs', title: 'FAQs', body: FAQ_BODY },
  privacy: { slug: 'privacy', title: 'Privacy Policy', body: PRIVACY_BODY },
  terms: { slug: 'terms', title: 'Terms & Conditions', body: TERMS_BODY },
};
