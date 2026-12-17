import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { Notice, PageHeader, Pagination, TableState } from '../../components/admin/AdminUI';
import { useDebounced } from '../../components/admin/adminFormat';
import { formatOrderDate } from '../../lib/orderStatus';

const RETURN_STATUSES = [
  'Requested',
  'Under Review',
  'Approved',
  'Pickup Scheduled',
  'Product Picked Up',
  'Product Received',
  'Quality Check',
  'Quality Check Passed',
  'Quality Check Failed',
  'Refund Processing',
  'Refund Completed',
  'Rejected',
];

const EXCHANGE_STATUSES = [
  'Requested',
  'Under Review',
  'Approved',
  'Pickup Scheduled',
  'Product Picked Up',
  'Product Received',
  'Quality Check',
  'Quality Check Passed',
  'Quality Check Failed',
  'Exchange Payment Pending',
  'Exchange Processing',
  'Exchange Shipped',
  'Exchange Completed',
  'Refund Processing',
  'Refund Completed',
  'Rejected',
];

const STEP = {
  'Under Review': ['info', 'Review'],
  Approved: ['ok', 'Approve'],
  'Pickup Scheduled': ['info', 'Schedule pickup'],
  'Product Picked Up': ['info', 'Mark picked up'],
  'Product Received': ['info', 'Mark received'],
  'Quality Check': ['info', 'Start quality check'],
  'Quality Check Passed': ['ok', 'Quality passed'],
  'Quality Check Failed': ['danger', 'Quality failed'],
  'Refund Processing': ['warn', 'Start refund'],
  'Refund Completed': ['ok', 'Complete refund'],
  'Exchange Payment Pending': ['warn', 'Await payment'],
  'Exchange Processing': ['info', 'Start exchange'],
  'Exchange Shipped': ['info', 'Mark shipped'],
  'Exchange Completed': ['ok', 'Complete exchange'],
  Rejected: ['danger', 'Reject'],
};

function money(value) {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return `₹${amount.toFixed(2)}`;
}

function requestTone(status) {
  if (['Approved', 'Quality Check Passed', 'Refund Completed', 'Exchange Completed'].includes(status)) return 'ok';
  if (['Rejected', 'Quality Check Failed'].includes(status)) return 'danger';
  if (['Requested', 'Under Review', 'Refund Processing', 'Exchange Payment Pending'].includes(status)) return 'warn';
  return 'info';
}

function StepButtons({ transitions = [], pending, onStep }) {
  if (!transitions.length) return <p className="admin-muted">No further steps.</p>;
  return (
    <div className="admin-step-row">
      {transitions.map((status) => {
        const [tone, label] = STEP[status] || ['info', status];
        return (
          <button
            key={status}
            type="button"
            className={`admin-btn admin-btn-sm admin-btn-${tone}`}
            disabled={pending}
            onClick={() => onStep(status)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function AftercareQueue({ type }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState(null);
  const search = useDebounced(q);
  const params = Object.fromEntries(Object.entries({ type, status, q: search, page }).filter(([, value]) => value !== ''));
  const move = useMutation({
    mutationFn: ({ orderId, id, ...body }) => adminApi.transitionAftercare(orderId, id, body),
    onSuccess: (_result, { toStatus }) => {
      setMsg({ tone: 'ok', text: `Moved to ${toStatus}.` });
      qc.invalidateQueries({ queryKey: ['admin-aftercare'] });
      qc.invalidateQueries({ queryKey: ['admin-aftercare-summary'] });
      qc.invalidateQueries({ queryKey: ['admin-orders'] });
      qc.invalidateQueries({ queryKey: ['admin-inventory'] });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-aftercare', params],
    queryFn: () => adminApi.aftercare(params),
    placeholderData: keepPreviousData,
  });
  const statuses = type === 'exchange' ? EXCHANGE_STATUSES : RETURN_STATUSES;
  const title = type === 'exchange' ? 'Exchanges' : 'Returns';
  const filter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const onStep = (request, toStatus) => {
    const body = { orderId: request.orderId, id: request.id, toStatus };
    if (toStatus === 'Rejected') {
      const note = window.prompt(`Reject the ${type} for ${request.orderNumber}? Enter a short reason:`);
      if (!note || note.trim().length < 3) return;
      body.note = note.trim().slice(0, 500);
    } else if (toStatus === 'Refund Completed') {
      const payout = Number(request.type === 'return' ? request.refundAmount : request.bankRefund) || 0;
      if (payout > 0) {
        const reference = window.prompt('Enter the bank transfer reference:');
        if (!reference || reference.trim().length < 4) return;
        body.reference = reference.trim().slice(0, 80);
      } else if (!window.confirm(`Complete the refund for ${request.orderNumber}? Nothing is payable.`)) {
        return;
      }
    } else if (toStatus === 'Quality Check Failed' && !window.confirm(`Mark the quality check failed for ${request.orderNumber}?`)) {
      return;
    }
    move.mutate(body);
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: title }]}
        title={title}
        description={
          type === 'exchange'
            ? 'Move an exchange with the coloured step. Approval opens a new order. Reject needs a short reason.'
            : 'Move a return with the coloured step. Reject needs a short reason. A completed refund needs the bank transfer reference.'
        }
      />
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>
        {msg?.text}
      </Notice>
      <div className="admin-toolbar">
        <input className="admin-search" type="search" placeholder="Order number" value={q} onChange={filter(setQ)} aria-label="Search by order number" />
        <select value={status} onChange={filter(setStatus)} aria-label="Request status">
          <option value="">All statuses</option>
          {statuses.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table admin-requests">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Piece</th>
              <th>Status</th>
              <th>{type === 'exchange' ? 'Exchange' : 'Refund'}</th>
            </tr>
          </thead>
          <tbody>
            <TableState
              colSpan={5}
              loading={isLoading}
              error={error}
              empty={!data?.items?.length}
              emptyText={status || search ? 'No requests match these filters.' : `No ${title.toLowerCase()} yet.`}
            />
            {(data?.items || []).map((request) => (
              <tr key={request.id}>
                <td>
                  <Link to={`/admin/orders/${request.orderId}`} className="admin-mono">
                    {request.orderNumber}
                  </Link>
                  <p className="admin-muted" style={{ margin: '0.3rem 0 0' }}>
                    {request.createdAt ? formatOrderDate(request.createdAt) : '—'}
                  </p>
                </td>
                <td>
                  <strong>{request.customerName || '—'}</strong>
                  <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>{request.email || '—'}</p>
                  {request.phone ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{request.phone}</p> : null}
                  {request.city ? (
                    <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                      {[request.city, request.state].filter(Boolean).join(', ')}
                    </p>
                  ) : null}
                </td>
                <td>
                  <div className="admin-piece">
                    {request.imageUrl ? <img src={request.imageUrl} alt="" className="admin-thumb" /> : <div className="admin-thumb" />}
                    <div>
                      <strong>{request.productName || 'Piece'}</strong>
                      {request.productTitle ? <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>{request.productTitle}</p> : null}
                      <p className="admin-muted" style={{ margin: '0.15rem 0 0' }}>
                        {[request.colourName, request.size].filter(Boolean).join(' / ') || '—'}
                        {request.quantity ? ` · Qty ${request.quantity}` : ''}
                      </p>
                      {request.sku ? <p className="admin-mono" style={{ margin: '0.15rem 0 0' }}>{request.sku}</p> : null}
                    </div>
                  </div>
                </td>
                <td>
                  <span className={`admin-badge ${requestTone(request.status)}`}>{request.status}</span>
                  {request.reason ? (
                    <p className="admin-muted" style={{ margin: '0.4rem 0 0', maxWidth: '16rem' }}>{request.reason}</p>
                  ) : null}
                  <StepButtons
                    transitions={request.transitions}
                    pending={move.isPending}
                    onStep={(toStatus) => onStep(request, toStatus)}
                  />
                </td>
                <td>
                  {type === 'return' ? (
                    <>
                      <strong>{money(request.refundAmount)}</strong>
                      {request.reviewRequired ? <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>Needs review</p> : null}
                      <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>Charge {money(request.returnCharge)}</p>
                    </>
                  ) : (
                    <>
                      <strong>{Number(request.customerPays) > 0 ? `Due ${money(request.customerPays)}` : Number(request.bankRefund) > 0 ? `Refund ${money(request.bankRefund)}` : 'No payment'}</strong>
                      {request.replacement?.productName ? (
                        <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>
                          {request.replacement.productName}
                          {request.replacement.size || request.replacement.colourName
                            ? ` · ${[request.replacement.colourName, request.replacement.size].filter(Boolean).join(' / ')}`
                            : ''}
                        </p>
                      ) : null}
                      {request.exchangeOrderNumber ? (
                        <p style={{ margin: '0.2rem 0 0' }}>
                          <Link to={`/admin/orders/${request.exchangeOrderId}`}>{request.exchangeOrderNumber}</Link>
                        </p>
                      ) : null}
                    </>
                  )}
                  <p className="admin-muted" style={{ margin: '0.2rem 0 0' }}>
                    <Link to={`/admin/orders/${request.orderId}`}>Open</Link>
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={data?.page || page} pageSize={data?.pageSize || 25} total={data?.total || 0} onPage={setPage} />
    </>
  );
}

export function AdminReturnsPage() {
  return <AftercareQueue type="return" />;
}

export function AdminExchangesPage() {
  return <AftercareQueue type="exchange" />;
}
