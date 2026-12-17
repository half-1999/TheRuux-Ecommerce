import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ordersApi } from '../../api/client';
import { Button } from '../ui';
import { TimelineRows } from './OrderBits';
import { formatOrderDate } from '../../lib/orderStatus';

const REASONS = [
  ['size_fit', 'Size does not fit'],
  ['defective', 'Defective product'],
  ['wrong_product', 'Wrong product received'],
  ['damaged', 'Product damaged'],
  ['description', 'Different from product description'],
  ['quality', 'Quality issue'],
  ['other', 'Other'],
];

const inr = (value) => {
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const loadCashfree = () =>
  new Promise((resolve, reject) => {
    if (window.Cashfree) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Cashfree could not be loaded'));
    document.body.appendChild(script);
  });

function RequestStatus({ request, orderNumber, onDone }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await ordersApi.payExchange(orderNumber, request.id);
      if (result.alreadyPaid) {
        onDone();
        return;
      }
      await loadCashfree();
      const cashfree = window.Cashfree({ mode: result.mode || 'sandbox' });
      await cashfree.checkout({ paymentSessionId: result.paymentSessionId, redirectTarget: '_self' });
    } catch (err) {
      setMessage(err.message || 'Payment could not be started');
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 border border-[var(--color-border)] p-3 text-sm">
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)]">
        {request.type === 'return' ? 'Return' : 'Exchange'} · {request.status}
      </p>
      <p className="mt-2">{request.reason}</p>
      {request.replacement ? (
        <p className="mt-2 text-[var(--color-text-muted)]">
          Replacement {request.replacement.productName}
          {request.replacement.colourName ? ` · ${request.replacement.colourName}` : ''}
          {request.replacement.size ? ` · ${request.replacement.size}` : ''} · listed {inr(request.replacement.listedPrice)}
        </p>
      ) : null}
      {request.type === 'return' ? (
        <p className="mt-2 text-[var(--color-text-muted)]">
          Refund {inr(request.refundAmount)} after a {inr(request.returnCharge)} return charge, taken once.
          {request.reviewRequired ? ' This refund is with the team for review.' : ''}
        </p>
      ) : (
        <p className="mt-2 text-[var(--color-text-muted)]">
          Listed price difference {inr(request.difference)}. Exchange service charge {inr(request.exchangeCharge)}.
          {Number(request.customerPays) > 0 ? ` Pay ${inr(request.customerPays)} online.` : ''}
          {Number(request.bankRefund) > 0 ? ` Bank refund ${inr(request.bankRefund)}.` : ''}
        </p>
      )}
      {request.refundStatus === 'completed' ? (
        <p className="mt-2">Refund completed{request.refundReference ? ` · ${request.refundReference}` : ''}</p>
      ) : null}
      {request.bank?.last4 ? (
        <p className="mt-2 text-[var(--color-text-muted)]">
          Bank account ending {request.bank.last4} · {request.bank.ifsc}
          {request.bank.upi ? ` · ${request.bank.upi}` : ''}
        </p>
      ) : request.bank?.upi ? (
        <p className="mt-2 text-[var(--color-text-muted)]">UPI {request.bank.upi}</p>
      ) : null}
      {request.images?.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {request.images.map((url) => (
            <img key={url} src={url} alt="" className="h-16 w-12 object-cover" />
          ))}
        </div>
      ) : null}
      {request.canPay ? (
        <Button className="mt-3" disabled={busy} onClick={pay}>
          Pay the difference with Cashfree
        </Button>
      ) : null}
      {request.exchangeOrderNumber ? (
        <p className="mt-3 text-sm">
          Replacement order{' '}
          <Link to={`/account/orders/${request.exchangeOrderNumber}`} className="underline">{request.exchangeOrderNumber}</Link>
        </p>
      ) : null}
      {request.history?.length ? (
        <div className="mt-3">
          <TimelineRows entries={request.history} labelFor={(status) => status} />
        </div>
      ) : null}
      {message ? <p className="mt-2">{message}</p> : null}
    </div>
  );
}

function payoutError(method, bank) {
  if (method === 'upi') {
    return /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(bank.upi.trim()) ? '' : 'Enter a valid UPI ID';
  }
  if (bank.accountHolder.trim().length < 2) return 'Enter the account holder name';
  if (!/^\d{9,18}$/.test(bank.accountNumber.trim())) return 'Enter an account number of 9 to 18 digits';
  if (bank.accountNumber.trim() !== bank.confirmAccountNumber.trim()) return 'Account numbers do not match';
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(bank.ifsc.trim())) return 'Enter a valid IFSC';
  return '';
}

function Wizard({ orderNumber, item, type, onClose, onDone }) {
  const [step, setStep] = useState(type === 'exchange' ? 'product' : 'reason');
  const [mode, setMode] = useState('same');
  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState('');
  const [variantId, setVariantId] = useState('');
  const [reasonCode, setReasonCode] = useState('size_fit');
  const [reasonText, setReasonText] = useState('');
  const [comment, setComment] = useState('');
  const [files, setFiles] = useState([]);
  const [bank, setBank] = useState({ accountHolder: '', accountNumber: '', confirmAccountNumber: '', ifsc: '', upi: '' });
  const [payout, setPayout] = useState('upi');
  const [quote, setQuote] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [key] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (type !== 'exchange' || mode !== 'same') return undefined;
    let live = true;
    ordersApi.exchangeOptions(orderNumber, item.id, { mode: 'same' }).then((data) => {
      if (live) setProducts(data.products || []);
    }).catch((err) => setMessage(err.message));
    return () => {
      live = false;
    };
  }, [type, mode, orderNumber, item.id]);

  const searchOthers = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const data = await ordersApi.exchangeOptions(orderNumber, item.id, { mode: 'other', q: query });
      setProducts(data.products || []);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const goQuote = async () => {
    setBusy(true);
    setMessage('');
    try {
      const next = await ordersApi.quote(orderNumber, item.id, {
        type,
        replacementVariantId: variantId || undefined,
      });
      setQuote(next);
      setStep(next.needsBank ? 'bank' : 'review');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!files.length) {
      setMessage('Upload at least one photo');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const form = new FormData();
      form.set('type', type);
      form.set('reasonCode', reasonCode);
      form.set('reasonText', reasonText);
      form.set('comment', comment);
      if (variantId) form.set('replacementVariantId', variantId);
      if (quote?.needsBank) {
        if (payout === 'upi') form.set('upi', bank.upi.trim());
        else {
          form.set('accountHolder', bank.accountHolder.trim());
          form.set('accountNumber', bank.accountNumber.trim());
          form.set('confirmAccountNumber', bank.confirmAccountNumber.trim());
          form.set('ifsc', bank.ifsc.trim());
        }
      }
      files.forEach((file) => form.append('images', file));
      await ordersApi.createAftercare(orderNumber, item.id, form, key);
      onDone();
    } catch (err) {
      setMessage(err.message || 'That did not go through.');
      setBusy(false);
    }
  };

  return (
    <form className="mt-3 space-y-3 border border-[var(--color-border)] p-3" onSubmit={submit}>
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)]">
        {type === 'return' ? 'Return this piece' : 'Exchange this piece'}
      </p>
      {step === 'product' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={mode === 'same' ? 'primary' : 'secondary'} onClick={() => { setMode('same'); setVariantId(''); }}>
              Same product
            </Button>
            <Button type="button" variant={mode === 'other' ? 'primary' : 'secondary'} onClick={() => { setMode('other'); setProducts([]); setVariantId(''); }}>
              Another product
            </Button>
          </div>
          {mode === 'other' ? (
            <div className="flex gap-2">
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the store" className="min-h-11 flex-1 border border-[var(--color-border)] bg-transparent px-3" />
              <Button type="button" variant="secondary" disabled={busy} onClick={searchOthers}>Search</Button>
            </div>
          ) : null}
          <div className="space-y-3">
            {products.map((product) => (
              <div key={product.id}>
                <p className="font-medium">{product.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={!variant.available}
                      onClick={() => setVariantId(variant.id)}
                      className={`min-h-11 border px-3 text-left text-xs ${variantId === variant.id ? 'border-[var(--color-text)]' : 'border-[var(--color-border)]'} disabled:opacity-40`}
                    >
                      {[variant.colourName, variant.size].filter(Boolean).join(' / ')}
                      <span className="block">{inr(variant.listedPrice)} · {variant.available ? `${variant.stockQty} in stock` : 'Unavailable'}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <Button type="button" disabled={!variantId || busy} onClick={() => setStep('reason')}>Continue</Button>
        </div>
      ) : null}
      {step === 'reason' ? (
        <div className="space-y-3">
          <label className="block text-sm">
            Reason
            <select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)} className="mt-1 min-h-11 w-full border border-[var(--color-border)] bg-transparent px-3">
              {REASONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {reasonCode === 'other' ? (
            <textarea required minLength={3} maxLength={500} value={reasonText} onChange={(event) => setReasonText(event.target.value)} rows={3} className="w-full border border-[var(--color-border)] bg-transparent p-3" placeholder="Tell us the reason" />
          ) : null}
          <textarea maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} rows={2} className="w-full border border-[var(--color-border)] bg-transparent p-3" placeholder="Comment, optional" />
          <Button type="button" disabled={busy} onClick={() => setStep('photos')}>Continue</Button>
        </div>
      ) : null}
      {step === 'photos' ? (
        <div className="space-y-3">
          <label className="block text-sm">
            Photos of the piece
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="mt-1 block w-full text-sm"
              onChange={(event) => {
                const next = [...(event.target.files || [])].slice(0, 6);
                const bad = next.find((file) => file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type));
                if (bad) {
                  setMessage('Each photo must be a JPG, PNG, or WebP under 5 MB');
                  setFiles([]);
                  return;
                }
                setMessage('');
                setFiles(next);
              }}
            />
          </label>
          <p className="text-xs text-[var(--color-text-subtle)]">{files.length ? `${files.length} selected` : 'Up to 6 photos'}</p>
          <Button type="button" disabled={!files.length || busy} onClick={goQuote}>Continue</Button>
        </div>
      ) : null}
      {step === 'bank' ? (
        <div className="space-y-3">
          <p className="text-sm text-[var(--color-text-muted)]">Send the refund to a UPI ID or a bank account. One of them is required.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={payout === 'upi' ? 'primary' : 'secondary'} onClick={() => setPayout('upi')}>UPI</Button>
            <Button type="button" variant={payout === 'bank' ? 'primary' : 'secondary'} onClick={() => setPayout('bank')}>Bank account</Button>
          </div>
          {payout === 'upi' ? (
            <input
              required
              value={bank.upi}
              autoComplete="off"
              placeholder="name@upi"
              onChange={(event) => setBank((current) => ({ ...current, upi: event.target.value }))}
              className="min-h-11 w-full border border-[var(--color-border)] bg-transparent px-3"
            />
          ) : (
            ['accountHolder', 'accountNumber', 'confirmAccountNumber', 'ifsc'].map((field) => (
              <input
                key={field}
                required
                value={bank[field]}
                autoComplete="off"
                placeholder={{ accountHolder: 'Account holder name', accountNumber: 'Account number', confirmAccountNumber: 'Confirm account number', ifsc: 'IFSC' }[field]}
                onChange={(event) => setBank((current) => ({ ...current, [field]: event.target.value }))}
                className="min-h-11 w-full border border-[var(--color-border)] bg-transparent px-3"
              />
            ))
          )}
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              const problem = payoutError(payout, bank);
              if (problem) {
                setMessage(problem);
                return;
              }
              setMessage('');
              setStep('review');
            }}
          >
            Review
          </Button>
        </div>
      ) : null}
      {step === 'review' && quote ? (
        <div className="space-y-2 text-sm">
          <p>Amount paid for this piece: {inr(quote.paidAmount)}</p>
          {type === 'return' ? (
            <>
              <p>Return service charge: {inr(quote.returnCharge)}</p>
              <p>Estimated refund: {inr(quote.refundAmount)}</p>
              {quote.reviewRequired ? <p>This comes to nothing payable, so the team will review it before any refund.</p> : null}
              <p className="text-[var(--color-text-muted)]">The refund is what you paid for this piece after discounts, minus the return charge once. Shipping is not refunded with the piece.</p>
            </>
          ) : (
            <>
              <p>Replacement listed price: {inr(quote.replacementListed)}</p>
              <p>Exchange difference: {inr(quote.difference)}</p>
              <p>Exchange service charge: {inr(quote.exchangeCharge)}</p>
              {Number(quote.customerPays) > 0 ? <p>You will pay {inr(quote.customerPays)} by Cashfree after the piece is approved and inspected. Cash on delivery is not available for this payment.</p> : null}
              {Number(quote.bankRefund) > 0 ? <p>The difference of {inr(quote.bankRefund)} is refunded to the UPI ID or bank account after inspection.</p> : null}
              {Number(quote.customerPays) === 0 && Number(quote.bankRefund) === 0 ? <p>No extra payment and no refund.</p> : null}
            </>
          )}
          {quote.needsBank ? (
            <p>{payout === 'upi' ? `Refund to UPI ${bank.upi.trim()}` : `Refund to bank account ending ${bank.accountNumber.trim().slice(-4)}`}</p>
          ) : null}
          <Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Submit request'}</Button>
        </div>
      ) : null}
      {message ? <p className="text-sm">{message}</p> : null}
      <button type="button" className="text-xs underline" onClick={onClose}>Close</button>
    </form>
  );
}

export function OrderCare({ order, onDone }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const actions = order.actions || {};
  if (!actions.canCancel) return null;
  const cancel = async () => {
    setBusy(true);
    setMessage('');
    try {
      await ordersApi.cancel(order.orderNumber);
      onDone();
    } catch (err) {
      setMessage(err.message || 'That did not go through.');
      setBusy(false);
    }
  };

  return (
    <section className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5">
      <h3 className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">Cancel</h3>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">
        You can cancel this order for 24 hours after it is placed, until it is marked Processing.
        {actions.cancelUntil ? ` This closes ${formatOrderDate(actions.cancelUntil)}.` : ''}
      </p>
      <Button variant="danger" className="mt-3" disabled={busy} onClick={cancel}>Cancel order</Button>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
    </section>
  );
}

export function ItemCare({ orderNumber, item, onDone }) {
  const [type, setType] = useState('');
  if (item.request && item.request.status !== 'Rejected') {
    return <RequestStatus request={item.request} orderNumber={orderNumber} onDone={onDone} />;
  }
  if (!item.canReturn && !item.canExchange && !item.request) return null;
  return (
    <div className="mt-3">
      {item.request?.status === 'Rejected' ? <p className="text-sm">The last request was rejected. You can send another while the window is open.</p> : null}
      {!type && (item.canReturn || item.canExchange) ? (
        <div className="flex flex-wrap gap-2">
          {item.canReturn ? <Button variant="warn" onClick={() => setType('return')}>Return product</Button> : null}
          {item.canExchange ? <Button variant="info" onClick={() => setType('exchange')}>Exchange product</Button> : null}
        </div>
      ) : null}
      {type ? <Wizard orderNumber={orderNumber} item={item} type={type} onClose={() => setType('')} onDone={onDone} /> : null}
    </div>
  );
}
