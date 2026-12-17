import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Package } from '@phosphor-icons/react';
import { ordersApi } from '../../api/client';
import { formatInr } from '../../lib/media';
import { formatOrderDate, orderStatusLabel } from '../../lib/orderStatus';
import { Skeleton } from '../../components/ui';
import { moneyOrFree, PaymentBadge, StatusBadge } from '../../components/account/OrderBits';
import { AccountPage } from './AccountLayout';

function nextStep(order) {
  const open = (order.requests || []).find((request) => request.status !== 'Rejected');
  if (open) return `${open.type === 'return' ? 'Return' : 'Exchange'} · ${open.status}`;
  if (order.aftercare?.type === 'return') return 'Return requested';
  if (order.aftercare?.type === 'exchange') return 'Exchange requested';
  const actions = order.actions || {};
  if (actions.canCancel) return 'You can cancel for 24 hours, until the order is processing';
  if (actions.canReturn) return `Return open until ${formatOrderDate(actions.returnUntil)}`;
  if (actions.canExchange) return `Exchange open until ${formatOrderDate(actions.exchangeUntil)}`;
  return '';
}

const PAGE_SIZE = 6;

export function OrdersPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['orders'], queryFn: ordersApi.list });
  const [status, setStatus] = useState('ALL');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);

  if (isLoading) {
    return (
      <AccountPage title="My Orders" description="View and manage your recent purchases and order history.">
        <Skeleton className="h-40 w-full" />
      </AccountPage>
    );
  }

  const items = data?.items || [];
  if (!items.length) {
    return (
      <AccountPage title="My Orders" description="View and manage your recent purchases and order history.">
        <div className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-6 py-12 text-center shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <Package size={28} className="mx-auto text-[var(--color-brand)]" aria-hidden />
          <h2 className="mt-4 text-xl font-semibold">No orders yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-text-muted)]">
            When you place an order, the number, status, and pieces will show up here.
          </p>
          <Link to="/shop" className="shop-continue mt-6 inline-flex min-h-11 items-center justify-center gap-2 border px-4 text-sm font-medium">
            Continue shopping
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </AccountPage>
    );
  }

  const statuses = [...new Set(items.map((order) => order.status).filter(Boolean))];
  const needle = query.trim().toLowerCase();
  const visible = items.filter((order) => {
    const statusOk = status === 'ALL' || order.status === status;
    const numberOk = !needle || String(order.orderNumber || '').toLowerCase().includes(needle);
    return statusOk && numberOk;
  });
  const page = visible.slice(0, shown);

  return (
    <AccountPage title="My Orders" description="View and manage your recent purchases and order history.">
      {error ? <p className="mb-4 text-sm text-[var(--color-danger)]">{error.message}</p> : null}
      <p className="text-sm text-[var(--color-text-muted)]">
        {items.length} {items.length === 1 ? 'order' : 'orders'}
      </p>
      <label className="mt-4 block max-w-sm">
        <span className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Search</span>
        <input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setShown(PAGE_SIZE); }}
          placeholder="Order number"
          aria-label="Search by order number"
          className="mt-2 min-h-11 w-full border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 text-sm"
        />
      </label>
      {statuses.length > 1 ? (
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by status">
          {['ALL', ...statuses].map((value) => {
            const on = status === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => { setStatus(value); setShown(PAGE_SIZE); }}
                className={`filter-chip min-h-11 shrink-0 border px-3 text-xs font-medium uppercase tracking-[var(--tracking-caps)] ${
                  on ? 'border-[#141414] bg-[#141414] text-white' : 'border-[var(--color-border)]'
                }`}
              >
                {value === 'ALL' ? 'All' : orderStatusLabel(value)}
              </button>
            );
          })}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <p className="mt-8 text-sm text-[var(--color-text-muted)]">No orders match this search.</p>
      ) : (
        <ul className="mt-6 space-y-5">
          {page.map((order) => {
            const note = nextStep(order);
            return (
              <li
                key={order.id}
                className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Order</p>
                    <p className="mt-1 text-lg font-semibold">{order.orderNumber}</p>
                    <p className="mt-1 text-sm text-[var(--color-text-muted)]">Placed {formatOrderDate(order.placedAt)}</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-base font-medium">{formatInr(order.grandTotal)}</p>
                    <p className="mt-1 text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                      {order.itemCount} {order.itemCount === 1 ? 'piece' : 'pieces'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusBadge status={order.status} />
                  <PaymentBadge status={order.paymentStatus} />
                </div>
                {note ? <p className="mt-3 text-sm">{note}</p> : null}
                {order.statusReason ? <p className="mt-2 max-w-xl text-sm text-[var(--color-text-muted)]">{order.statusReason}</p> : null}

                <ul className="mt-5 space-y-3">
                  {order.items?.map((item) => (
                    <li key={item.id} className="flex gap-3">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt="" className="h-20 w-16 shrink-0 object-cover" />
                      ) : (
                        <div className="h-20 w-16 shrink-0 bg-[var(--color-bg-muted)]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{item.productName}</p>
                        {item.productTitle ? <p className="text-sm text-[var(--color-text-muted)]">{item.productTitle}</p> : null}
                        <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                          {[item.colourName, item.size].filter(Boolean).join(' / ')}
                          {item.quantity ? ` · Qty ${item.quantity}` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="mt-5 grid gap-4 border-t border-[var(--color-border)] pt-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Payment</dt>
                    <dd className="mt-1">
                      {order.paymentLabel || '—'}
                      {order.paymentDetail ? ` · ${order.paymentDetail}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Delivery</dt>
                    <dd className="mt-1">
                      {order.shippingLabel || '—'}
                      {order.shippingEstimate ? ` · ${order.shippingEstimate}` : ''}
                      {` · ${moneyOrFree(order.shipping)}`}
                    </dd>
                    {order.deliveredAt ? (
                      <dd className="mt-1 text-[var(--color-text-muted)]">Delivered {formatOrderDate(order.deliveredAt)}</dd>
                    ) : null}
                    {order.trackingNumber ? (
                      <dd className="mt-1">
                        {order.carrier ? `${order.carrier} · ` : ''}
                        {order.trackingNumber}
                      </dd>
                    ) : null}
                  </div>
                </dl>

                <Link
                  to={`/account/orders/${order.orderNumber}`}
                  className="shop-continue mt-5 inline-flex min-h-11 items-center justify-center gap-2 border px-4 text-sm font-medium"
                >
                  View details
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {visible.length > page.length ? (
        <button type="button" className="link-btn mt-5 min-h-11 text-sm underline" onClick={() => setShown((count) => count + PAGE_SIZE)}>
          Show more orders
        </button>
      ) : null}
    </AccountPage>
  );
}
