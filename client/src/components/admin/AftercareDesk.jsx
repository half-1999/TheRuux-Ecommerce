import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { formatOrderDate } from '../../lib/orderStatus';

function money(value) {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return `₹${amount.toFixed(2)}`;
}

function RequestCard({ orderId, request }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [revealed, setRevealed] = useState(null);
  const [message, setMessage] = useState('');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-order', orderId] });
    qc.invalidateQueries({ queryKey: ['admin-orders'] });
    qc.invalidateQueries({ queryKey: ['admin-aftercare'] });
    qc.invalidateQueries({ queryKey: ['admin-aftercare-summary'] });
    qc.invalidateQueries({ queryKey: ['admin-inventory'] });
  };

  const move = useMutation({
    mutationFn: (toStatus) => adminApi.transitionAftercare(orderId, request.id, { toStatus, note, reference }),
    onSuccess: () => {
      setMessage('');
      setNote('');
      refresh();
    },
    onError: (err) => setMessage(err.message || 'That update failed'),
  });

  const reveal = useMutation({
    mutationFn: () => adminApi.revealBank(orderId, request.id),
    onSuccess: (data) => {
      setRevealed(data);
      setMessage('');
    },
    onError: (err) => setMessage(err.message || 'The account could not be opened'),
  });

  return (
    <section className="admin-card" style={{ marginTop: '0.85rem' }}>
      <p style={{ fontWeight: 700, letterSpacing: '0.04em' }}>
        {request.type === 'return' ? 'RETURN REQUEST' : 'EXCHANGE REQUEST'} · {request.status}
      </p>
      {request.exchangeOrderNumber ? (
        <p style={{ marginTop: '0.35rem' }}>
          New order{' '}
          <Link to={`/admin/orders/${request.exchangeOrderId}`}>{request.exchangeOrderNumber}</Link>
        </p>
      ) : null}
      <p style={{ marginTop: '0.5rem' }}>{request.reason}</p>
      {request.comment ? <p className="admin-muted">Comment: {request.comment}</p> : null}
      <div className="admin-kv" style={{ marginTop: '0.75rem' }}>
        <div>
          <p className="admin-metric-label">Price on the order</p>
          <p>{money(request.listedPrice)}</p>
        </div>
        {request.type === 'return' ? (
          <>
            <div>
              <p className="admin-metric-label">Return charge</p>
              <p>{money(request.returnCharge)}</p>
            </div>
            <div>
              <p className="admin-metric-label">Refund</p>
              <p>{money(request.refundAmount)}{request.reviewRequired ? ' · review' : ''}</p>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="admin-metric-label">Replacement listed</p>
              <p>{request.replacement ? `${request.replacement.productName} · ${money(request.replacement.listedPrice)}` : '—'}</p>
              {request.replacement ? (
                <p className="admin-muted">{[request.replacement.colourName, request.replacement.size].filter(Boolean).join(' / ')}</p>
              ) : null}
            </div>
            <div>
              <p className="admin-metric-label">Difference</p>
              <p>{money(request.difference)}</p>
              <p className="admin-muted">
                {Number(request.customerPays) > 0 ? `Cashfree ${money(request.customerPays)} · ${request.exchangePaymentStatus}` : ''}
                {Number(request.bankRefund) > 0 ? `Bank refund ${money(request.bankRefund)}` : ''}
                {Number(request.customerPays) === 0 && Number(request.bankRefund) === 0 ? 'No payment' : ''}
              </p>
            </div>
          </>
        )}
        <div>
          <p className="admin-metric-label">Refund status</p>
          <p>{request.refundStatus || 'none'}</p>
          {request.refundReference ? <p className="admin-mono">{request.refundReference}</p> : null}
          {request.cashfreeOrderId ? <p className="admin-mono">{request.cashfreeOrderId}</p> : null}
        </div>
      </div>
      {request.bank ? (
        <div style={{ marginTop: '0.75rem' }}>
          <p className="admin-metric-label">{request.bank.last4 ? 'Bank refund' : 'UPI refund'}</p>
          {request.bank.last4 ? (
            <p>
              {request.bank.holder} · ending {request.bank.last4} · {request.bank.ifsc}
              {request.bank.upi ? ` · ${request.bank.upi}` : ''}
            </p>
          ) : (
            <p>{request.bank.upi}</p>
          )}
          {request.bank.last4 && revealed ? (
            <p className="admin-mono" style={{ marginTop: '0.35rem' }}>{revealed.accountNumber}</p>
          ) : request.bank.last4 ? (
            <button type="button" className="admin-btn admin-btn-sm" style={{ marginTop: '0.5rem' }} disabled={reveal.isPending} onClick={() => reveal.mutate()}>
              Reveal account
            </button>
          ) : null}
        </div>
      ) : null}
      {request.images?.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
          {request.images.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              <img src={url} alt="" style={{ width: 72, height: 96, objectFit: 'cover' }} />
            </a>
          ))}
        </div>
      ) : null}
      {request.history?.length ? (
        <ol className="admin-timeline" style={{ marginTop: '0.75rem' }}>
          {request.history.map((entry, index) => (
            <li key={`${entry.status}-${entry.at || index}`}>
              <span className="admin-timeline-icon" aria-hidden />
              <strong className="admin-timeline-status">{entry.status}</strong>
              <span className="admin-timeline-note">{entry.note || ''}</span>
              <span className="admin-timeline-time">{entry.at ? formatOrderDate(entry.at) : ''}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {request.transitions?.length ? (
        <div style={{ marginTop: '0.75rem' }}>
          {request.transitions.includes('Rejected') || request.transitions.includes('Refund Completed') ? (
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note or rejection reason" style={{ width: '100%', marginBottom: '0.5rem', minHeight: '2.5rem', padding: '0.4rem 0.6rem' }} />
          ) : null}
          {request.transitions.includes('Refund Completed') && Number(request.refundAmount || request.bankRefund) > 0 ? (
            <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Bank transfer reference" style={{ width: '100%', marginBottom: '0.5rem', minHeight: '2.5rem', padding: '0.4rem 0.6rem' }} />
          ) : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {request.transitions.map((status) => (
              <button key={status} type="button" className="admin-btn admin-btn-sm" disabled={move.isPending} onClick={() => move.mutate(status)}>
                {status}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {message ? <p style={{ marginTop: '0.5rem' }}>{message}</p> : null}
    </section>
  );
}

export function AftercareDesk({ orderId, requests }) {
  if (!requests?.length) return null;
  return (
    <div>
      {requests.map((request) => (
        <RequestCard key={request.id} orderId={orderId} request={request} />
      ))}
    </div>
  );
}
