import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, MapPin, Package } from '@phosphor-icons/react';
import { checkoutApi, ordersApi } from '../api/client';
import { AddressFields, moneyOrFree, OrderProgress, PaymentBadge, StatusBadge } from '../components/account/OrderBits';
import { Button } from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { formatInr } from '../lib/media';
import { formatOrderDate } from '../lib/orderStatus';
import { trackPurchase } from '../lib/analytics';

const SHIPPING_LABEL = {
  standard: 'Standard · 3–5 business days',
  express: 'Express · 1–2 business days',
};

function readSnapshot(orderNumber) {
  try {
    return JSON.parse(window.sessionStorage.getItem(`theruux-order-${orderNumber}`) || 'null');
  } catch {
    return null;
  }
}

function isCashOnDelivery(order) {
  if (!order) return false;
  if (order.paymentMethod === 'cod') return true;
  return order.paymentStatus === 'PENDING' && (order.status === 'PENDING_PAYMENT' || order.status === 'PROCESSING');
}

function formatLeft(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function PayNow({ paymentSessionId, mode, payUntil }) {
  const [left, setLeft] = useState(() => (payUntil ? new Date(payUntil).getTime() - Date.now() : 0));
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!payUntil) return undefined;
    const tick = () => setLeft(new Date(payUntil).getTime() - Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [payUntil]);

  const expired = !paymentSessionId || left <= 0;

  const pay = async () => {
    if (expired || opening) return;
    setError('');
    setOpening(true);
    try {
      if (!window.Cashfree) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Could not open the payment page'));
          document.body.appendChild(script);
        });
      }
      const cashfree = window.Cashfree({ mode: mode || 'production' });
      const result = await cashfree.checkout({ paymentSessionId, redirectTarget: '_self' });
      if (result?.error) setError(result.error.message || 'Payment could not be opened');
    } catch (err) {
      setError(err.message || 'Payment could not be opened');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={pay}
        disabled={expired || opening}
        className="inline-flex min-h-11 items-center bg-[#141414] px-5 text-sm text-[#F5F2EC] disabled:opacity-40"
      >
        {expired ? 'Payment window closed' : opening ? 'Opening payment…' : `Pay now · ${formatLeft(left)}`}
      </button>
      {error ? <p className="mt-3 text-sm text-[var(--color-text)]">{error}</p> : null}
    </div>
  );
}

function formatWindow(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';
const heading = 'flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]';

function CancelOrder({ order, onDone }) {
  const until = order?.actions?.cancelUntil;
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - Date.now() : 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!until) return undefined;
    const tick = () => setLeft(new Date(until).getTime() - Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [until]);

  if (!order?.actions?.canCancel || left <= 0) return null;

  const cancel = async () => {
    if (!window.confirm('Cancel this order? This is only available for 24 hours after you place it, and only before it is marked Processing.')) return;
    setBusy(true);
    setError('');
    try {
      await ordersApi.cancel(order.orderNumber);
      onDone();
    } catch (err) {
      setError(err.message || 'This order could not be cancelled.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <h2 className={heading}>Cancel</h2>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        This order is pending. You can cancel it for the next {formatWindow(left)}, until {formatOrderDate(until)}.
      </p>
      <Button variant="danger" className="mt-4" disabled={busy} onClick={cancel}>
        {busy ? 'Cancelling…' : 'Cancel order'}
      </Button>
      {error ? <p className="mt-3 text-sm">{error}</p> : null}
    </section>
  );
}

export function OrderConfirmationPage() {
  const { orderNumber } = useParams();
  const [searchParams] = useSearchParams();
  const cashfreeOrderId = searchParams.get('order_id');
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const snapshot = readSnapshot(orderNumber);
  const {
    data: confirmed,
    isError: confirmFailed,
    error: confirmError,
    isFetching: confirmFetching,
  } = useQuery({
    queryKey: ['cashfree-confirm', cashfreeOrderId],
    queryFn: () => checkoutApi.confirmPayment({ cashfreeOrderId }),
    enabled: Boolean(cashfreeOrderId),
    retry: false,
  });
  const { data, isLoading } = useQuery({
    queryKey: ['order', orderNumber],
    queryFn: () => ordersApi.get(orderNumber),
    enabled: Boolean(user && orderNumber),
    retry: false,
  });

  useEffect(() => {
    if (confirmed?.paymentStatus === 'PAID') {
      trackPurchase(confirmed.orderNumber, confirmed.grandTotal);
    }
  }, [confirmed?.paymentStatus, confirmed?.orderNumber, confirmed?.grandTotal]);

  const incomplete = Boolean(confirmed?.orderNumber) && confirmed.paymentStatus !== 'PAID';
  const order = incomplete
    ? { ...snapshot, ...data, ...confirmed, paymentMethod: 'cashfree' }
    : data
      ? { ...snapshot, ...confirmed, ...data, paymentMethod: data.paymentMethod || snapshot?.paymentMethod }
      : confirmed?.paymentStatus
        ? { ...snapshot, ...confirmed }
        : snapshot;
  const cash = isCashOnDelivery(order) && !incomplete;
  const address = order?.shippingAddress;

  if (cashfreeOrderId && (confirmFetching || (!confirmed && !confirmFailed))) {
    return <div className="px-[var(--space-header-x)] py-28">Checking payment…</div>;
  }

  if (cashfreeOrderId && confirmFailed && !confirmed) {
    return (
      <div className="mx-auto max-w-lg px-[var(--space-header-x)] pt-50 pb-24">
        <h1 className="text-3xl font-semibold">Payment incomplete</h1>
        <p className="mt-3 text-[var(--color-text-muted)]">
          {confirmError?.message || 'Payment was not completed. Your bag is unchanged.'}
        </p>
        <Link to="/checkout" className="btn-hover mt-6 inline-block border border-[#141414] px-5 py-2 text-sm">
          Back to checkout
        </Link>
      </div>
    );
  }

  const cancelled = !incomplete && order?.status === 'CANCELLED';
  const paymentLine = incomplete
    ? 'Payment is incomplete'
    : cash
      ? order?.paymentDetail || 'Pay with cash when the order arrives'
      : order?.paymentLabel || 'Cashfree';
  const shippingLine =
    order?.shippingLabel || SHIPPING_LABEL[order?.shippingMethodId] || order?.shippingMethodId || 'Standard';

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 pt-50">
      <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
        {cancelled ? 'Order cancelled' : incomplete ? 'Payment incomplete' : 'Order confirmed'}
      </p>
      <h1 className="mt-3 text-4xl font-semibold tracking-wide md:text-5xl">
        {cancelled ? 'Cancelled' : incomplete ? 'Payment incomplete' : 'GOOD CHOICE.'}
      </h1>
      <p className="mt-3 max-w-xl text-[var(--color-text-muted)]">
        {cancelled
          ? order.statusReason || 'Cancelled within 24 hours of placing it.'
          : incomplete
            ? 'You left the payment page before it finished. This order is cancelled and nothing has been charged. Your bag is unchanged. Pay now to confirm it.'
            : cash
              ? 'Pay with cash when the order arrives.'
              : "We'll handle the rest."}
      </p>
      {incomplete ? (
        <PayNow
          paymentSessionId={confirmed.paymentSessionId}
          mode={confirmed.mode}
          payUntil={confirmed.payUntil}
        />
      ) : null}

      {user && isLoading && !order ? <p className="mt-10 text-sm text-[var(--color-text-muted)]">Loading order…</p> : null}

      {order ? (
        <div className="mt-10 grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
          <div className="space-y-5">
            <section className={card}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Order</p>
                  <h2 className="mt-1 text-2xl font-semibold">{order.orderNumber || orderNumber}</h2>
                  {order.placedAt ? (
                    <p className="mt-2 text-sm text-[var(--color-text-muted)]">Placed {formatOrderDate(order.placedAt)}</p>
                  ) : null}
                </div>
                <p className="text-lg font-medium">{formatInr(order.grandTotal)}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {order.status ? <StatusBadge status={order.status} /> : null}
                {order.paymentStatus ? <PaymentBadge status={order.paymentStatus} /> : null}
              </div>
            </section>

            {order.placedAt || order.timeline ? (
              <section className={card}>
                <h2 className={heading}>
                  <Package size={16} aria-hidden />
                  Status
                </h2>
                <div className="mt-4">
                  <OrderProgress order={order} />
                </div>
              </section>
            ) : null}

            <section className={card}>
              <h2 className={heading}>
                <Package size={16} aria-hidden />
                Pieces
              </h2>
              <ul className="mt-4 space-y-5">
                {(order.items || []).map((item) => (
                  <li key={item.id || item.sku} className="flex gap-4 border-b border-[var(--color-border)] pb-5 text-sm last:border-b-0 last:pb-0">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt="" className="h-28 w-20 shrink-0 object-cover sm:h-32 sm:w-24" />
                    ) : (
                      <div className="h-28 w-20 shrink-0 bg-[var(--color-bg-muted)] sm:h-32 sm:w-24" />
                    )}
                    <div className="min-w-0 flex-1">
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
                        {item.quantity ? ` · Qty ${item.quantity}` : ''}
                      </p>
                      {item.personalization?.textFront ? (
                        <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                          Front: {item.personalization.textFront}
                          {item.personalization.textBack ? ` · Back: ${item.personalization.textBack}` : ''}
                        </p>
                      ) : null}
                    </div>
                    <p className="font-medium">{formatInr(item.lineTotal)}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="space-y-5 lg:sticky lg:top-28">
            <section className={card}>
              <h2 className={heading}>
                <CreditCard size={16} aria-hidden />
                Summary
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--color-text-muted)]">Payment</dt>
                  <dd className="text-right">{order.paymentLabel ? `${order.paymentLabel}` : paymentLine}</dd>
                </div>
                {order.paymentLabel && paymentLine !== order.paymentLabel ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--color-text-muted)]">Note</dt>
                    <dd className="text-right">{paymentLine}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--color-text-muted)]">Shipping</dt>
                  <dd className="text-right">{shippingLine}</dd>
                </div>
              </dl>
              <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-[var(--color-text-muted)]">Subtotal</span>
                  <span>{formatInr(order.subtotal)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[var(--color-text-muted)]">Shipping</span>
                  <span>{moneyOrFree(order.shipping)}</span>
                </div>
                {Number(order.tax) ? (
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--color-text-muted)]">Tax</span>
                    <span>{formatInr(order.tax)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-3 text-base font-medium">
                  <span>Total</span>
                  <span>{formatInr(order.grandTotal)}</span>
                </div>
              </div>
            </section>

            <section className={card}>
              <h2 className={heading}>
                <MapPin size={16} aria-hidden />
                Ships to
              </h2>
              <div className="mt-4 text-sm">
                {address ? <AddressFields address={address} /> : <p>{address?.fullName || user?.name}</p>}
                {order.email ? <p className="mt-3 text-[var(--color-text-muted)]">{order.email}</p> : null}
                {order.phone && order.phone !== address?.phone ? (
                  <p className="text-[var(--color-text-muted)]">{order.phone}</p>
                ) : null}
              </div>
            </section>

            {cancelled || incomplete ? null : (
              <CancelOrder
                order={order}
                onDone={() => {
                  qc.invalidateQueries({ queryKey: ['order', orderNumber] });
                  qc.invalidateQueries({ queryKey: ['orders'] });
                  qc.invalidateQueries({ queryKey: ['cart'] });
                }}
              />
            )}
          </div>
        </div>
      ) : null}

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link to="/shop" className="shop-continue inline-flex min-h-11 items-center justify-center border px-5 text-sm">
          Continue shopping
        </Link>
        {user ? (
          <Link
            to={order?.orderNumber ? `/account/orders/${order.orderNumber}` : '/account/orders'}
            className="inline-flex min-h-11 items-center justify-center border border-[var(--color-border)] px-5 text-sm"
          >
            View order
          </Link>
        ) : null}
      </div>
    </div>
  );
}
