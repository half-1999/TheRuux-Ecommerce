import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { AftercareDesk } from '../../components/admin/AftercareDesk';
import { Notice, PageHeader, Pagination } from '../../components/admin/AdminUI';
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

function AftercareQueue({ type }) {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const params = Object.fromEntries(Object.entries({ type, status, q: search, page }).filter(([, value]) => value !== ''));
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

  return (
    <>
      <PageHeader
        crumbs={[{ label: title }]}
        title={title}
        description={
          type === 'exchange'
            ? 'Exchange requests sent by customers. Approve, inspect, and move each request from here.'
            : 'Return requests sent by customers. Approve, inspect, and refund each request from here.'
        }
      />
      {error ? <Notice tone="error">{error.message}</Notice> : null}
      <div className="admin-toolbar">
        <input className="admin-search" type="search" placeholder="Order number" value={q} onChange={filter(setQ)} aria-label="Search by order number" />
        <select value={status} onChange={filter(setStatus)} aria-label="Request status">
          <option value="">All statuses</option>
          {statuses.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>
      {isLoading && !data ? <p className="admin-muted">Loading…</p> : null}
      {!isLoading && !data?.items?.length ? (
        <p className="admin-muted">{type === 'exchange' ? 'No exchange requests yet.' : 'No return requests yet.'}</p>
      ) : null}
      {data?.items?.map((request) => (
        <div key={request.id}>
          <p style={{ margin: '1.1rem 0 0' }}>
            <Link to={`/admin/orders/${request.orderId}`}>{request.orderNumber}</Link>
            {' · '}
            {request.productName || 'Piece'}
            {request.colourName || request.size ? ` · ${[request.colourName, request.size].filter(Boolean).join(' / ')}` : ''}
            {request.sku ? ` · ${request.sku}` : ''}
          </p>
          <p className="admin-muted">
            {request.email || '—'}
            {request.createdAt ? ` · ${formatOrderDate(request.createdAt)}` : ''}
          </p>
          <AftercareDesk orderId={request.orderId} requests={[request]} />
        </div>
      ))}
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
