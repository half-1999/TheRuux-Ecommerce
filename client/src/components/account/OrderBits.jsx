import {
  ArrowCounterClockwise,
  CheckCircle,
  Clock,
  Package,
  SealCheck,
  Truck,
  XCircle,
} from '@phosphor-icons/react';
import { formatInr } from '../../lib/media';
import { formatOrderDate, orderStatusLabel, paymentStatusLabel, statusTone } from '../../lib/orderStatus';

const STATUS_ICON = {
  PENDING_PAYMENT: Clock,
  PENDING: Clock,
  PAID: CheckCircle,
  PROCESSING: Package,
  SHIPPED: Truck,
  DELIVERED: SealCheck,
  COMPLETED: SealCheck,
  FAILED: XCircle,
  CANCELLED: XCircle,
  REFUNDED: ArrowCounterClockwise,
};

export function moneyOrFree(value) {
  return Number(value) ? formatInr(value) : 'Free';
}

export function StatusBadge({ status, prefix = '' }) {
  const Icon = STATUS_ICON[status] || Package;
  const label = prefix ? `${prefix} ${paymentStatusLabel(status) || orderStatusLabel(status)}` : orderStatusLabel(status);
  return (
    <span className={`tone-chip tone-${statusTone(status)} inline-flex items-center gap-1.5 px-2 py-1 text-[11px] uppercase tracking-[var(--tracking-caps)]`}>
      <Icon size={14} aria-hidden />
      {label}
    </span>
  );
}

export function PaymentBadge({ status }) {
  const Icon = STATUS_ICON[status] || Clock;
  return (
    <span className={`tone-chip tone-${statusTone(status)} inline-flex items-center gap-1.5 px-2 py-1 text-[11px] uppercase tracking-[var(--tracking-caps)]`}>
      <Icon size={14} aria-hidden />
      Payment {paymentStatusLabel(status)}
    </span>
  );
}

const PIPELINE = [
  { id: 'placed', label: 'Order placed', statuses: ['PENDING_PAYMENT', 'PAID', 'FAILED'] },
  { id: 'processing', label: 'Processing', statuses: ['PROCESSING'] },
  { id: 'shipped', label: 'Shipped', statuses: ['SHIPPED'] },
  { id: 'delivered', label: 'Delivered', statuses: ['DELIVERED'] },
  { id: 'completed', label: 'Completed', statuses: ['COMPLETED'] },
];

const RANK = {
  PENDING_PAYMENT: 0,
  PAID: 0,
  FAILED: 0,
  PROCESSING: 1,
  SHIPPED: 2,
  DELIVERED: 3,
  COMPLETED: 4,
};

function stageWhen(order, stage) {
  if (stage.id === 'placed' && order.placedAt) return order.placedAt;
  if (stage.id === 'delivered' && order.deliveredAt) return order.deliveredAt;
  const hits = (order.timeline || []).filter((entry) => stage.statuses.includes(entry.status) && entry.at);
  return hits.length ? hits[hits.length - 1].at : stage.id === 'placed' ? order.placedAt : null;
}

function reachedRank(order) {
  if (RANK[order.status] != null) return RANK[order.status];
  let rank = order.placedAt ? 0 : -1;
  for (const entry of order.timeline || []) {
    if (RANK[entry.status] != null) rank = Math.max(rank, RANK[entry.status]);
  }
  return rank;
}

export function OrderProgress({ order }) {
  const rank = reachedRank(order);
  const stopped = ['CANCELLED', 'REFUNDED', 'FAILED'].includes(order.status);

  return (
    <div>
      {stopped ? (
        <p className="mb-4 text-sm">
          This order is {orderStatusLabel(order.status).toLowerCase()}.
          {order.statusReason ? ` ${order.statusReason}` : ''}
        </p>
      ) : null}
      <ol>
        {PIPELINE.map((stage, index) => {
          const done = rank > index;
          const current = !stopped && rank === index;
          const reached = rank >= index;
          const when = reached ? stageWhen(order, stage) : null;
          return (
            <li key={stage.id} className="relative flex gap-4 pb-6 last:pb-0">
              {index < PIPELINE.length - 1 ? (
                <span
                  className={`absolute top-8 left-4 h-[calc(100%-2rem)] w-px ${done ? 'bg-[var(--color-brand)]' : 'bg-[var(--color-border)]'}`}
                  aria-hidden
                />
              ) : null}
              <span
                className={`relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center border text-xs font-semibold ${
                  current || done
                    ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-white'
                    : 'border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-subtle)]'
                }`}
                aria-hidden
              >
                {done ? <CheckCircle size={16} weight="fill" /> : index + 1}
              </span>
              <div className="min-w-0 pt-1">
                <p className={`text-sm ${current ? 'font-semibold' : ''}`}>
                  {stage.label}
                  {current ? <span className="sr-only">, current</span> : null}
                </p>
                {when ? <p className="mt-1 text-xs text-[var(--color-text-subtle)]">{formatOrderDate(when)}</p> : null}
                {stage.id === 'shipped' && reached && order.trackingNumber ? (
                  <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                    {order.carrier ? `${order.carrier} · ` : ''}
                    {order.trackingNumber}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function iconFor(status) {
  if (STATUS_ICON[status]) return STATUS_ICON[status];
  const name = String(status || '');
  if (/reject|fail|cancel/i.test(name)) return XCircle;
  if (/ship/i.test(name)) return Truck;
  if (/complete|deliver|pass|approved/i.test(name)) return SealCheck;
  if (/refund|return|exchange/i.test(name)) return ArrowCounterClockwise;
  if (/pick|receiv|quality|review|request/i.test(name)) return Package;
  return Clock;
}

export function TimelineRows({ entries, labelFor = orderStatusLabel }) {
  if (!entries?.length) return null;
  return (
    <ol className="overflow-x-auto">
      {entries.map((entry, index) => {
        const Icon = iconFor(entry.status);
        return (
          <li
            key={`${entry.status}-${entry.at || index}`}
            className="flex items-center gap-3 border-b border-[var(--color-border)] py-3 text-sm last:border-b-0"
          >
            <Icon size={16} className="shrink-0 text-[var(--color-brand)]" aria-hidden />
            <span className="w-36 shrink-0 font-medium sm:w-44">{labelFor(entry.status)}</span>
            <span className="min-w-0 flex-1 truncate text-[var(--color-text-muted)]">{entry.note || ''}</span>
            <span className="shrink-0 text-xs text-[var(--color-text-subtle)]">{entry.at ? formatOrderDate(entry.at) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function AddressFields({ address }) {
  if (!address?.line1 && !address?.city) {
    return <p className="text-sm text-[var(--color-text-muted)]">No address on this order.</p>;
  }
  const place = [address.city, address.state].filter(Boolean).join(', ');
  const fields = [
    ['Name', address.fullName],
    ['Phone', address.phone],
    ['Address', [address.line1, address.line2].filter(Boolean).join(', ')],
    ['City', address.city],
    ['State', address.state],
    ['Postal code', address.postalCode],
    ['Country', address.country],
  ].filter(([, value]) => value);
  if (place && !address.city && !address.state) fields.push(['City', place]);

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label} className={label === 'Address' ? 'sm:col-span-2' : ''}>
          <dt className="text-[11px] uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">{label}</dt>
          <dd className="mt-1 text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
