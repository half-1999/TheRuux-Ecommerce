import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle, MapPin, Package, ShoppingBag, User, XCircle } from '@phosphor-icons/react';
import { meApi, ordersApi } from '../../api/client';
import { formatInr } from '../../lib/media';
import { formatOrderDate } from '../../lib/orderStatus';
import { Skeleton } from '../../components/ui';
import { PaymentBadge, StatusBadge } from '../../components/account/OrderBits';
import { useAuthStore } from '../../store/authStore';
import { AccountPage } from './AccountLayout';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';

function Stat({ icon: Icon, label, value }) {
  return (
    <div className={card}>
      <Icon size={20} className="text-[#103020]" aria-hidden />
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function addressLine(address) {
  if (!address) return '';
  return [address.line1, address.line2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(', ');
}

export function AccountOverview() {
  const sessionUser = useAuthStore((s) => s.user);
  const profile = useQuery({ queryKey: ['me'], queryFn: meApi.get });
  const orders = useQuery({ queryKey: ['orders'], queryFn: ordersApi.list });
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: meApi.addresses });
  const user = profile.data?.user || sessionUser;
  const items = orders.data?.items || [];
  const recent = items.slice(0, 3);
  const saved = addresses.data?.items || [];
  const shipping = saved.find((address) => address.isDefault) || saved[0] || null;
  const first = String(user?.name || '').trim().split(/\s+/)[0] || 'there';

  return (
    <AccountPage title={`Hello, ${first}`} description="Your orders, details, and saved addresses in one place.">
      {orders.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={ShoppingBag} label="Total orders" value={items.length} />
          <Stat icon={Package} label="Processing" value={items.filter((order) => order.status === 'PROCESSING').length} />
          <Stat icon={CheckCircle} label="Completed" value={items.filter((order) => order.status === 'COMPLETED' || order.status === 'DELIVERED').length} />
          <Stat icon={XCircle} label="Cancelled" value={items.filter((order) => order.status === 'CANCELLED').length} />
        </div>
      )}

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.8fr)]">
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Recent orders</h2>
            <Link to="/account/orders" className="text-sm underline-offset-4 hover:underline">
              View all orders
            </Link>
          </div>
          {orders.isLoading ? <Skeleton className="mt-4 h-24 w-full" /> : null}
          {!orders.isLoading && !recent.length ? (
            <p className="mt-4 text-sm text-[var(--color-text-muted)]">No orders yet. A new order will show here after checkout.</p>
          ) : null}
          <ul className="mt-4 divide-y divide-[var(--color-border)]">
            {recent.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-semibold">{order.orderNumber}</p>
                  <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                    {formatOrderDate(order.placedAt)} · {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} · {formatInr(order.grandTotal)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge status={order.status} />
                    <PaymentBadge status={order.paymentStatus} />
                  </div>
                </div>
                <Link to={`/account/orders/${order.orderNumber}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium">
                  View details
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-5">
          <section className={card}>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <User size={18} aria-hidden />
              Account
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Name</dt>
                <dd className="mt-1">{user?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Email</dt>
                <dd className="mt-1 break-all">{user?.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Phone</dt>
                <dd className="mt-1">{user?.phone || 'Not added'}</dd>
              </div>
              {user?.createdAt ? (
                <div>
                  <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Member since</dt>
                  <dd className="mt-1">{formatOrderDate(user.createdAt)}</dd>
                </div>
              ) : null}
            </dl>
            <Link to="/account/details" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
              Edit account details
            </Link>
          </section>

          <section className={card}>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <MapPin size={18} aria-hidden />
              Default address
            </h2>
            {addresses.isLoading ? <Skeleton className="mt-4 h-16 w-full" /> : null}
            {!addresses.isLoading && shipping ? (
              <p className="mt-3 text-sm text-[var(--color-text-muted)]">
                <span className="font-medium text-[var(--color-text)]">{shipping.fullName || user?.name}</span>
                <br />
                {addressLine(shipping)}
              </p>
            ) : null}
            {!addresses.isLoading && !shipping ? (
              <p className="mt-3 text-sm text-[var(--color-text-muted)]">No saved address yet. Checkout can still take a new one.</p>
            ) : null}
            <p className="mt-3 text-xs text-[var(--color-text-subtle)]">Billing uses the same saved address. A separate billing book is not stored.</p>
            <Link to="/account/addresses" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
              Manage addresses
            </Link>
          </section>
        </div>
      </div>

      <section className={`${card} mt-5`}>
        <h2 className="text-lg font-semibold">Quick actions</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/account/orders" className="shop-continue inline-flex min-h-11 items-center border px-4 text-sm">View all orders</Link>
          <Link to="/account/details" className="inline-flex min-h-11 items-center border border-[var(--color-border)] px-4 text-sm">Edit profile</Link>
          <Link to="/account/addresses" className="inline-flex min-h-11 items-center border border-[var(--color-border)] px-4 text-sm">Manage addresses</Link>
          <Link to="/shop" className="inline-flex min-h-11 items-center border border-[var(--color-border)] px-4 text-sm">Continue shopping</Link>
        </div>
      </section>
    </AccountPage>
  );
}
