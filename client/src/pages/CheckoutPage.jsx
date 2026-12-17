import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CreditCard, EnvelopeSimple, Lightning, MapPin, Money, Package, Ticket, Truck, X } from '@phosphor-icons/react';
import { checkoutApi, meApi } from '../api/client';
import { formatInr } from '../lib/media';
import { orderStatusLabel } from '../lib/orderStatus';
import { AddressDialog } from '../components/commerce/AddressDialog';
import { Button, Input } from '../components/ui';
import { useCart, useUpdateCartItem } from '../hooks/useCart';
import { useToastStore } from '../store/toastStore';
import { useAuthStore } from '../store/authStore';
import { useBuyNowStore } from '../store/buyNowStore';
import { track, trackPurchase } from '../lib/analytics';

function PaymentOutcome({ payment, checking }) {
  if (checking) return <p className="mt-4 text-sm">Checking payment…</p>;
  if (!payment?.orderNumber) return null;
  return (
    <div className="mt-6 border border-[var(--color-border)] px-5 py-5">
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
        Order
      </p>
      <p className="mt-2 text-lg font-semibold">{payment.orderNumber}</p>
      <p className="mt-2 text-sm">
        {orderStatusLabel(payment.status)} · {payment.paymentStatus}
      </p>
      {payment.reason ? <p className="mt-2 text-sm text-[var(--color-text-muted)]">{payment.reason}</p> : null}
      <Link to={`/account/orders/${payment.orderNumber}`} className="mt-4 inline-block text-sm underline">
        View this order
      </Link>
    </div>
  );
}

function addressLines(addr) {
  if (!addr) return '';
  return [addr.line1, addr.line2, `${addr.city}, ${addr.state} ${addr.postalCode}`, addr.country]
    .filter(Boolean)
    .join('\n');
}

function shippingIcon(method) {
  const id = String(method?.id || method?.label || method?.name || '').toLowerCase();
  if (id.includes('express') || id.includes('fast') || id.includes('priority')) return Lightning;
  return Package;
}

function SectionTitle({ icon: Icon, children }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[var(--tracking-caps)]">
      <Icon size={18} weight="duotone" aria-hidden />
      {children}
    </h2>
  );
}

function OptionCard({ selected, onClick, icon: Icon, title, detail, meta }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex w-full items-start gap-3 border px-4 py-3 text-left text-sm transition-[border-color,background-color,transform] duration-200 ease-[var(--ease-editorial)] hover:-translate-y-px active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c4332] ${
        selected
          ? 'border-[#1c4332] bg-[#e7f0ea]'
          : 'border-[var(--color-border)] hover:border-[#1c4332]/60 hover:bg-[var(--color-bg)]'
      }`}
    >
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center transition-colors duration-200 ${
          selected ? 'bg-[#1c4332] text-[#F5F2EC]' : 'bg-[var(--color-bg-muted)] text-[#141414]'
        }`}
      >
        <Icon size={18} weight="duotone" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {detail ? <span className="mt-1 block whitespace-pre-line text-[var(--color-text-muted)]">{detail}</span> : null}
      </span>
      {meta || selected ? (
        <span className="flex shrink-0 items-center gap-1.5 font-medium">
          {selected ? <Check size={14} weight="bold" aria-hidden /> : null}
          {meta || null}
        </span>
      ) : null}
    </button>
  );
}

function offerValue(offer) {
  if (offer.discountType === 'percent') return `${offer.value}% off`;
  if (offer.discountType === 'fixed') return `${formatInr(offer.value)} off`;
  return 'Free shipping';
}

function AddressBookDialog({ open, addresses, selectedId, onSelect, onAdd, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="address-book-title"
        className="flex max-h-[min(80vh,640px)] w-full max-w-lg flex-col bg-[var(--color-bg-elevated)] p-5 shadow-xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="address-book-title" className="text-xl font-semibold">Choose an address</h2>
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">{addresses.length} saved</p>
          </div>
          <button type="button" aria-label="Close" className="icon-btn inline-flex h-11 w-11 items-center justify-center" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <ul className="mt-5 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {addresses.map((addr) => (
            <li key={addr.id}>
              <OptionCard
                selected={selectedId === addr.id}
                onClick={() => onSelect(addr.id)}
                icon={MapPin}
                title={`${addr.fullName || addr.label || 'Address'}${addr.isDefault ? ' · Default' : ''}`}
                detail={addressLines(addr)}
              />
            </li>
          ))}
        </ul>
        <Button type="button" variant="secondary" className="mt-5 w-full" onClick={onAdd}>
          Add new address
        </Button>
      </div>
    </div>
  );
}

function CheckoutItem({ item, onChange }) {
  const slug = item.product?.slug;
  const name = item.product?.name || item.productName;
  const title = item.product?.title || item.productTitle;
  const qty = Number(item.quantity) || 1;
  const stock = Number(item.availableStock);
  const atStock = Number.isFinite(stock) && qty >= stock;
  const details = (
    <>
      <p className="font-semibold tracking-wide group-hover:underline">{name}</p>
      {title ? <p className="truncate text-[var(--color-text-muted)]">{title}</p> : null}
      <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
        {item.colourName} / {item.size}
      </p>
    </>
  );
  const className = 'group min-w-0 flex-1';
  return (
    <div className="flex gap-3 text-sm">
      <div className="h-20 w-16 shrink-0 overflow-hidden bg-[var(--color-bg-muted)] sm:h-24 sm:w-20">
        {slug ? (
          <Link to={`/product/${slug}`} className="block h-full">
            {item.image?.url ? <img src={item.image.url} alt="" className="h-full w-full object-cover" /> : null}
          </Link>
        ) : item.image?.url ? (
          <img src={item.image.url} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        {slug ? (
          <Link to={`/product/${slug}`} className={className}>
            {details}
          </Link>
        ) : (
          <div className={className}>{details}</div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            aria-label={`Decrease ${name} quantity`}
            disabled={qty <= 1}
            onClick={() => onChange(qty - 1)}
            className="inline-flex h-8 w-8 items-center justify-center border border-[var(--color-border)] text-base transition-colors duration-200 hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-30"
          >
            −
          </button>
          <span className="min-w-6 text-center text-sm tabular-nums">{qty}</span>
          <button
            type="button"
            aria-label={`Increase ${name} quantity`}
            disabled={atStock}
            onClick={() => onChange(qty + 1)}
            className="inline-flex h-8 w-8 items-center justify-center border border-[var(--color-border)] text-base transition-colors duration-200 hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-30"
          >
            +
          </button>
        </div>
        <p className="mt-2 font-medium">{formatInr(item.lineTotal)}</p>
      </div>
    </div>
  );
}

export function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const cashfreeReturn = searchParams.get('cashfree_order');
  const location = useLocation();
  const buyNowMode = searchParams.get('mode') === 'buynow';
  const storedBuyNow = useBuyNowStore((s) => s.item);
  const setBuyNow = useBuyNowStore((s) => s.setItem);
  const passedBuyNow = location.state?.variantId ? location.state : null;
  const buyNowItem =
    storedBuyNow && (!passedBuyNow || storedBuyNow.variantId === passedBuyNow.variantId)
      ? storedBuyNow
      : passedBuyNow || storedBuyNow;
  const [buyNowReady, setBuyNowReady] = useState(() => useBuyNowStore.persist.hasHydrated());
  const clearBuyNow = useBuyNowStore((s) => s.clear);
  const { data: cart, isLoading } = useCart();
  const updateCart = useUpdateCartItem();
  const user = useAuthStore((s) => s.user);
  const push = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [paymentResult, setPaymentResult] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const locateRef = useRef(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const [guestAddress, setGuestAddress] = useState(null);
  const [shippingMethod, setShippingMethod] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [couponQuote, setCouponQuote] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const { data: commerceOptions } = useQuery({
    queryKey: ['commerce-options'],
    queryFn: checkoutApi.options,
  });
  const returnConfirm = useQuery({
    queryKey: ['cashfree-return', cashfreeReturn],
    queryFn: () => checkoutApi.confirmPayment({ cashfreeOrderId: cashfreeReturn }),
    enabled: Boolean(cashfreeReturn),
    retry: false,
  });
  const shippingOptions = commerceOptions?.shippingMethods || [];
  const paymentOptions = commerceOptions?.paymentMethods || [];
  const activeShipping =
    shippingOptions.find((method) => method.id === shippingMethod) || shippingOptions[0] || null;
  const activePayment =
    paymentOptions.find((method) => method.id === paymentMethod) || paymentOptions[0] || null;
  const [phoneEdited, setPhoneEdited] = useState(false);
  const [form, setForm] = useState(() => ({
    email: user?.email || '',
    phone: user?.phone || '',
    fullName: user?.name || '',
  }));

  const { data: profile } = useQuery({
    queryKey: ['me'],
    queryFn: meApi.get,
    enabled: Boolean(user),
  });
  const profilePhone = profile?.user?.phone || user?.phone || '';
  const phone = phoneEdited ? form.phone : profilePhone || form.phone;

  useEffect(() => {
    if (!returnConfirm.data?.orderNumber) return undefined;
    const orderNumber = returnConfirm.data.orderNumber;
    qc.invalidateQueries({ queryKey: ['orders'] });
    if (returnConfirm.data.paymentStatus === 'PAID') {
      window.sessionStorage.setItem(
        `theruux-order-${orderNumber}`,
        JSON.stringify({
          orderNumber,
          status: 'PAID',
          paymentStatus: 'PAID',
          paymentMethod: 'cashfree',
          paymentLabel: 'Cashfree',
        }),
      );
      navigate(`/order-confirmation/${orderNumber}`, { replace: true });
      return undefined;
    }
    const id = cashfreeReturn || returnConfirm.data.cashfreeOrderId;
    navigate(`/order-confirmation/${orderNumber}?order_id=${encodeURIComponent(id || '')}`, { replace: true });
    return undefined;
  }, [returnConfirm.data, navigate, qc, cashfreeReturn]);

  const { data: addressBook } = useQuery({
    queryKey: ['addresses'],
    queryFn: meApi.addresses,
    enabled: Boolean(user),
  });
  const saved = addressBook?.items || [];
  const activeSaved = saved.find(
    (addr) => addr.id === (pickedId || saved.find((item) => item.isDefault)?.id || saved[0]?.id),
  );
  const chosen = user ? activeSaved : guestAddress;

  useEffect(() => {
    if (useBuyNowStore.persist.hasHydrated()) {
      setBuyNowReady(true);
      return undefined;
    }
    return useBuyNowStore.persist.onFinishHydration(() => setBuyNowReady(true));
  }, []);

  useEffect(() => {
    if (!buyNowMode) clearBuyNow();
  }, [buyNowMode, clearBuyNow]);

  const lineItems = useMemo(() => {
    if (buyNowMode && buyNowItem) {
      return [
        {
          id: 'buynow',
          product: { name: buyNowItem.name, title: buyNowItem.title, slug: buyNowItem.slug },
          quantity: buyNowItem.quantity || 1,
          size: buyNowItem.size,
          colourName: buyNowItem.colourName,
          lineTotal: buyNowItem.lineTotal,
          image: buyNowItem.image,
        },
      ];
    }
    return cart?.items || [];
  }, [buyNowMode, buyNowItem, cart]);

  const subtotal = useMemo(() => {
    if (buyNowMode && buyNowItem) return Number(buyNowItem.lineTotal) || 0;
    return Number(cart?.subtotal) || 0;
  }, [buyNowMode, buyNowItem, cart]);

  const shippingFee = Number(activeShipping?.price ?? activeShipping?.priceInr ?? 0) || 0;
  const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
  const pricedSubtotal = couponQuote ? Number(couponQuote.subtotal) : subtotal;
  const pricedShipping = couponQuote ? Number(couponQuote.shipping) : shippingFee;
  const pricedDiscount = couponQuote ? Number(couponQuote.discount) : 0;
  const pricedShippingDiscount = couponQuote ? Number(couponQuote.shippingDiscount) : 0;
  const quoteForPayment = couponQuote?.paymentMethod === (activePayment?.id || '');
  const pricedOnline = quoteForPayment
    ? Number(couponQuote.onlineDiscount) || 0
    : activePayment?.id === 'cashfree'
      ? money(Math.max(0, pricedSubtotal - pricedDiscount) * 0.05)
      : 0;
  const pricedGrand = money(pricedSubtotal - pricedDiscount - pricedOnline + pricedShipping);
  const offerQuery = useQuery({
    queryKey: ['checkout-offers', activeShipping?.id, buyNowMode ? buyNowItem?.variantId : cart?.id, buyNowItem?.quantity],
    queryFn: () =>
      checkoutApi.offers({
        shippingMethodId: activeShipping?.id,
        ...(buyNowMode && buyNowItem
          ? { productId: buyNowItem.productId, variantId: buyNowItem.variantId, quantity: buyNowItem.quantity || 1 }
          : {}),
      }),
    enabled: Boolean(activeShipping && (buyNowMode ? buyNowItem : cart?.items?.length)),
  });
  useEffect(() => {
    if (!activeShipping) return undefined;
    if (!buyNowMode && !cart?.items?.length) return undefined;
    let cancel = false;
    setCouponBusy(Boolean(appliedCode));
    checkoutApi
      .preview({
        shippingMethodId: activeShipping.id,
        paymentMethod: activePayment?.id,
        couponCode: appliedCode || undefined,
        ...(buyNowMode && buyNowItem
          ? { buyNow: { productId: buyNowItem.productId, variantId: buyNowItem.variantId, quantity: buyNowItem.quantity || 1 } }
          : {}),
      })
      .then((quote) => {
        if (cancel) return;
        setCouponQuote(quote);
        setCouponError('');
      })
      .catch((err) => {
        if (cancel) return;
        if (appliedCode) {
          setCouponQuote(null);
          setAppliedCode('');
          setCouponError(err.message || 'That coupon cannot be applied.');
        }
      })
      .finally(() => {
        if (!cancel) setCouponBusy(false);
      });
    return () => {
      cancel = true;
    };
  }, [appliedCode, activeShipping?.id, activePayment?.id, subtotal, buyNowMode, buyNowItem, cart?.items?.length]);

  const changeQty = (item, next) => {
    const qty = Math.max(1, next);
    if (buyNowMode && buyNowItem) {
      const unit = Number(buyNowItem.lineTotal) / (Number(buyNowItem.quantity) || 1);
      if (!Number.isFinite(unit)) return;
      setBuyNow({ ...buyNowItem, quantity: qty, lineTotal: unit * qty });
      return;
    }
    const stock = Number(item.availableStock);
    if (Number.isFinite(stock) && qty > stock) {
      push({ title: 'Not enough stock', message: `Only ${stock} left.` });
      return;
    }
    updateCart.mutate(
      { id: item.id, quantity: qty },
      { onError: (err) => push({ title: 'Could not update quantity', message: err.message }) },
    );
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const saveAddress = async (address) => {
    if (user) {
      setSavingAddress(true);
      try {
        const created = await meApi.createAddress({ ...address, isDefault: saved.length === 0 });
        await qc.invalidateQueries({ queryKey: ['addresses'] });
        setPickedId(created.id);
        setDialogOpen(false);
        push({ title: 'Address saved.' });
      } catch (err) {
        push({ title: 'Could not save', message: err.message });
      } finally {
        setSavingAddress(false);
      }
      return;
    }
    setGuestAddress(address);
    setDialogOpen(false);
    push({ title: 'Address added.' });
  };

  const rememberOrder = (orderNumber, paid = true) => {
    const cash = activePayment?.id === 'cod';
    const snapshot = {
      orderNumber,
      email: form.email,
      phone,
      status: cash || !paid ? 'PENDING_PAYMENT' : 'PAID',
      paymentStatus: cash || !paid ? 'PENDING' : 'PAID',
      paymentMethod: activePayment?.id,
      paymentLabel: activePayment?.label,
      shippingMethodId: activeShipping?.id,
      shippingLabel: activeShipping
        ? `${activeShipping.label || activeShipping.name}${activeShipping.detail || activeShipping.estimate ? ` · ${activeShipping.detail || activeShipping.estimate}` : ''}`
        : '',
      shippingAddress: {
        fullName: form.fullName,
        phone,
        line1: chosen.line1,
        line2: chosen.line2 || '',
        city: chosen.city,
        state: chosen.state,
        postalCode: chosen.postalCode,
        country: chosen.country || 'IN',
      },
      items: lineItems.map((item) => ({
        id: item.id,
        productName: item.product?.name || item.productName,
        productTitle: item.product?.title || item.productTitle,
        size: item.size,
        colourName: item.colourName,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
        imageUrl: item.image?.url || '',
        personalization: item.personalization || null,
      })),
      subtotal: pricedSubtotal,
      discount: money(pricedDiscount + pricedOnline),
      shipping: pricedShipping,
      tax: 0,
      grandTotal: pricedGrand,
      placedAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(`theruux-order-${orderNumber}`, JSON.stringify(snapshot));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!activeShipping || !activePayment) {
      push({ title: 'Checkout unavailable', message: 'Shipping or payment is not enabled.' });
      return;
    }
    if (!chosen?.line1) {
      push({ title: 'Add an address', message: 'Choose a saved address or add a new one.' });
      setDialogOpen(true);
      return;
    }
    const savedPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (user && savedPhone.length === 10) {
      useAuthStore.setState({ user: { ...user, phone: savedPhone } });
      qc.setQueryData(['me'], (current) =>
        current?.user ? { ...current, user: { ...current.user, phone: savedPhone } } : current,
      );
    }
    setLoading(true);
    try {
      const payload = {
        email: form.email,
        phone,
        shippingMethodId: activeShipping?.id,
        paymentMethod: activePayment?.id,
        couponCode: appliedCode || undefined,
        shippingAddress: {
          fullName: form.fullName,
          phone,
          line1: chosen.line1,
          line2: chosen.line2 || '',
          city: chosen.city,
          state: chosen.state,
          postalCode: chosen.postalCode,
          country: chosen.country || 'IN',
        },
      };

      if (buyNowMode && buyNowItem) {
        payload.buyNow = {
          productId: buyNowItem.productId,
          variantId: buyNowItem.variantId,
          quantity: buyNowItem.quantity || 1,
          personalization: buyNowItem.personalization || undefined,
        };
      }

      track('begin_checkout', { currency: 'INR' });
      const result = await checkoutApi.create(payload);

      if (result.payment?.provider !== 'cashfree') {
        trackPurchase(result.orderNumber, result.payment.amount);
        rememberOrder(result.orderNumber, false);
        clearBuyNow();
        qc.invalidateQueries({ queryKey: ['cart'] });
        qc.invalidateQueries({ queryKey: ['product'] });
        push({
          title: 'GOOD CHOICE.',
          message: 'Pay with cash when the order arrives.',
        });
        navigate(`/order-confirmation/${result.orderNumber}`);
        return;
      }

      if (!window.Cashfree) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Could not load Cashfree checkout'));
          document.body.appendChild(script);
        });
      }

      const cashfree = window.Cashfree({ mode: result.payment.mode || 'sandbox' });
      setRedirecting(true);
      const checkoutResult = await cashfree.checkout({
        paymentSessionId: result.payment.paymentSessionId,
        redirectTarget: '_self',
      });
      if (!checkoutResult?.error && !checkoutResult?.paymentDetails) return;
      setRedirecting(false);
      if (checkoutResult?.error) {
        const settled = await checkoutApi.abandonPayment({
          cashfreeOrderId: result.payment.cashfreeOrderId,
        });
        if (settled.paymentStatus === 'PAID') {
          trackPurchase(settled.orderNumber, settled.grandTotal || result.payment.amount);
          rememberOrder(settled.orderNumber, true);
          clearBuyNow();
          qc.invalidateQueries({ queryKey: ['cart'] });
          qc.invalidateQueries({ queryKey: ['product'] });
          push({ title: 'GOOD CHOICE.', message: "We'll handle the rest." });
          navigate(`/order-confirmation/${settled.orderNumber}`);
          return;
        }
        setPaymentResult(settled);
        qc.invalidateQueries({ queryKey: ['orders'] });
        push({
          title: orderStatusLabel(settled.status),
          message: settled.reason || 'Payment was not completed. Your bag is unchanged — you can try again.',
        });
        return;
      }

      const confirmed = await checkoutApi.confirmPayment({
        cashfreeOrderId: result.payment.cashfreeOrderId,
      });
      if (confirmed.paymentStatus !== 'PAID') {
        setPaymentResult(confirmed);
        qc.invalidateQueries({ queryKey: ['orders'] });
        push({
          title: orderStatusLabel(confirmed.status),
          message: confirmed.reason || 'Payment was not completed. Your bag is unchanged — you can try again.',
        });
        return;
      }
      trackPurchase(confirmed.orderNumber, confirmed.grandTotal || result.payment.amount);
      rememberOrder(confirmed.orderNumber, true);
      clearBuyNow();
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['product'] });
      push({ title: 'GOOD CHOICE.', message: "We'll handle the rest." });
      navigate(`/order-confirmation/${confirmed.orderNumber}`);
    } catch (err) {
      setRedirecting(false);
      push({
        title: 'Checkout failed',
        message: err.message,
      });
    } finally {
      setLoading(false);
    }
  };

  if (redirecting) {
    return (
      <div className="mx-auto max-w-lg px-[var(--space-header-x)] pt-50 pb-24">
        <h1 className="text-3xl font-semibold">Opening payment</h1>
        <p className="mt-3 text-sm text-[var(--color-text-muted)]">
          Taking you to the secure payment page. Stay on this tab.
        </p>
      </div>
    );
  }

  if (!buyNowMode && isLoading && !cashfreeReturn) {
    return <div className="px-[var(--space-header-x)] py-28">Loading bag…</div>;
  }

  if (buyNowMode && !buyNowItem && !buyNowReady && !cashfreeReturn) {
    return <div className="px-[var(--space-header-x)] py-28">Loading…</div>;
  }

  const returnedPayment =
    returnConfirm.data?.orderNumber && returnConfirm.data.paymentStatus !== 'PAID'
      ? returnConfirm.data
      : paymentResult?.orderNumber && paymentResult.paymentStatus !== 'PAID'
        ? paymentResult
        : null;

  if (!lineItems.length && !returnedPayment && !(cashfreeReturn && returnConfirm.isFetching)) {
    return (
      <div className="mx-auto max-w-lg px-[var(--space-header-x)] pt-50 h-screen pb-24">
        <p className="text-lg font-semibold">NOTHING HERE YET.</p>
        <Link to="/shop" className="mt-4 inline-block border border-[#5F6F64]/40 btn-hover active:scale-[0.98] px-5 py-2 text-sm text-[#000000]">
          Shop All
        </Link>
      </div>
    );
  }

  if (!lineItems.length) {
    return (
      <div className="mx-auto max-w-lg px-[var(--space-header-x)] pt-50 pb-24">
        <h1 className="text-3xl font-semibold">Checkout</h1>
        <PaymentOutcome payment={returnedPayment} checking={Boolean(cashfreeReturn) && returnConfirm.isFetching} />
        {returnConfirm.isError ? (
          <p className="mt-4 text-sm text-[var(--color-text)]">{returnConfirm.error.message}</p>
        ) : null}
        <Link to="/account/orders" className="mt-6 inline-block text-sm underline">
          Order history
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-28 pt-50">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
          {buyNowMode ? 'Express checkout' : 'Bag checkout'}
        </p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Checkout</h1>
        <PaymentOutcome payment={returnedPayment} checking={Boolean(cashfreeReturn) && returnConfirm.isFetching} />
        {returnConfirm.isError ? (
          <p className="mt-4 text-sm text-[var(--color-text)]">{returnConfirm.error.message}</p>
        ) : null}
      </header>

      <div className="mt-8 grid items-start gap-8 lg:mt-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,400px)] lg:gap-12">
        <form onSubmit={onSubmit} className="order-2 min-w-0 space-y-5 lg:order-1">
          <section className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 sm:p-6">
            <SectionTitle icon={EnvelopeSimple}>Contact</SectionTitle>
            <div className="mt-5 space-y-5">
              <Input label="Email" type="email" required value={form.email} onChange={set('email')} />
              <div className="grid gap-5 sm:grid-cols-2">
                <Input label="Full name" required value={form.fullName} onChange={set('fullName')} />
                <Input
                  label="Phone"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhoneEdited(true);
                    set('phone')(e);
                  }}
                />
              </div>
            </div>
          </section>

          <section className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle icon={MapPin}>Address</SectionTitle>
              <div className="flex flex-wrap gap-2">
                {user && saved.length ? (
                  <Button type="button" variant="secondary" onClick={() => setBookOpen(true)}>
                    View all
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setBookOpen(false);
                    setDialogKey((key) => key + 1);
                    setDialogOpen(true);
                    setTimeout(() => locateRef.current?.(), 0);
                  }}
                >
                  Add new address
                </Button>
              </div>
            </div>
            {chosen ? (
              <div className="mt-4 flex items-start gap-3 border border-[#1c4332] bg-[#e7f0ea] px-4 py-3 text-sm">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center bg-[#1c4332] text-[#F5F2EC]">
                  <MapPin size={18} weight="duotone" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="font-medium">
                    {chosen.fullName || chosen.label || 'Selected address'}
                    {chosen.isDefault ? ' · Default' : ''}
                  </span>
                  {chosen.label && chosen.fullName ? (
                    <span className="mt-0.5 block text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">{chosen.label}</span>
                  ) : null}
                  <span className="mt-1 block whitespace-pre-line text-[var(--color-text-muted)]">{addressLines(chosen)}</span>
                </span>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-text-muted)]">
                No saved address yet. Add one to continue.
              </p>
            )}
          </section>

          <section className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 sm:p-6">
            <SectionTitle icon={Truck}>Shipping</SectionTitle>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {shippingOptions.map((method) => (
                <OptionCard
                  key={method.id}
                  selected={activeShipping?.id === method.id}
                  onClick={() => setShippingMethod(method.id)}
                  icon={shippingIcon(method)}
                  title={method.label || method.name}
                  detail={method.detail || method.estimate}
                  meta={Number(method.price) ? formatInr(method.price) : 'Free'}
                />
              ))}
            </div>
            {!shippingOptions.length ? (
              <p className="mt-4 text-sm text-[var(--color-text-muted)]">No shipping methods are available.</p>
            ) : null}
          </section>

          <section className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 sm:p-6">
            <SectionTitle icon={CreditCard}>Payment</SectionTitle>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {paymentOptions.map((method) => (
                <OptionCard
                  key={method.id}
                  selected={activePayment?.id === method.id}
                  onClick={() => setPaymentMethod(method.id)}
                  icon={method.id === 'cod' ? Money : CreditCard}
                  title={method.label}
                  detail={method.detail}
                />
              ))}
            </div>
            {!paymentOptions.length ? (
              <p className="mt-4 text-sm text-[var(--color-text-muted)]">No payment methods are available.</p>
            ) : null}
          </section>

          <Button
            type="submit"
            loading={loading}
            disabled={!activeShipping || !activePayment || couponBusy}
            className="w-full"
          >
            {activePayment?.id === 'cod' ? `Pay with cash · ${formatInr(pricedGrand)}` : `Pay ${formatInr(pricedGrand)}`}
          </Button>
        </form>

        <aside className="order-1 border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 sm:p-6 lg:sticky lg:top-[calc(var(--header-height)+1.25rem)] lg:order-2">
          <p className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
            {buyNowMode ? 'Buying now' : 'Order summary'}
          </p>
          <ul className="mt-4 space-y-4">
            {lineItems.map((item) => (
              <li key={item.id}>
                <CheckoutItem item={item} onChange={(next) => changeQty(item, next)} />
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-[var(--color-border)] pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                <Ticket size={16} weight="duotone" aria-hidden />
                Coupons
              </p>
              <p className="text-xs text-[var(--color-text-subtle)]">
                {(offerQuery.data?.offers || []).length
                  ? `${offerQuery.data.offers.length} available`
                  : 'One per order'}
              </p>
            </div>
            {appliedCode ? (
              <div className="mt-3 flex items-center justify-between gap-3 border border-[#1c4332] bg-[#e7f0ea] px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold tracking-wide">{appliedCode}</span>
                  <span className="mt-0.5 block text-xs text-[var(--color-text-muted)]">
                    {pricedShippingDiscount
                      ? 'Shipping waived'
                      : pricedDiscount
                        ? `${formatInr(pricedDiscount)} off this order`
                        : 'Applied to this order'}
                  </span>
                </span>
                <button
                  type="button"
                  className="link-btn shrink-0 text-xs underline"
                  onClick={() => {
                    setAppliedCode('');
                    setCouponQuote(null);
                    setCouponError('');
                  }}
                >
                  Remove
                </button>
              </div>
            ) : null}
            <div className="mt-3 flex gap-2">
              <input
                value={couponInput}
                onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                placeholder="Enter a code"
                aria-label="Coupon code"
                className="min-h-11 min-w-0 flex-1 border border-[var(--color-border)] bg-transparent px-3 text-sm uppercase outline-none focus:border-[#1c4332]"
              />
              <button
                type="button"
                className="min-h-11 shrink-0 border border-[#141414] px-4 text-sm font-medium"
                disabled={couponBusy || !couponInput.trim()}
                onClick={() => setAppliedCode(couponInput.trim())}
              >
                Apply
              </button>
            </div>
            {couponError ? <p className="mt-2 text-sm text-red-700">{couponError}</p> : null}
            {couponBusy ? <p className="mt-2 text-sm text-[var(--color-text-muted)]">Checking the coupon…</p> : null}
            {(offerQuery.data?.offers || []).length ? (
              <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                {offerQuery.data.offers.map((offer) => {
                  const applied = appliedCode === offer.code;
                  return (
                    <li
                      key={offer.id}
                      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border px-3 py-3 ${
                        applied ? 'border-[#1c4332] bg-[#e7f0ea]' : 'border-[var(--color-border)]'
                      }`}
                    >
                      <span className="border border-dashed border-[#1c4332]/50 px-2 py-1 font-mono text-[11px] tracking-wide">
                        {offer.code}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{offerValue(offer)}</span>
                        <span className="block truncate text-xs text-[var(--color-text-muted)]">
                          {offer.title}
                          {offer.endsAt ? ` · until ${new Date(offer.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="link-btn text-sm underline disabled:no-underline disabled:opacity-70"
                        disabled={couponBusy || applied}
                        onClick={() => {
                          setCouponInput(offer.code);
                          setAppliedCode(offer.code);
                        }}
                      >
                        {applied ? 'Applied' : 'Apply'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : !offerQuery.isLoading ? (
              <p className="mt-3 text-sm text-[var(--color-text-muted)]">No coupons apply to this order. You can still enter a code.</p>
            ) : null}
          </div>
          <div className="mt-6 space-y-2 border-t border-[var(--color-border)] pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <span>Subtotal</span>
              <span>{formatInr(pricedSubtotal)}</span>
            </div>
            {pricedDiscount ? (
              <div className="flex justify-between gap-4">
                <span>Coupon</span>
                <span>-{formatInr(pricedDiscount)}</span>
              </div>
            ) : null}
            {pricedOnline ? (
              <div className="flex justify-between gap-4">
                <span>Online payment · 5%</span>
                <span>-{formatInr(pricedOnline)}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-4">
              <span>Shipping{pricedShippingDiscount ? ' · coupon' : ''}</span>
              <span>{pricedShipping ? formatInr(pricedShipping) : 'Free'}</span>
            </div>
            <div className="flex justify-between gap-4 pt-1 text-base font-medium">
              <span>Total</span>
              <span>{formatInr(pricedGrand)}</span>
            </div>
          </div>
          {!buyNowMode ? (
            <Link
              to="/shop"
              className="shop-continue mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 border px-4 py-2.5 text-sm font-medium tracking-wide active:scale-[0.98] sm:w-auto"
            >
              <ArrowLeft size={16} weight="bold" aria-hidden />
              Continue shopping
            </Link>
          ) : (
            <p className="mt-4 text-xs text-[var(--color-text-subtle)]">
              Your bag is unchanged — this is a separate purchase.
            </p>
          )}
        </aside>
      </div>

      <AddressBookDialog
        open={bookOpen}
        addresses={[...saved].sort((a, b) => Number(b.isDefault) - Number(a.isDefault))}
        selectedId={chosen?.id}
        onSelect={(id) => {
          setPickedId(id);
          setBookOpen(false);
        }}
        onAdd={() => {
          setBookOpen(false);
          setDialogKey((key) => key + 1);
          setDialogOpen(true);
          setTimeout(() => locateRef.current?.(), 0);
        }}
        onClose={() => setBookOpen(false)}
      />
      <AddressDialog
        key={dialogKey}
        open={dialogOpen}
        locateRef={locateRef}
        onClose={() => setDialogOpen(false)}
        onSave={saveAddress}
        saving={savingAddress}
      />
    </div>
  );
}
