import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CreditCard, MapPin, Package, Truck } from '@phosphor-icons/react';
import { ordersApi } from '../../api/client';
import { Button } from '../../components/ui';
import { formatInr } from '../../lib/media';
import { formatOrderDate, orderStatusLabel, paymentStatusLabel } from '../../lib/orderStatus';
import { AddressFields, moneyOrFree, OrderProgress, PaymentBadge, StatusBadge } from '../../components/account/OrderBits';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';
const heading = 'flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]';

function sameAddress(a, b) {
  if (!a || !b) return false;
  return ['fullName', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country'].every(
    (key) => (a[key] || '') === (b[key] || ''),
  );
}

function OrderActions({ order, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const actions = order.actions || {};
  const asked = order.aftercare?.type;

  const run = async (fn) => {
    setBusy(true);
    setMessage('');
    try {
      await fn();
      onDone();
    } catch (err) {
      setMessage(err.message || 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  if (asked) {
    return (
      <section className={card}>
        <h3 className={heading}>{asked === 'return' ? 'Return' : 'Exchange'}</h3>
        <p className="mt-3 text-sm">{order.aftercare.reason}</p>
        <p className="mt-1 text-xs text-[var(--color-text-subtle)]">Requested {formatOrderDate(order.aftercare.requestedAt)}</p>
      </section>
    );
  }

  if (!actions.canCancel && !actions.canReturn && !actions.canExchange) return null;

  return (
    <section className={card}>
      <h3 className={heading}>Your order</h3>
      {actions.canCancel ? (
        <div className="mt-4">
          <p className="text-sm text-[var(--color-text-muted)]">
            Still pending. You can cancel until {formatOrderDate(actions.cancelUntil)}.
          </p>
          <Button variant="danger" className="mt-3" disabled={busy} onClick={() => run(() => ordersApi.cancel(order.orderNumber))}>
            Cancel order
          </Button>
        </div>
      ) : null}
      {actions.canReturn || actions.canExchange ? (
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            const kind = event.nativeEvent.submitter?.value;
            if (kind !== 'return' && kind !== 'exchange') return;
            run(() => ordersApi.aftercare(order.orderNumber, { type: kind, reason }));
          }}
        >
          <p className="text-sm text-[var(--color-text-muted)]">
            {actions.canReturn ? `Return until ${formatOrderDate(actions.returnUntil)}. ` : 'The return window has closed. '}
            {actions.canExchange ? `Exchange until ${formatOrderDate(actions.exchangeUntil)}.` : ''}
          </p>
          <label className="mt-4 block text-sm">
            Reason
            <textarea
              required
              minLength={8}
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 w-full resize-none border border-[var(--color-border)] bg-transparent p-3 outline-none focus:border-[var(--color-brand)]"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            {actions.canReturn ? (
              <Button type="submit" value="return" variant="warn" disabled={busy}>
                Request return
              </Button>
            ) : null}
            {actions.canExchange ? (
              <Button type="submit" value="exchange" variant="info" disabled={busy}>
                Request exchange
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
    </section>
  );
}

function MoneyRow({ label, value, strong = false }) {
  return (
    <div className={`flex justify-between gap-4 text-sm ${strong ? 'border-t border-[var(--color-border)] pt-3 font-medium' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function OrderDetailPage() {
  const { orderNumber } = useParams();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['order', orderNumber],
    queryFn: () => ordersApi.get(orderNumber),
  });

  if (isLoading) return <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>;
  if (error || !data) {
    return (
      <p className="text-sm">
        Order not found. <Link to="/account/orders" className="underline">Back to orders</Link>
      </p>
    );
  }

  const billingDiffers = data.billingAddress && !sameAddress(data.shippingAddress, data.billingAddress);

  return (
    <div className="space-y-5 pb-8">
      <Link to="/account/orders" className="inline-flex min-h-11 items-center gap-2 text-sm">
        <ArrowLeft size={16} aria-hidden />
        Orders
      </Link>

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Order</p>
            <h2 className="mt-1 text-2xl font-semibold">{data.orderNumber}</h2>
            <p className="mt-2 text-sm text-[var(--color-text-muted)]">Placed {formatOrderDate(data.placedAt)}</p>
            {data.paidAt ? <p className="text-sm text-[var(--color-text-muted)]">Paid {formatOrderDate(data.paidAt)}</p> : null}
          </div>
          <p className="text-lg font-medium">{formatInr(data.grandTotal)}</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge status={data.status} />
          <PaymentBadge status={data.paymentStatus} />
        </div>
        <dl className="mt-5 grid gap-4 border-t border-[var(--color-border)] pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Payment</dt>
            <dd className="mt-1">
              {data.paymentLabel || '—'}
              {data.paymentDetail ? ` · ${data.paymentDetail}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Pieces</dt>
            <dd className="mt-1">{data.itemCount}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Email</dt>
            <dd className="mt-1 break-all">{data.email}</dd>
          </div>
        </dl>
        {data.statusReason ? <p className="mt-4 text-sm">{data.statusReason}</p> : null}
      </section>

      <section className={card}>
        <h3 className={heading}>
          <Truck size={16} aria-hidden />
          Status
        </h3>
        <div className="mt-4">
          <OrderProgress order={data} />
        </div>
      </section>

      <section className={card}>
        <h3 className={heading}>
          <Package size={16} aria-hidden />
          Pieces
        </h3>
        <ul className="mt-4 space-y-5">
          {data.items?.map((item) => (
            <li key={item.id} className="flex gap-4 border-b border-[var(--color-border)] pb-5 last:border-b-0 last:pb-0">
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
                  {[item.colourName && `Colour ${item.colourName}`, item.size && `Size ${item.size}`].filter(Boolean).join(' · ')}
                  {item.sku ? ` · ${item.sku}` : ''}
                </p>
                {item.personalization?.textFront || item.personalization?.textBack ? (
                  <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                    {item.personalization.textFront ? `Front: ${item.personalization.textFront}` : ''}
                    {item.personalization.textFront && item.personalization.textBack ? ' · ' : ''}
                    {item.personalization.textBack ? `Back: ${item.personalization.textBack}` : ''}
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                  {formatInr(item.unitPrice)} each · Qty {item.quantity}
                </p>
              </div>
              <p className="text-sm font-medium">{formatInr(item.lineTotal)}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h3 className={heading}>
            <MapPin size={16} aria-hidden />
            Shipping address
          </h3>
          <div className="mt-4">
            <AddressFields address={data.shippingAddress} />
          </div>
          {data.phone && data.phone !== data.shippingAddress?.phone ? (
            <p className="mt-4 text-sm text-[var(--color-text-muted)]">Phone on the order: {data.phone}</p>
          ) : null}
          <div className="mt-4 border-t border-[var(--color-border)] pt-4 text-sm">
            <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Method</p>
            <p className="mt-1">
              {data.shippingLabel || '—'}
              {data.shippingEstimate ? ` · ${data.shippingEstimate}` : ''}
              {` · ${moneyOrFree(data.shipping)}`}
            </p>
          </div>
        </section>

        <section className={card}>
          <h3 className={heading}>
            <CreditCard size={16} aria-hidden />
            Payment
          </h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--color-text-muted)]">Method</dt>
              <dd className="text-right">
                {data.paymentLabel || '—'}
                {data.paymentDetail ? ` · ${data.paymentDetail}` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--color-text-muted)]">Status</dt>
              <dd>{paymentStatusLabel(data.paymentStatus)}</dd>
            </div>
            {data.paymentReference ? (
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--color-text-muted)]">Reference</dt>
                <dd className="break-all text-right">{data.paymentReference}</dd>
              </div>
            ) : null}
            {data.paidAt ? (
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--color-text-muted)]">Paid</dt>
                <dd className="text-right">{formatOrderDate(data.paidAt)}</dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4">
            <MoneyRow label="Subtotal" value={formatInr(data.subtotal)} />
            <MoneyRow label="Shipping" value={moneyOrFree(data.shipping)} />
            {Number(data.tax) ? <MoneyRow label="Tax" value={formatInr(data.tax)} /> : null}
            <MoneyRow label="Total" value={formatInr(data.grandTotal)} strong />
          </div>
        </section>

        {billingDiffers ? (
          <section className={card}>
            <h3 className={heading}>
              <MapPin size={16} aria-hidden />
              Billing address
            </h3>
            <div className="mt-4">
              <AddressFields address={data.billingAddress} />
            </div>
          </section>
        ) : null}
      </div>

      <OrderActions order={data} onDone={() => refetch()} />

      {data.timeline?.length ? (
        <section className={card}>
          <h3 className={heading}>Updates</h3>
          <ol className="mt-4 space-y-4">
            {data.timeline.map((entry, index) => (
              <li key={`${entry.status}-${entry.at || index}`} className="text-sm">
                <p className="font-medium">{orderStatusLabel(entry.status)}</p>
                {entry.note ? <p className="text-[var(--color-text-muted)]">{entry.note}</p> : null}
                {entry.at ? <p className="text-xs text-[var(--color-text-subtle)]">{formatOrderDate(entry.at)}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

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
