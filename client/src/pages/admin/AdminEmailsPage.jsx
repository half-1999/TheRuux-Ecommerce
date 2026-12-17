import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { formatOrderDate } from '../../lib/orderStatus';
import { Notice, PageHeader, Pagination, TableState } from '../../components/admin/AdminUI';
import { useDebounced } from '../../components/admin/adminFormat';

const TESTS = [
  ['order-confirmed', 'Order confirmed'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
  ['refunded', 'Refund recorded'],
  ['aftercare-received', 'Exchange received'],
  ['password-reset', 'Password reset'],
];

export function AdminEmailsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [template, setTemplate] = useState('order-confirmed');
  const [msg, setMsg] = useState(null);
  const [preview, setPreview] = useState(null);
  const search = useDebounced(q);
  const params = { q: search, page };
  const logs = useQuery({
    queryKey: ['admin-emails', params],
    queryFn: () => adminApi.emails(params),
    placeholderData: keepPreviousData,
  });
  const config = useQuery({
    queryKey: ['admin-email-config'],
    queryFn: () => adminApi.emailConfig(),
  });
  const retry = useMutation({
    mutationFn: (id) => adminApi.retryEmail(id),
    onSuccess: () => {
      setMsg({ tone: 'ok', text: 'The email was sent again.' });
      qc.invalidateQueries({ queryKey: ['admin-emails'] });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const test = useMutation({
    mutationFn: () => adminApi.sendTestEmail(template),
    onSuccess: () => {
      setMsg({ tone: 'ok', text: 'A template test was sent to your admin email. The order number is SAMPLE.' });
      qc.invalidateQueries({ queryKey: ['admin-emails'] });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const openPreview = async (id) => {
    try {
      setPreview(await adminApi.emailPreview(id));
    } catch (err) {
      setMsg({ tone: 'error', text: err.message });
    }
  };
  const rows = logs.data?.items || [];

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Emails' }]}
        title="Emails"
        description="Transactional messages already sent. Status is sent or failed. Sender details come from the server environment and Settings."
      />
      {msg ? (
        <Notice tone={msg.tone} onClose={() => setMsg(null)}>
          {msg.text}
        </Notice>
      ) : null}
      <p className="admin-muted">
        From {config.data?.from || '—'}
        {config.data?.support ? ` · Support ${config.data.support}` : ''}
        {config.data?.provider ? ` · ${config.data.provider}` : ''}
      </p>
      <div className="admin-toolbar">
        <input
          className="admin-search"
          type="search"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setPage(1);
          }}
          placeholder="Order number or email"
          aria-label="Search emails"
        />
        <select value={template} onChange={(event) => setTemplate(event.target.value)} aria-label="Template test">
          {TESTS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <button type="button" className="admin-btn" disabled={test.isPending} onClick={() => test.mutate()}>
          Send test to me
        </button>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table admin-orders">
          <thead>
            <tr>
              <th>When</th>
              <th>To</th>
              <th>Subject</th>
              <th>Order</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <TableState
              colSpan={6}
              loading={logs.isLoading}
              error={logs.error}
              empty={!rows.length}
              emptyText="No emails yet."
            />
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{formatOrderDate(row.createdAt)}</td>
                <td>{row.to}</td>
                <td>
                  {row.subject}
                  <span className="admin-muted"> · {row.type}</span>
                  {row.error ? <span className="admin-muted"> · {row.error}</span> : null}
                </td>
                <td>{row.orderNumber || '—'}</td>
                <td>{row.status}</td>
                <td>
                  <button type="button" className="admin-btn" onClick={() => openPreview(row.id)}>Preview</button>
                  {row.status === 'failed' ? (
                    <button type="button" className="admin-btn" disabled={retry.isPending} onClick={() => retry.mutate(row.id)}>
                      Retry
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={logs.data?.page || page} pageSize={logs.data?.pageSize || 25} total={logs.data?.total || 0} onPage={setPage} />
      {preview ? (
        <div
          role="presentation"
          onClick={() => setPreview(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(20,20,20,0.45)', zIndex: 40, display: 'grid', placeItems: 'center', padding: '1.5rem' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Email preview"
            onClick={(event) => event.stopPropagation()}
            style={{ width: 'min(720px, 100%)', background: '#fffcf7', padding: '1rem', maxHeight: '90vh', overflow: 'auto' }}
          >
          <button type="button" className="admin-btn" onClick={() => setPreview(null)}>Close</button>
          <p>{preview.subject}</p>
          {preview.html ? (
            <iframe title="Email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', minHeight: '32rem', border: '1px solid #E8E6E0', background: '#F7F6F2' }} />
          ) : (
            <pre>{preview.text || 'This message was not stored.'}</pre>
          )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
