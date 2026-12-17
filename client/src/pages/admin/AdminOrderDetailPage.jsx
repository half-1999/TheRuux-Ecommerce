import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { formatOrderDate, orderStatusLabel, paymentStatusLabel, statusTone } from '../../lib/orderStatus';
import { OrderStepButtons } from '../../components/admin/OrderStepButtons';
import { AftercareDesk } from '../../components/admin/AftercareDesk';

function money(value) {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return `₹${amount.toFixed(2)}`;
}

function AddressBlock({ address }) {
  if (!address?.line1 && !address?.city) return <p className="admin-muted">No address on this order.</p>;
  return (
    <p>
      {address.fullName ? (
        <>
          <strong>{address.fullName}</strong>
          <br />
        </>
      ) : null}
      {address.phone ? (
        <>
          {address.phone}
          <br />
        </>
      ) : null}
      {address.line1}
      {address.line2 ? (
        <>
          <br />
          {address.line2}
        </>
      ) : null}
      <br />
      {[address.city, address.state].filter(Boolean).join(', ')} {address.postalCode}
      {address.country ? (
        <>
          <br />
          {address.country}
        </>
      ) : null}
    </p>
  );
}

function sameAddress(a, b) {
  if (!a || !b) return false;
  return ['fullName', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'country'].every(
    (key) => (a[key] || '') === (b[key] || ''),
  );
}

export function AdminOrderDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-order', id],
    queryFn: () => adminApi.order(id),
  });
  const [trackingDraft, setTrackingDraft] = useState(null);
  const [carrierDraft, setCarrierDraft] = useState(null);

  const transition = useMutation({
    mutationFn: (body) => adminApi.transitionOrder(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-order', id] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-inventory'] });
      qc.invalidateQueries({ queryKey: ['admin-metrics'] });
    },
  });

  if (isLoading) return <p>Loading…</p>;
  if (error || !data) return <p className="admin-error">{error?.message || 'Not found'}</p>;

  const trackingNumber = trackingDraft ?? data.trackingNumber ?? '';
  const carrier = carrierDraft ?? data.carrier ?? '';
  const billingDiffers = data.billingAddress && !sameAddress(data.shippingAddress, data.billingAddress);

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1>{data.orderNumber}</h1>
          <p className="admin-muted" style={{ margin: '0.35rem 0 0' }}>
            Placed {formatOrderDate(data.placedAt) || '—'}
            {data.paidAt ? ` · Paid ${formatOrderDate(data.paidAt)}` : ''}
            {data.deliveredAt ? ` · Delivered ${formatOrderDate(data.deliveredAt)}` : ''}
            {data.itemCount ? ` · ${data.itemCount} ${data.itemCount === 1 ? 'piece' : 'pieces'}` : ''}
          </p>
        </div>
        <Link to="/admin/orders" className="admin-btn">
          Back
        </Link>
      </div>

      <div className="admin-order-layout">
        <div className="admin-order-stack">
          <div className="admin-card">
            <p className="admin-metric-label">Pieces</p>
            <div style={{ marginTop: '0.85rem' }}>
              {(data.items || []).map((item) => (
                <div key={item.id || item.sku} className="admin-piece">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" className="admin-thumb lg" />
                  ) : (
                    <div className="admin-thumb lg" />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{item.productName}</strong>
                    {item.productTitle ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{item.productTitle}</p> : null}
                    <p className="admin-muted" style={{ margin: '0.25rem 0 0' }}>
                      {[item.colourName, item.size].filter(Boolean).join(' / ') || '—'}
                      {item.sku ? ` · ${item.sku}` : ''}
                      {` · Qty ${item.quantity}`}
                    </p>
                    <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                      {money(item.unitPrice)} each
                      {item.stockQty == null ? '' : ` · ${item.stockQty} left in stock`}
                    </p>
                    {item.personalization?.textFront || item.personalization?.textBack ? (
                      <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                        {item.personalization.textFront ? `Front: ${item.personalization.textFront}` : ''}
                        {item.personalization.textFront && item.personalization.textBack ? ' · ' : ''}
                        {item.personalization.textBack ? `Back: ${item.personalization.textBack}` : ''}
                      </p>
                    ) : null}
                  </div>
                  <strong>{money(item.lineTotal)}</strong>
                </div>
              ))}
            </div>
            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--admin-border)', paddingTop: '0.75rem' }}>
              <div className="admin-split">
                <span className="admin-muted">Subtotal</span>
                <span>{money(data.subtotal)}</span>
              </div>
              {data.coupon?.code ? (
                <div className="admin-split">
                  <span className="admin-muted">
                    Coupon {data.coupon.code}
                    {data.coupon.offerName ? ` · ${data.coupon.offerName}` : ''}
                  </span>
                  <span>
                    {Number(data.coupon.couponDiscount)
                      ? `−${money(data.coupon.couponDiscount)}`
                      : data.coupon.discountType === 'free_shipping'
                        ? 'Free shipping'
                        : '—'}
                  </span>
                </div>
              ) : null}
              {Number(data.coupon?.onlineDiscount) ? (
                <div className="admin-split">
                  <span className="admin-muted">Online payment · 5%</span>
                  <span>−{money(data.coupon.onlineDiscount)}</span>
                </div>
              ) : null}
              {Number(data.coupon?.discount) ? (
                <div className="admin-split">
                  <span className="admin-muted">Discount</span>
                  <span>−{money(data.coupon.discount)}</span>
                </div>
              ) : null}
              <div className="admin-split">
                <span className="admin-muted">Shipping</span>
                <span>{Number(data.shipping) ? money(data.shipping) : 'Free'}</span>
              </div>
              {Number(data.tax) ? (
                <div className="admin-split">
                  <span className="admin-muted">Tax</span>
                  <span>{money(data.tax)}</span>
                </div>
              ) : null}
              <div className="admin-split">
                <strong>Total</strong>
                <strong>{money(data.grandTotal)}</strong>
              </div>
            </div>
          </div>

          {data.timeline?.length ? (
            <div className="admin-card">
              <p className="admin-metric-label">Updates</p>
              <ol className="admin-timeline">
                {data.timeline.map((entry, index) => (
                  <li key={`${entry.status}-${entry.at || index}`}>
                    <span className="admin-timeline-icon" aria-hidden />
                    <strong className="admin-timeline-status">{orderStatusLabel(entry.status)}</strong>
                    <span className="admin-timeline-note">{entry.note || ''}</span>
                    <span className="admin-timeline-time">{entry.at ? formatOrderDate(entry.at) : ''}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>

        <div className="admin-order-stack">
          <div className="admin-card">
            <p>
              <span className={`admin-badge ${statusTone(data.status)}`}>{orderStatusLabel(data.status)}</span>{' '}
              <span className={`admin-badge ${statusTone(data.paymentStatus)}`}>
                Payment {paymentStatusLabel(data.paymentStatus)}
              </span>
            </p>
            {data.statusReason ? <p style={{ marginTop: '0.75rem' }}>{data.statusReason}</p> : null}
            {data.aftercare?.type && !data.requests?.length ? (
              <div className={`admin-notice ${data.aftercare.type === 'return' ? 'warn' : 'info'}`} style={{ marginTop: '0.85rem' }}>
                <p>
                  <strong>{data.aftercare.type === 'return' ? 'RETURN REQUEST' : 'EXCHANGE REQUEST'}</strong>
                  {data.aftercare.reason ? ` — ${data.aftercare.reason}` : ''}
                </p>
              </div>
            ) : null}
            <AftercareDesk orderId={data.id} requests={data.requests} />
            <div className="admin-kv" style={{ marginTop: '1rem' }}>
              <div>
                <p className="admin-metric-label">Customer</p>
                <p>{data.customerName || data.shippingAddress?.fullName || '—'}</p>
                <p className="admin-muted">{data.email}</p>
                <p className="admin-muted">{data.phone || '—'}</p>
              </div>
              <div>
                <p className="admin-metric-label">Shipping address</p>
                <AddressBlock address={data.shippingAddress} />
              </div>
              {billingDiffers ? (
                <div>
                  <p className="admin-metric-label">Billing address</p>
                  <AddressBlock address={data.billingAddress} />
                </div>
              ) : null}
              <div>
                <p className="admin-metric-label">Payment</p>
                <p>
                  {data.paymentLabel || '—'}
                  {data.paymentDetail ? ` · ${data.paymentDetail}` : ''}
                </p>
                <p className="admin-muted">{paymentStatusLabel(data.paymentStatus)}</p>
                {data.paidAt ? <p className="admin-muted">Paid {formatOrderDate(data.paidAt)}</p> : null}
              </div>
              <div>
                <p className="admin-metric-label">Coupon</p>
                {data.coupon?.code ? (
                  <>
                    <p className="admin-mono">{data.coupon.code}</p>
                    {data.coupon.offerName ? <p>{data.coupon.offerName}</p> : null}
                    <p className="admin-muted">
                      {data.coupon.discountType === 'percent' && data.coupon.value != null
                        ? `${data.coupon.value}% off`
                        : data.coupon.discountType === 'fixed'
                          ? `${money(data.coupon.value)} off`
                          : data.coupon.discountType === 'free_shipping'
                            ? `Free shipping${Number(data.coupon.shippingDiscount) ? ` · ${money(data.coupon.shippingDiscount)}` : ''}`
                            : Number(data.coupon.couponDiscount)
                              ? `−${money(data.coupon.couponDiscount)}`
                              : 'Applied'}
                      {data.coupon.status
                        ? ` · ${{ reserved: 'Reserved', redeemed: 'Redeemed', void: 'Void' }[data.coupon.status] || data.coupon.status}`
                        : ''}
                    </p>
                    <p style={{ margin: '0.35rem 0 0' }}>
                      <Link to="/admin/redemptions">Redemptions</Link>
                    </p>
                  </>
                ) : (
                  <p className="admin-muted">No coupon on this order.</p>
                )}
              </div>
              <div>
                <p className="admin-metric-label">Shipping</p>
                <p>
                  {data.shippingLabel || '—'}
                  {data.shippingEstimate ? ` · ${data.shippingEstimate}` : ''}
                </p>
                <p className="admin-muted">{Number(data.shipping) ? money(data.shipping) : 'Free'}</p>
                {data.trackingNumber ? (
                  <p className="admin-mono">
                    {data.carrier ? `${data.carrier} · ` : ''}
                    {data.trackingNumber}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {data.shippingLabelCode ? (
            <div className="admin-card ship-label">
              <div className="admin-split">
                <p className="admin-metric-label">Shipping label</p>
                <button type="button" className="admin-btn ship-label-print" onClick={() => window.print()}>
                  Print
                </button>
              </div>
              <p className="admin-mono" style={{ margin: '0.75rem 0 0', fontSize: '1.05rem' }}>
                {data.shippingLabelCode}
              </p>
              {data.shippingLabelAt ? (
                <p className="admin-muted">Generated {formatOrderDate(data.shippingLabelAt)}</p>
              ) : null}
              <p style={{ marginTop: '1rem' }}>
                <strong>Ship to</strong>
              </p>
              <AddressBlock address={data.shippingAddress} />
              <p style={{ marginTop: '1rem' }}>
                <strong>Order {data.orderNumber}</strong>
              </p>
              {data.coupon?.code ? <p className="admin-mono">Coupon {data.coupon.code}</p> : null}
              <p className="admin-muted">
                {data.shippingLabel || '—'}
                {data.shippingEstimate ? ` · ${data.shippingEstimate}` : ''}
              </p>
              <ul style={{ margin: '0.75rem 0 0', paddingLeft: '1.1rem' }}>
                {(data.items || []).map((item) => (
                  <li key={item.id || item.sku}>
                    {item.productName}
                    {[item.colourName, item.size].filter(Boolean).length
                      ? ` · ${[item.colourName, item.size].filter(Boolean).join(' / ')}`
                      : ''}
                    {` · Qty ${item.quantity}`}
                  </li>
                ))}
              </ul>
              <p className="admin-muted" style={{ marginTop: '1rem' }}>
                {/* shortcut: no dispatch address is stored, print TheRuux as the sender until a warehouse address exists */}
                From TheRuux
              </p>
            </div>
          ) : null}

          <div className="admin-card">
            <p className="admin-metric-label">Next step</p>
            <OrderStepButtons
              transitions={data.transitions}
              pending={transition.isPending}
              onStep={(toStatus) => {
                const body = {
                  toStatus,
                  trackingNumber: trackingNumber || undefined,
                  carrier: carrier || undefined,
                };
                if (toStatus === 'REFUNDED') {
                  const online = data.paymentMethod && data.paymentMethod !== 'cod' && data.paymentStatus === 'PAID';
                  if (online) {
                    const note = window.prompt('Refunds are issued in the payment provider dashboard. Enter the provider refund reference:');
                    if (!note?.trim()) return;
                    body.note = note.trim().slice(0, 500);
                  } else if (!window.confirm(`Mark ${data.orderNumber} as refunded?`)) {
                    return;
                  }
                } else if (toStatus === 'PAID' && !window.confirm(`Mark ${data.orderNumber} as paid? This records that the cash was collected.`)) {
                  return;
                } else if (toStatus === 'CANCELLED' && !window.confirm(`Cancel ${data.orderNumber}? Reserved stock is released.`)) {
                  return;
                }
                transition.mutate(body);
              }}
            />
            {data.transitions?.includes('SHIPPED') ? (
              <>
                <div className="admin-field" style={{ marginTop: '0.85rem' }}>
                  <label>Tracking</label>
                  <input value={trackingNumber} onChange={(e) => setTrackingDraft(e.target.value)} />
                </div>
                <div className="admin-field">
                  <label>Carrier</label>
                  <input value={carrier} onChange={(e) => setCarrierDraft(e.target.value)} />
                </div>
                <p className="admin-muted">Saved when you mark the order shipped.</p>
              </>
            ) : null}
            {transition.error ? <p className="admin-error">{transition.error.message}</p> : null}
            {transition.isSuccess ? <p className="admin-muted">Status saved. Inventory updated.</p> : null}
          </div>
        </div>
      </div>
    </>
  );
}
