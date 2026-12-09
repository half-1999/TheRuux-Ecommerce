import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/client';
import { Dialog, Field, Notice, PageHeader, Pagination, TableState } from '../../components/admin/AdminUI';
import { fmtDate, fmtInr, useDebounced } from '../../components/admin/adminFormat';

const STATUS = {
  new: 'New',
  in_progress: 'In progress',
  waiting: 'Waiting for customer',
  resolved: 'Resolved',
  closed: 'Closed',
  read: 'Read',
  archived: 'Archived',
};
const CATEGORY = {
  order: 'Order Related',
  product: 'Product Information',
  size: 'Size & Fitting',
  shipping: 'Shipping & Delivery',
  returns: 'Returns & Refunds',
  payment: 'Payment Issues',
  general: 'General Inquiry',
  other: 'Other',
};
const AUDIENCE = {
  all: 'All customers',
  birthday: 'Birthday',
  anniversary: 'Wedding anniversary',
  first_order: 'First order',
  returning: 'Returning customers',
};
const CAMPAIGN = {
  custom: 'Custom',
  birthday: 'Birthday',
  anniversary: 'Wedding anniversary',
  first_order: 'First order',
  returning: 'Returning customer',
  festival: 'Festival',
  seasonal: 'Seasonal',
};

const badge = (status) => (status === 'resolved' ? 'ok' : status === 'new' ? 'warn' : status === 'closed' || status === 'archived' ? 'danger' : '');

function Cards({ items }) {
  return (
    <div className="admin-grid-metrics" style={{ marginBottom: '1rem' }}>
      {items.map((item) => (
        <div key={item.label} className="admin-card">
          <div className="admin-metric-label">{item.label}</div>
          <div className="admin-metric-value">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

export function AdminQueriesPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const { id: routeId } = useParams();
  const [openId, setOpenId] = useState(routeId || null);
  useEffect(() => setOpenId(routeId || null), [routeId]);
  const search = useDebounced(q);
  const list = useQuery({
    queryKey: ['admin-queries', search, status, category, from, to, sort, page],
    queryFn: () => adminApi.queries({ q: search, status, category, from, to, sort, page }),
  });
  const summary = list.data?.summary;

  return (
    <>
      <PageHeader title="Contact Queries" description="Notes sent from the storefront contact form." />
      <Cards
        items={[
          { label: 'Total', value: summary?.total ?? '—' },
          { label: 'New', value: summary?.new ?? '—' },
          { label: 'In progress', value: summary?.inProgress ?? '—' },
          { label: 'Waiting', value: summary?.pending ?? '—' },
          { label: 'Resolved', value: summary?.resolved ?? '—' },
        ]}
      />
      <div className="admin-card" style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <input value={q} placeholder="Name, email, subject, or ID" onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {Object.entries(CATEGORY).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From" />
        <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To" />
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
        </select>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Query</th><th>Customer</th><th>Category</th><th>Subject</th><th>Status</th><th>Assigned</th><th></th>
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={7} loading={list.isLoading} error={list.error} empty={!list.data?.items?.length} emptyText="No queries yet." />
            {(list.data?.items || []).map((row) => (
              <tr key={row.id}>
                <td><span className="admin-mono">{row.reference || '—'}</span><div className="admin-muted">{fmtDate(row.createdAt)}</div></td>
                <td>{row.name}<div className="admin-muted">{row.email}</div>{row.phone ? <div className="admin-muted">{row.phone}</div> : null}</td>
                <td>{CATEGORY[row.category] || row.category}</td>
                <td>{row.subject || '—'}{row.orderNumber ? <div className="admin-muted">{row.orderNumber}</div> : null}</td>
                <td><span className={`admin-badge ${badge(row.status)}`}>{STATUS[row.status] || row.status}</span></td>
                <td>{row.assignedName || '—'}</td>
                <td><button type="button" className="admin-btn admin-btn-sm" onClick={() => setOpenId(row.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={list.data?.page} pageSize={list.data?.pageSize} total={list.data?.total} onPage={setPage} />
      <QueryDialog
        id={openId}
        onClose={() => {
          setOpenId(null);
          qc.invalidateQueries({ queryKey: ['admin-queries'] });
          qc.invalidateQueries({ queryKey: ['admin-engagement-summary'] });
        }}
      />
    </>
  );
}

function QueryDialog({ id, onClose }) {
  const detail = useQuery({ queryKey: ['admin-query', id], queryFn: () => adminApi.query(id), enabled: Boolean(id) });
  const staff = useQuery({ queryKey: ['admin-staff'], queryFn: adminApi.staff, enabled: Boolean(id) });
  const [status, setStatus] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [note, setNote] = useState('');
  const [reply, setReply] = useState('');
  const [msg, setMsg] = useState(null);
  const row = detail.data;
  useEffect(() => {
    if (!row) return;
    setStatus(row.status);
    setAssignedTo(row.assignedTo || '');
  }, [row]);
  const save = useMutation({
    mutationFn: (body) => adminApi.updateQuery(id, body),
    onSuccess: () => {
      detail.refetch();
      setNote('');
      setReply('');
      setMsg({ tone: 'ok', text: 'Query updated.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const remove = useMutation({
    mutationFn: () => adminApi.deleteQuery(id),
    onSuccess: onClose,
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });

  return (
    <Dialog
      open={Boolean(id)}
      wide
      title={row?.reference || 'Query'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="admin-btn" onClick={onClose}>Close</button>
          <button
            type="button"
            className="admin-btn"
            onClick={() => {
              if (window.confirm('Delete this query?')) remove.mutate();
            }}
          >
            Delete
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            disabled={save.isPending}
            onClick={() => save.mutate({
              status: status || row?.status,
              assignedTo,
              note: note.trim() || undefined,
              reply: reply.trim() || undefined,
            })}
          >
            Save
          </button>
        </>
      }
    >
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>{msg?.text}</Notice>
      {detail.isLoading ? <p className="admin-muted">Loading…</p> : null}
      {row ? (
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <p><strong>{row.name}</strong> · {row.email}{row.phone ? ` · ${row.phone}` : ''}</p>
          <p>{CATEGORY[row.category] || row.category}{row.orderNumber ? ` · ${row.orderNumber}` : ''}</p>
          {row.orderId ? <p><Link to={`/admin/orders/${row.orderId}`}>Open order {row.orderNumber}</Link></p> : null}
          <p style={{ whiteSpace: 'pre-wrap' }}><strong>{row.subject}</strong>{'\n'}{row.message}</p>
          <Field label="Status">
            {(fid) => (
              <select id={fid} value={status || row.status} onChange={(e) => setStatus(e.target.value)}>
                {Object.entries(STATUS).filter(([key]) => !['read', 'archived'].includes(key) || key === row.status).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Assign">
            {(fid) => (
              <select id={fid} value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                <option value="">Unassigned</option>
                {(staff.data?.items || []).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="Internal note" hint="Customers never see this.">
            {(fid) => <textarea id={fid} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <Field label="Reply to customer">
            {(fid) => <textarea id={fid} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />}
          </Field>
          <div>
            <h3>History</h3>
            {(row.history || []).map((entry, index) => (
              <p key={`${entry.at}-${index}`} className="admin-muted">{fmtDate(entry.at)} · {entry.byName} · {entry.note}</p>
            ))}
            {(row.notes || []).map((entry, index) => (
              <p key={`note-${index}`}><strong>Note</strong> · {entry.authorName}: {entry.body}</p>
            ))}
            {(row.replies || []).map((entry, index) => (
              <p key={`reply-${index}`}><strong>Reply</strong> · {entry.authorName}: {entry.body}</p>
            ))}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

export function AdminCelebrationsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [range, setRange] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState(null);
  const search = useDebounced(q);
  const list = useQuery({
    queryKey: ['admin-celebrations', search, kind, range, page],
    queryFn: () => adminApi.celebrations({ q: search, kind, range, page }),
  });
  const saveAuto = useMutation({
    mutationFn: adminApi.setCelebrationAutomation,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-celebrations'] });
      setMsg({ tone: 'ok', text: 'Automation saved.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const run = useMutation({
    mutationFn: adminApi.runCelebrations,
    onSuccess: (data) => setMsg({ tone: 'ok', text: `Sent ${data.sent} greeting${data.sent === 1 ? '' : 's'}.` }),
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const greet = useMutation({
    mutationFn: ({ userId, kind: greetKind }) => adminApi.greet(userId, greetKind),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-celebrations'] });
      setMsg({ tone: 'ok', text: 'Greeting sent.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const auto = list.data?.automation || { birthdayEmails: false, anniversaryEmails: false };

  return (
    <>
      <PageHeader
        title="Customer Celebrations"
        description="Birthdays and wedding anniversaries saved on customer accounts. Messages go only to customers who opted in."
        actions={<button type="button" className="admin-btn" disabled={run.isPending} onClick={() => run.mutate()}>Send due greetings</button>}
      />
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>{msg?.text}</Notice>
      <section className="admin-card" style={{ marginBottom: '0.75rem' }}>
        <h2>Automation</h2>
        <p className="admin-muted">When enabled, a greeting is sent on the day, once per customer each year. The server checks about once an hour.</p>
        <label style={{ display: 'flex', gap: '0.5rem', margin: '0.6rem 0' }}>
          <input type="checkbox" checked={auto.birthdayEmails} onChange={(e) => saveAuto.mutate({ ...auto, birthdayEmails: e.target.checked })} />
          Birthday emails
        </label>
        <label style={{ display: 'flex', gap: '0.5rem' }}>
          <input type="checkbox" checked={auto.anniversaryEmails} onChange={(e) => saveAuto.mutate({ ...auto, anniversaryEmails: e.target.checked })} />
          Anniversary emails
        </label>
      </section>
      <div className="admin-card" style={{ marginBottom: '0.75rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <input value={q} placeholder="Name or email" onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="">All celebrations</option>
          <option value="birthday">Birthdays</option>
          <option value="anniversary">Anniversaries</option>
        </select>
        <select value={range} onChange={(e) => { setRange(e.target.value); setPage(1); }}>
          <option value="today">Today</option>
          <option value="week">This week</option>
          <option value="month">This month</option>
          <option value="upcoming">Upcoming year</option>
        </select>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Customer</th><th>Birthday</th><th>Anniversary</th><th>Next</th><th>Days</th><th>Sent</th><th></th>
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={7} loading={list.isLoading} error={list.error} empty={!list.data?.items?.length} emptyText="No celebration dates on customer accounts yet." />
            {(list.data?.items || []).map((row) => (
              <tr key={`${row.userId}-${row.kind}`}>
                <td><Link to={`/admin/customers/${row.userId}`}>{row.name}</Link><div className="admin-muted">{row.email}</div></td>
                <td>{row.birthday || '—'}</td>
                <td>{row.anniversary || '—'}</td>
                <td>{row.kind === 'birthday' ? 'Birthday' : 'Anniversary'} · {row.nextDate}</td>
                <td>{row.daysRemaining === 0 ? 'Today' : row.daysRemaining}</td>
                <td>{row.sent}{row.lastSentAt ? <div className="admin-muted">{fmtDate(row.lastSentAt)}</div> : null}</td>
                <td>
                  <button type="button" className="admin-btn admin-btn-sm" disabled={!row.marketingConsent || greet.isPending} onClick={() => greet.mutate({ userId: row.userId, kind: row.kind })}>
                    {row.marketingConsent ? 'Send greeting' : 'No consent'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={list.data?.page} pageSize={list.data?.pageSize} total={list.data?.total} onPage={setPage} />
    </>
  );
}

const emptyOffer = {
  name: '', title: '', description: '', code: '', discountType: 'percent', value: 10, minOrder: 0, maxDiscount: 0,
  startsAt: '', endsAt: '', usageLimit: 0, perCustomerLimit: 1, productIds: [], categoryIds: [], audience: 'all', campaign: 'custom', status: 'active',
};

const toLocal = (value) => (value ? new Date(value).toISOString().slice(0, 16) : '');

export function AdminOffersPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState(null);
  const search = useDebounced(q);
  const list = useQuery({ queryKey: ['admin-offers', search, status, page], queryFn: () => adminApi.offersAdmin({ q: search, status, page }) });
  const categories = useQuery({ queryKey: ['admin-categories'], queryFn: adminApi.categories, enabled: Boolean(draft) });
  const products = useQuery({ queryKey: ['admin-products-picker'], queryFn: () => adminApi.products({ pageSize: 100 }), enabled: Boolean(draft) });
  const save = useMutation({
    mutationFn: (body) => (body.id ? adminApi.updateOffer(body.id, body) : adminApi.saveOffer(body)),
    onSuccess: () => {
      setDraft(null);
      qc.invalidateQueries({ queryKey: ['admin-offers'] });
      qc.invalidateQueries({ queryKey: ['admin-engagement-summary'] });
      setMsg({ tone: 'ok', text: 'Offer saved.' });
    },
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const toggle = useMutation({
    mutationFn: ({ id, next }) => adminApi.setOfferStatus(id, next),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-offers'] }),
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const remove = useMutation({
    mutationFn: adminApi.deleteOffer,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-offers'] }),
    onError: (err) => setMsg({ tone: 'error', text: err.message }),
  });
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const toggleId = (key, id) => setDraft((current) => ({
    ...current,
    [key]: current[key].includes(id) ? current[key].filter((item) => item !== id) : [...current[key], id],
  }));

  return (
    <>
      <PageHeader
        title="Offers & Discounts"
        description="One coupon code per offer. Checkout checks the code, dates, cart, and limits on the server."
        actions={<button type="button" className="admin-btn admin-btn-primary" onClick={() => setDraft({ ...emptyOffer })}>New offer</button>}
      />
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>{msg?.text}</Notice>
      <div className="admin-card" style={{ marginBottom: '0.75rem', display: 'flex', gap: '0.6rem' }}>
        <input value={q} placeholder="Name or code" onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Active and inactive</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Offer</th><th>Code</th><th>Discount</th><th>Used</th><th>Ends</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            <TableState colSpan={7} loading={list.isLoading} error={list.error} empty={!list.data?.items?.length} emptyText="No offers yet." />
            {(list.data?.items || []).map((offer) => (
              <tr key={offer.id}>
                <td>{offer.name}<div className="admin-muted">{CAMPAIGN[offer.campaign]} · {AUDIENCE[offer.audience]}</div></td>
                <td className="admin-mono">{offer.code}</td>
                <td>{offer.discountType === 'percent' ? `${offer.value}%` : offer.discountType === 'fixed' ? fmtInr(offer.value) : 'Free shipping'}</td>
                <td>{offer.usageCount}{offer.usageLimit ? ` / ${offer.usageLimit}` : ''}</td>
                <td>{offer.endsAt ? fmtDate(offer.endsAt) : '—'}{offer.expiringSoon ? <div className="admin-muted">Ending soon</div> : null}</td>
                <td><span className={`admin-badge ${offer.status === 'active' ? 'ok' : ''}`}>{offer.status}</span></td>
                <td style={{ display: 'flex', gap: '0.35rem' }}>
                  <button type="button" className="admin-btn admin-btn-sm" onClick={() => setDraft({ ...offer, startsAt: toLocal(offer.startsAt), endsAt: toLocal(offer.endsAt) })}>Edit</button>
                  <button type="button" className="admin-btn admin-btn-sm" onClick={() => toggle.mutate({ id: offer.id, next: offer.status === 'active' ? 'inactive' : 'active' })}>{offer.status === 'active' ? 'Pause' : 'Activate'}</button>
                  <button type="button" className="admin-btn admin-btn-sm" onClick={() => { if (window.confirm('Delete this unused offer?')) remove.mutate(offer.id); }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={list.data?.page} pageSize={list.data?.pageSize} total={list.data?.total} onPage={setPage} />
      <Dialog open={Boolean(draft)} wide title={draft?.id ? 'Edit offer' : 'New offer'} onClose={() => setDraft(null)} footer={
        <>
          <button type="button" className="admin-btn" onClick={() => setDraft(null)}>Cancel</button>
          <button type="button" className="admin-btn admin-btn-primary" disabled={save.isPending} onClick={() => save.mutate(draft)}>Save</button>
        </>
      }>
        {draft ? (
          <div className="admin-row">
            <div>
              <Field label="Name">{(fid) => <input id={fid} value={draft.name} onChange={(e) => set('name', e.target.value)} />}</Field>
              <Field label="Title">{(fid) => <input id={fid} value={draft.title} onChange={(e) => set('title', e.target.value)} />}</Field>
              <Field label="Description">{(fid) => <textarea id={fid} rows={3} value={draft.description} onChange={(e) => set('description', e.target.value)} />}</Field>
              <Field label="Coupon code">{(fid) => <input id={fid} value={draft.code} onChange={(e) => set('code', e.target.value.toUpperCase())} />}</Field>
              <Field label="Discount type">{(fid) => (
                <select id={fid} value={draft.discountType} onChange={(e) => set('discountType', e.target.value)}>
                  <option value="percent">Percentage</option>
                  <option value="fixed">Fixed amount</option>
                  <option value="free_shipping">Free shipping</option>
                </select>
              )}</Field>
              {draft.discountType !== 'free_shipping' ? <Field label="Value">{(fid) => <input id={fid} type="number" value={draft.value} onChange={(e) => set('value', Number(e.target.value))} />}</Field> : null}
              <Field label="Minimum order (INR)">{(fid) => <input id={fid} type="number" value={draft.minOrder} onChange={(e) => set('minOrder', Number(e.target.value))} />}</Field>
              <Field label="Maximum discount (0 for none)">{(fid) => <input id={fid} type="number" value={draft.maxDiscount} onChange={(e) => set('maxDiscount', Number(e.target.value))} />}</Field>
            </div>
            <div>
              <Field label="Starts">{(fid) => <input id={fid} type="datetime-local" value={draft.startsAt || ''} onChange={(e) => set('startsAt', e.target.value)} />}</Field>
              <Field label="Ends">{(fid) => <input id={fid} type="datetime-local" value={draft.endsAt || ''} onChange={(e) => set('endsAt', e.target.value)} />}</Field>
              <Field label="Total uses (0 for unlimited)">{(fid) => <input id={fid} type="number" value={draft.usageLimit} onChange={(e) => set('usageLimit', Number(e.target.value))} />}</Field>
              <Field label="Uses per customer">{(fid) => <input id={fid} type="number" value={draft.perCustomerLimit} onChange={(e) => set('perCustomerLimit', Number(e.target.value))} />}</Field>
              <Field label="Audience">{(fid) => (
                <select id={fid} value={draft.audience} onChange={(e) => set('audience', e.target.value)}>
                  {Object.entries(AUDIENCE).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              )}</Field>
              <Field label="Campaign">{(fid) => (
                <select id={fid} value={draft.campaign} onChange={(e) => set('campaign', e.target.value)}>
                  {Object.entries(CAMPAIGN).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              )}</Field>
              <Field label="Categories" hint="Leave empty to allow every category.">
                {() => (
                  <div style={{ maxHeight: 140, overflow: 'auto' }}>
                    {(categories.data?.items || []).map((category) => (
                      <label key={category.id} style={{ display: 'flex', gap: '0.4rem' }}>
                        <input type="checkbox" checked={draft.categoryIds.includes(category.id)} onChange={() => toggleId('categoryIds', category.id)} />
                        {category.name}
                      </label>
                    ))}
                  </div>
                )}
              </Field>
              <Field label="Products" hint="Leave empty to allow every product. The list shows 100 products.">
                {() => (
                  <div style={{ maxHeight: 160, overflow: 'auto' }}>
                    {(products.data?.items || []).map((product) => (
                      <label key={product.id} style={{ display: 'flex', gap: '0.4rem' }}>
                        <input type="checkbox" checked={draft.productIds.includes(product.id)} onChange={() => toggleId('productIds', product.id)} />
                        {product.name}
                      </label>
                    ))}
                  </div>
                )}
              </Field>
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

export function AdminRedemptionsPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const offers = useQuery({ queryKey: ['admin-offers-all'], queryFn: () => adminApi.offersAdmin({ pageSize: 100 }) });
  const [offerId, setOfferId] = useState('');
  const list = useQuery({
    queryKey: ['admin-redemptions', search, status, from, to, offerId, page],
    queryFn: () => adminApi.redemptions({ q: search, status, from, to, offerId, page }),
  });

  return (
    <>
      <PageHeader title="Coupon Redemptions" description="Reserved at checkout, redeemed when the order is placed, released if payment does not complete." />
      <div className="admin-card" style={{ marginBottom: '0.75rem', display: 'grid', gap: '0.6rem', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <input value={q} placeholder="Code, email, or order" onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select value={offerId} onChange={(e) => { setOfferId(e.target.value); setPage(1); }}>
          <option value="">All offers</option>
          {(offers.data?.items || []).map((offer) => <option key={offer.id} value={offer.id}>{offer.code}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          <option value="reserved">Reserved</option>
          <option value="redeemed">Redeemed</option>
          <option value="void">Void</option>
        </select>
        <input type="date" value={from} aria-label="From" onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" value={to} aria-label="To" onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Code</th><th>Offer</th><th>Customer</th><th>Order</th><th>Amount</th><th>Discount</th><th>Status</th><th>Date</th></tr>
          </thead>
          <tbody>
            <TableState colSpan={8} loading={list.isLoading} error={list.error} empty={!list.data?.items?.length} emptyText="No redemptions yet." />
            {(list.data?.items || []).map((row) => (
              <tr key={row.id}>
                <td className="admin-mono">{row.code}</td>
                <td>{row.offerName}</td>
                <td>{row.customerName || '—'}<div className="admin-muted">{row.email}</div></td>
                <td>{row.orderId ? <Link to={`/admin/orders/${row.orderId}`}>{row.orderNumber}</Link> : row.orderNumber}</td>
                <td>{fmtInr(row.orderAmount)}</td>
                <td>{fmtInr(row.discount)}</td>
                <td><span className={`admin-badge ${row.status === 'redeemed' ? 'ok' : row.status === 'void' ? 'danger' : 'warn'}`}>{row.status}</span></td>
                <td>{fmtDate(row.redeemedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={list.data?.page} pageSize={list.data?.pageSize} total={list.data?.total} onPage={setPage} />
    </>
  );
}
