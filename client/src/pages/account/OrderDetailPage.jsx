import { useEffect, useRef } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CreditCard, MapPin, Package, Truck } from '@phosphor-icons/react';
import { ordersApi } from '../../api/client';
import { formatOrderDate, orderStatusLabel, paymentStatusLabel } from '../../lib/orderStatus';
import { AddressFields, OrderProgress, PaymentBadge, StatusBadge, TimelineRows } from '../../components/account/OrderBits';
import { ItemCare, OrderCare } from '../../components/account/AftercarePanel';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';
const heading = 'flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]';

function rupee(value) {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  const sign = amount < 0 ? '−' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function PriceRow({ label, value, hint, strong = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-6 py-2.5 text-sm ${strong ? 'mt-1 border-t border-[var(--color-border)] pt-3 text-base font-medium' : 'border-b border-[var(--color-border)] last:border-b-0'}`}>
      <span>
        {label}
        {hint ? <span className="mt-0.5 block text-xs font-normal text-[var(--color-text-subtle)]">{hint}</span> : null}
      </span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function sameAddress(a, b) {
  if (!a || !b) return false;
  return ['fullName', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country'].every(
    (key) => (a[key] || '') === (b[key] || ''),
  );
}

export function OrderDetailPage() {
  const { orderNumber } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const confirmedPayment = useRef('');
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['order', orderNumber],
    queryFn: () => ordersApi.get(orderNumber),
  });

  useEffect(() => {
    const cashfreeOrderId = searchParams.get('order_id');
    if (!cashfreeOrderId?.startsWith('EX') || !data || confirmedPayment.current === cashfreeOrderId) return;
    confirmedPayment.current = cashfreeOrderId;
    ordersApi.confirmExchange(orderNumber, { cashfreeOrderId }).then(() => {
      const next = new URLSearchParams(searchParams);
      next.delete('order_id');
      setSearchParams(next, { replace: true });
      refetch();
    }).catch(() => {});
  }, [data, orderNumber, refetch, searchParams, setSearchParams]);

  if (isLoading) return <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>;
  if (error || !data) {
    return (
      <p className="text-sm">
        Order not found. <Link to="/account/orders" className="underline">Back to orders</Link>
      </p>
    );
  }

  const billingDiffers = data.billingAddress && !sameAddress(data.shippingAddress, data.billingAddress);
  const summary = data.summary || {};
  const actions = data.actions || {};
  const collected = summary.collected != null;

  return (
    <div className="space-y-5 pb-8">
      <Link to="/account/orders" className="inline-flex min-h-11 items-center gap-2 text-sm">
        <ArrowLeft size={16} aria-hidden />
        Orders
      </Link>

      <section className={card}>
        <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Order</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold">{data.orderNumber}</h2>
          {data.exchangeFor ? <p className="mt-1 text-sm text-[var(--color-text-muted)]">Exchange for {data.exchangeFor}</p> : null}
          <p className="text-lg font-medium tabular-nums">{rupee(summary.grandTotal || data.grandTotal)}</p>
        </div>
        <dl className="mt-5 grid gap-4 border-t border-[var(--color-border)] pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Order date">{formatOrderDate(data.placedAt)}</Fact>
          <Fact label="Order status"><StatusBadge status={data.status} /></Fact>
          <Fact label="Payment status"><PaymentBadge status={data.paymentStatus} /></Fact>
          <Fact label="Delivery status">{orderStatusLabel(data.status)}</Fact>
        </dl>
        {data.statusReason ? <p className="mt-4 text-sm">{data.statusReason}</p> : null}
      </section>

      <section className={card}>
        <h3 className={heading}>
          <Package size={16} aria-hidden />
          Products
        </h3>
        <ul className="mt-4 divide-y divide-[var(--color-border)]">
          {data.items?.map((item) => (
            <li key={item.id} className="py-5 first:pt-0 last:pb-0">
              <div className="flex gap-4">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt="" className="h-28 w-20 shrink-0 object-cover sm:h-32 sm:w-24" />
                ) : (
                  <div className="h-28 w-20 shrink-0 bg-[var(--color-bg-muted)] sm:h-32 sm:w-24" />
                )}
                <div className="min-w-0 flex-1 text-sm">
                  {item.productSlug ? (
                    <Link to={`/product/${item.productSlug}`} className="font-semibold underline-offset-2 hover:underline">
                      {item.productName}
                    </Link>
                  ) : (
                    <p className="font-semibold">{item.productName}</p>
                  )}
                  {item.productTitle ? <p className="text-[var(--color-text-muted)]">{item.productTitle}</p> : null}
                  <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                    {[item.colourName && `Colour ${item.colourName}`, item.size && `Size ${item.size}`, item.sku && `SKU ${item.sku}`].filter(Boolean).join(' · ')}
                  </p>
                  {item.personalization?.textFront || item.personalization?.textBack ? (
                    <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                      {item.personalization.textFront ? `Front: ${item.personalization.textFront}` : ''}
                      {item.personalization.textFront && item.personalization.textBack ? ' · ' : ''}
                      {item.personalization.textBack ? `Back: ${item.personalization.textBack}` : ''}
                    </p>
                  ) : null}
                  <dl className="mt-3 space-y-1.5 border-t border-[var(--color-border)] pt-3 text-sm">
                    <div className="flex justify-between gap-4"><dt className="text-[var(--color-text-subtle)]">Original price</dt><dd className="tabular-nums">{rupee(item.originalPrice || item.unitPrice)}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-[var(--color-text-subtle)]">Selling price</dt><dd className="tabular-nums">{rupee(item.sellingPrice || item.unitPrice)} × {item.quantity}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-[var(--color-text-subtle)]">Discount on this piece</dt><dd className="tabular-nums">{rupee(item.discountShare || 0)}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-[var(--color-text-subtle)]">Paid for this piece</dt><dd className="tabular-nums font-medium">{rupee(item.paidForGoods || item.lineTotal)}</dd></div>
                  </dl>
                  <ItemCare orderNumber={data.orderNumber} item={item} onDone={() => refetch()} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h3 className={heading}>Price summary</h3>
        <div className="mt-2">
          <PriceRow label="Product subtotal" value={rupee(summary.subtotal)} hint="Original prices on this order, before offers" />
          {summary.couponCode ? (
            <PriceRow label={`Coupon ${summary.couponCode}`} value={`−${rupee(summary.couponDiscount).replace('−', '')}`} hint={summary.couponName || 'Applied to the merchandise'} />
          ) : Number(summary.couponDiscount) ? (
            <PriceRow label="Discount" value={`−${rupee(summary.couponDiscount).replace('−', '')}`} />
          ) : null}
          {Number(summary.onlineDiscount) ? (
            <PriceRow label="Online payment · 5%" value={`−${rupee(summary.onlineDiscount).replace('−', '')}`} hint="Taken off the merchandise after the coupon" />
          ) : null}
          {!summary.couponCode && !Number(summary.couponDiscount) && !Number(summary.onlineDiscount) && Number(summary.discount) ? (
            <PriceRow
              label={data.exchangeFor ? `Covered by ${data.exchangeFor}` : 'Discount'}
              value={`−${rupee(summary.discount).replace('−', '')}`}
            />
          ) : null}
          <PriceRow
            label="Shipping"
            value={rupee(summary.shipping)}
            hint={Number(summary.shippingDiscount) ? `${summary.couponCode || 'Offer'} waived ${rupee(summary.shippingDiscount)}` : data.shippingLabel || ''}
          />
          {Number(summary.tax) ? <PriceRow label="Tax" value={rupee(summary.tax)} /> : (
            <PriceRow label="Tax" value={rupee(0)} hint="Included in the product price" />
          )}
          {Number(summary.codCharge) ? <PriceRow label="Cash on delivery" value={rupee(summary.codCharge)} /> : null}
          {Number(summary.otherCharges) ? <PriceRow label="Other charges" value={rupee(summary.otherCharges)} /> : null}
          <PriceRow label={collected ? 'Total amount paid' : 'Order total'} value={rupee(summary.grandTotal)} strong />
        </div>
      </section>

      <section className={card}>
        <h3 className={heading}>
          <CreditCard size={16} aria-hidden />
          Payment
        </h3>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <Fact label="Method">
            {data.paymentLabel || '—'}
            {data.paymentDetail ? ` · ${data.paymentDetail}` : ''}
          </Fact>
          <Fact label="Status">{paymentStatusLabel(data.paymentStatus)}</Fact>
          <Fact label={collected ? 'Amount collected' : 'Amount due'}>{rupee(collected ? summary.collected : summary.grandTotal)}</Fact>
          <Fact label="Payment date">{data.paidAt ? formatOrderDate(data.paidAt) : collected ? '—' : 'Not collected yet'}</Fact>
          {data.paymentReference ? <Fact label="Reference"><span className="break-all">{data.paymentReference}</span></Fact> : null}
        </dl>
      </section>

      <section className={card}>
        <h3 className={heading}>
          <MapPin size={16} aria-hidden />
          Delivery
        </h3>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Shipping address</p>
            <div className="mt-2 text-sm">
              <AddressFields address={data.shippingAddress} />
            </div>
            {billingDiffers ? (
              <div className="mt-4 border-t border-[var(--color-border)] pt-4">
                <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Billing address</p>
                <div className="mt-2 text-sm"><AddressFields address={data.billingAddress} /></div>
              </div>
            ) : null}
          </div>
          <div className="text-sm">
            <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Method</p>
            <p className="mt-2">
              {data.shippingLabel || '—'}
              {data.shippingEstimate ? ` · ${data.shippingEstimate}` : ''}
            </p>
            {data.carrier || data.trackingNumber ? (
              <p className="mt-2 text-[var(--color-text-muted)]">
                {[data.carrier, data.trackingNumber].filter(Boolean).join(' · ')}
                {data.trackingUrl ? (
                  <>
                    {' · '}
                    <a href={data.trackingUrl} target="_blank" rel="noreferrer" className="underline">
                      Track shipment
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-5 border-t border-[var(--color-border)] pt-4">
          <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Progress</p>
          <div className="mt-3"><OrderProgress order={data} /></div>
        </div>
        {data.timeline?.length ? (
          <div className="mt-5 border-t border-[var(--color-border)] pt-2">
            <TimelineRows entries={data.timeline} />
          </div>
        ) : null}
      </section>

      <section className={card}>
        <h3 className={heading}>
          <Truck size={16} aria-hidden />
          Return and exchange
        </h3>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <Fact label="Return">{actions.sealed ? 'Not available' : actions.canReturn ? 'Open' : actions.returnUntil ? 'Closed' : 'After delivery'}</Fact>
          <Fact label="Return until">{actions.sealed ? 'This order cannot be returned' : actions.returnUntil ? formatOrderDate(actions.returnUntil) : 'Counted from the delivery date'}</Fact>
          <Fact label="Exchange until">{actions.sealed ? 'This order cannot be exchanged' : actions.exchangeUntil ? formatOrderDate(actions.exchangeUntil) : 'Counted from the delivery date'}</Fact>
          <Fact label="Return charge">{actions.sealed ? '—' : `${rupee(data.items?.[0]?.returnCharge || 150)} once per piece`}</Fact>
        </dl>
        {actions.sealed ? (
          <p className="mt-4 text-sm text-[var(--color-text-muted)]">A replacement from an exchange cannot be returned or exchanged.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--color-border)] text-sm">
            {data.items?.map((item) => (
              <li key={item.id} className="flex items-baseline justify-between gap-4 py-2.5">
                <span>{item.productName}</span>
                <span className="shrink-0 tabular-nums">
                  {item.request && item.request.status !== 'Rejected'
                    ? item.request.type === 'exchange'
                      ? `Exchanged · ${item.request.status}`
                      : `Returned · ${item.request.status}`
                    : item.canReturn || item.canExchange
                      ? `Estimated refund ${rupee(item.estimatedRefund)}`
                      : 'Not available'}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs leading-relaxed text-[var(--color-text-subtle)]">
          A refund is the amount paid for that piece after discounts, minus the return charge once. Shipping stays with the order. An exchange still uses the listed prices of the two pieces.
        </p>
      </section>

      {data.aftercare?.type ? (
        <section className={card}>
          <h3 className={heading}>{data.aftercare.type === 'return' ? 'Return' : 'Exchange'}</h3>
          <p className="mt-3 text-sm">{data.aftercare.reason}</p>
          {data.aftercare.requestedAt ? <p className="mt-1 text-xs text-[var(--color-text-subtle)]">Requested {formatOrderDate(data.aftercare.requestedAt)}</p> : null}
        </section>
      ) : null}

      <OrderCare order={data} onDone={() => refetch()} />

      <div className="flex flex-wrap gap-3">
        <Link to="/shop" className="shop-continue inline-flex min-h-11 items-center justify-center border px-4 text-sm font-medium">
          Continue shopping
        </Link>
        <Link to="/contact" className="inline-flex min-h-11 items-center justify-center border border-[var(--color-border)] px-4 text-sm font-medium">
          Contact support
        </Link>
      </div>
    </div>
  );
}
