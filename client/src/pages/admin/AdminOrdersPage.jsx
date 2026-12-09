import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { ORDER_STATUS_LABEL, formatOrderDate, orderStatusLabel, paymentStatusLabel, statusTone } from '../../lib/orderStatus';
import { Notice, PageHeader, Pagination, TableState } from '../../components/admin/AdminUI';
import { OrderStepButtons } from '../../components/admin/OrderStepButtons';
import { useDebounced } from '../../components/admin/adminFormat';

function money(value) {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return `₹${amount.toFixed(2)}`;
}

export function AdminOrdersPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState(null);
  const search = useDebounced(q);
  const changeStatus = useMutation({
    mutationFn: ({ id, ...body }) => adminApi.transitionOrder(id, body),
    onSuccess: (_r, { toStatus }) => {
      setMsg({ tone: 'ok', text: toStatus === 'PAID' ? 'Marked as paid.' : `Order moved to ${orderStatusLabel(toStatus)}.` });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-inventory'] });
      qc.invalidateQueries({ queryKey: ['admin-metrics'] });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const params = Object.fromEntries(Object.entries({ status, q: search, from, to, page }).filter(([, v]) => v !== ''));
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-orders', params],
    queryFn: () => adminApi.orders(params),
    placeholderData: keepPreviousData,
  });
  const filter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  const onStatus = (order, toStatus) => {
    if (toStatus === order.status) return;
    const body = { id: order.id, toStatus };
    if (toStatus === 'REFUNDED') {
      const online = order.paymentMethod && order.paymentMethod !== 'cod' && order.paymentStatus === 'PAID';
      if (online) {
        const note = window.prompt('Refunds are issued in the payment provider dashboard. Enter the provider refund reference:');
        if (!note?.trim()) return;
        body.note = note.trim().slice(0, 500);
      } else if (!window.confirm(`Mark ${order.orderNumber} as refunded?`)) {
        return;
      }
    } else if (toStatus === 'PAID' && !window.confirm(`Mark ${order.orderNumber} as paid? This records that the cash was collected.`)) {
      return;
    } else if (toStatus === 'CANCELLED' && !window.confirm(`Cancel ${order.orderNumber}? Reserved stock is released.`)) {
      return;
    }
    changeStatus.mutate(body);
  };

  return (
    <>
      <PageHeader crumbs={[{ label: 'Orders' }]} title="Orders" description="Move an order with the coloured step. Cancel releases reserved stock. Cash on delivery can be marked paid when the cash is collected." />
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>
        {msg?.text}
      </Notice>
      <div className="admin-toolbar">
        <input className="admin-search" type="search" placeholder="Order number, email or name" value={q} onChange={filter(setQ)} aria-label="Search orders" />
        <input type="date" value={from} onChange={filter(setFrom)} aria-label="Placed from" />
        <input type="date" value={to} onChange={filter(setTo)} aria-label="Placed to" />
        <select value={status} onChange={filter(setStatus)} aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table admin-orders">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Pieces</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Shipping</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            <TableState
              colSpan={7}
              loading={isLoading}
              error={error}
              empty={!data?.items?.length}
              emptyText={status || search || from || to ? 'No orders match these filters.' : 'No orders yet.'}
            />
            {(data?.items || []).map((order) => (
              <tr key={order.id}>
                <td>
                  <Link to={`/admin/orders/${order.id}`} className="admin-mono">
                    {order.orderNumber}
                  </Link>
                  <p className="admin-muted" style={{ margin: '0.3rem 0 0' }}>
                    {formatOrderDate(order.placedAt)}
                  </p>
                  <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                    {order.itemCount} {order.itemCount === 1 ? 'piece' : 'pieces'}
                  </p>
                </td>
                <td>
                  <strong>{order.customerName || '—'}</strong>
                  <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>
                    {order.email}
                  </p>
                  {order.phone ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{order.phone}</p> : null}
                  {order.city ? (
                    <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                      {[order.city, order.state].filter(Boolean).join(', ')}
                    </p>
                  ) : null}
                </td>
                <td>
                  <div className="admin-order-stack">
                    {(order.items || []).map((item) => (
                      <div key={item.id || item.sku} className="admin-piece">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt="" className="admin-thumb" />
                        ) : (
                          <div className="admin-thumb" />
                        )}
                        <div>
                          <strong>{item.productName}</strong>
                          {item.productTitle ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{item.productTitle}</p> : null}
                          <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                            {[item.colourName, item.size].filter(Boolean).join(' / ') || '—'}
                            {item.quantity ? ` · Qty ${item.quantity}` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </td>
                <td>
                  <span className={`admin-badge ${statusTone(order.status)}`}>{orderStatusLabel(order.status)}</span>
                  {(order.requests?.length ? order.requests : order.aftercare?.type ? [{ id: 'legacy', type: order.aftercare.type, status: 'Requested' }] : []).map((request) => (
                    <p key={request.id} style={{ margin: '0.35rem 0 0', fontWeight: 700, letterSpacing: '0.04em' }}>
                      {request.type === 'return' ? 'RETURN REQUEST' : 'EXCHANGE REQUEST'}
                      {request.status ? ` · ${request.status}` : ''}
                    </p>
                  ))}
                  <OrderStepButtons
                    transitions={order.transitions}
                    pending={changeStatus.isPending}
                    onStep={(toStatus) => onStatus(order, toStatus)}
                  />
                  {order.statusReason ? (
                    <p className="admin-muted" style={{ margin: '0.4rem 0 0', maxWidth: '16rem' }}>
                      {order.statusReason}
                    </p>
                  ) : null}
                </td>
                <td>
                  <span className={`admin-badge ${statusTone(order.paymentStatus)}`}>
                    {paymentStatusLabel(order.paymentStatus)}
                  </span>
                  <p style={{ margin: '0.35rem 0 0' }}>{order.paymentLabel || '—'}</p>
                  {order.paidAt ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>Paid {formatOrderDate(order.paidAt)}</p> : null}
                </td>
                <td>
                  <p style={{ margin: 0 }}>{order.shippingLabel || '—'}</p>
                  {order.shippingEstimate ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{order.shippingEstimate}</p> : null}
                  <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{Number(order.shipping) ? money(order.shipping) : 'Free'}</p>
                  {order.trackingNumber ? (
                    <p className="admin-mono" style={{ margin: '0.25rem 0 0' }}>
                      {order.carrier ? `${order.carrier} · ` : ''}
                      {order.trackingNumber}
                    </p>
                  ) : null}
                </td>
                <td>
                  <strong>{money(order.grandTotal)}</strong>
                  {order.coupon?.code ? (
                    <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>
                      {order.coupon.code}
                      {Number(order.coupon.couponDiscount)
                        ? ` · −${money(order.coupon.couponDiscount)}`
                        : order.coupon.discountType === 'free_shipping'
                          ? ' · Free shipping'
                          : ''}
                    </p>
                  ) : null}
                  {Number(order.coupon?.onlineDiscount) ? (
                    <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                      Online 5% · −{money(order.coupon.onlineDiscount)}
                    </p>
                  ) : null}
                  <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>
                    <Link to={`/admin/orders/${order.id}`}>Open</Link>
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={data?.page || page} pageSize={data?.pageSize || 50} total={data?.total || 0} onPage={setPage} />
    </>
  );
}
