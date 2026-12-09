import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUUpLeft, ArrowsLeftRight, Check, Clock, Heart, Truck, X } from '@phosphor-icons/react';
import { catalogApi } from '../api/client';
import { formatInr } from '../lib/media';
import { Button, Skeleton } from '../components/ui';
import { useAddToCart, useCart } from '../hooks/useCart';
import { useToggleWishlist, useWishlist } from '../hooks/useWishlist';
import { useBuyNowStore } from '../store/buyNowStore';
import { ProductInstagram } from '../components/product/ProductInstagram';
import { ProductGrid } from '../components/product/ProductGrid';
import { useToastStore } from '../store/toastStore';
import { track } from '../lib/analytics';
import { Seo } from '../components/seo/Seo';
import { SizeChartView } from '../components/size/SizeGuide';
import { SITE_URL } from '../lib/site';

const PRODUCT_FAQS = [
  {
    icon: ArrowUUpLeft,
    q: 'How long do I have to return this?',
    a: 'A return opens after the order is marked Delivered, and stays open for 3 days. Send it from the order in your account, with a reason. The piece should be unused, with the original tags. We inspect it before a refund. A prepaid refund goes back to the original payment method. Cash on delivery is refunded only after the piece passes inspection.',
  },
  {
    icon: ArrowsLeftRight,
    q: 'Can I exchange the size?',
    a: 'Yes. An exchange opens on the delivery date and stays open for 7 days, so it is still available after the 3-day return window. The request needs a reason. One request per order. The piece should be unused, with the original tags, and we inspect it before we send the replacement.',
  },
  {
    icon: Clock,
    q: 'When can I cancel?',
    a: 'You can cancel while the order is still pending, and only within 2 hours of placing it. Pending means we have not taken a successful online payment, or a cash-on-delivery order is still waiting to be processed. After those 2 hours, or once the order is paid, shipped, or delivered, write to us through Contact.',
  },
  {
    icon: Truck,
    q: 'How does shipping work in India?',
    a: 'We ship across India. Standard delivery is 3 to 5 business days. Express is 1 to 2 business days. You choose at checkout, and the charge is shown before you pay. Cash on delivery is collected when the order arrives. Online payment is taken by Cashfree, and the order is confirmed when that payment is verified. A tracking note is added when the order is marked shipped.',
  },
];

export function ProductPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data: product, isLoading, error } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => catalogApi.product(slug),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const add = useAddToCart();
  const { data: cart } = useCart();
  const { data: wishlist } = useWishlist();
  const toggleWish = useToggleWishlist();
  const setBuyNow = useBuyNowStore((s) => s.setItem);
  const push = useToastStore((s) => s.push);

  const [activeImage, setActiveImage] = useState(0);
  const [size, setSize] = useState(null);
  const [colour, setColour] = useState(null);
  const [personalization, setPersonalization] = useState({ textFront: '', textBack: '' });
  const [sizeOpen, setSizeOpen] = useState(false);

  useEffect(() => {
    if (!sizeOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setSizeOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sizeOpen]);

  useEffect(() => {
    if (!product?.id) return;
    track('view_item', {
      currency: 'INR',
      value: Number(product.price) || 0,
      items: [{ item_id: product.id, item_name: product.name }],
    });
  }, [product?.id, product?.name, product?.price]);

  const colours = useMemo(() => {
    if (!product?.variants) return [];
    const map = new Map();
    product.variants.forEach((v) => {
      if (!map.has(v.colourName)) map.set(v.colourName, v);
    });
    return [...map.values()];
  }, [product]);

  const sizes = useMemo(() => {
    if (!product?.variants) return [];
    const c = colour || colours[0]?.colourName;
    const rank = (size) => {
      const index = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'].indexOf(String(size || '').toUpperCase());
      return index === -1 ? 99 : index;
    };
    return product.variants.filter((v) => v.colourName === c).sort((a, b) => rank(a.size) - rank(b.size));
  }, [product, colour, colours]);

  const selectedVariant = useMemo(() => {
    const c = colour || colours[0]?.colourName;
    const s = size || sizes[0]?.size;
    return product?.variants?.find((v) => v.colourName === c && v.size === s);
  }, [product, colour, size, colours, sizes]);

  const wishActive = Boolean(wishlist?.items?.some((p) => p.id === product?.id));
  const inBag = Boolean(
    cart?.items?.some(
      (item) => item.product?.id === product?.id && item.variantId === selectedVariant?.id,
    ),
  );

  if (isLoading) {
    return (
      <div className="mx-auto grid max-w-[var(--container)] gap-10 px-[var(--space-header-x)] pb-24 pt-50 lg:grid-cols-2">
        <Skeleton className="aspect-[3/4] w-full" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/4" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 pt-50">
        <p className="text-lg font-semibold">WE LOOKED. NOTHING.</p>
        <Link to="/shop" className="mt-4 inline-block underline">
          Back to shop
        </Link>
      </div>
    );
  }

  const images = product.images?.length ? product.images : product.image ? [product.image] : [];
  const featuresText = product.features?.length
    ? product.features.map((f) => `• ${f}`).join('\n')
    : '';

  const addPayload = () => {
    const textFront = personalization.textFront.trim();
    const textBack = personalization.textBack.trim();
    return {
      productId: product.id,
      variantId: selectedVariant.id,
      quantity: 1,
      ...(product.allowsPersonalization && textFront
        ? { personalization: { textFront, ...(textBack ? { textBack } : {}) } }
        : {}),
    };
  };

  const requireFrontText = () => {
    if (!product.allowsPersonalization || personalization.textFront.trim()) return true;
    push({ title: 'Add front text', message: 'This piece needs a name on the front.' });
    document.querySelector('input')?.focus();
    return false;
  };

  const category = product.categories?.[0];
  const seoTitle = product.seo?.title?.trim() || `${product.name} — ${product.title} | TheRuux`;
  const seoDescription =
    product.seo?.description?.trim() ||
    [product.description, product.fabric].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 160);
  const path = `/product/${product.slug}`;
  const inStock = (product.variants || []).some((variant) => Number(variant.stockQty) > 0);
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    ...(category ? [{ name: category.name, path: `/shop/${category.slug}` }] : []),
    { name: `${product.name} ${product.title}`, path },
  ];

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 pt-50">
      <Seo
        title={seoTitle}
        description={seoDescription}
        path={path}
        image={images[0]?.url}
        jsonLd={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Product',
              name: `${product.name} ${product.title}`,
              description: seoDescription,
              image: images.map((img) => img.url).filter(Boolean),
              sku: product.variants?.[0]?.sku,
              brand: { '@type': 'Brand', name: 'TheRuux' },
              offers: {
                '@type': 'Offer',
                url: `${SITE_URL}${path}`,
                priceCurrency: 'INR',
                price: product.price,
                availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
              },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: crumbs.map((crumb, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: crumb.name,
                item: `${SITE_URL}${crumb.path}`,
              })),
            },
            {
              '@type': 'FAQPage',
              mainEntity: PRODUCT_FAQS.map((item) => ({
                '@type': 'Question',
                name: item.q,
                acceptedAnswer: { '@type': 'Answer', text: item.a },
              })),
            },
          ],
        }}
      />
      <nav className="mb-6 shrink-0 text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => (
          <span key={crumb.path}>
            {index > 0 ? <span className="mx-2">/</span> : null}
            {index < crumbs.length - 1 ? <Link to={crumb.path}>{crumb.name}</Link> : <span>{crumb.name}</span>}
          </span>
        ))}
      </nav>

      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="lg:sticky lg:top-[var(--header-height)] lg:self-start">
          <div className="relative aspect-[3/4] overflow-hidden bg-[var(--color-bg-muted)]">
            {images[activeImage] ? (
              <img
                src={images[activeImage].url}
                alt={images[activeImage].alt || product.name}
                className="h-full w-full object-cover"
              />
            ) : null}
            <button
              type="button"
              aria-label={wishActive ? 'Saved to wishlist' : 'Wishlist'}
              aria-pressed={wishActive}
              className="wish-heart absolute top-3 right-3 z-10 inline-flex cursor-pointer bg-transparent drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] transition-transform duration-150 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              onClick={() => toggleWish.mutate({ productId: product.id, isActive: wishActive, product })}
            >
              <span className="relative inline-flex">
                <Heart size={34} weight="regular" className="wish-heart-outline" aria-hidden />
                <Heart size={34} weight="fill" className="wish-heart-fill absolute inset-0" aria-hidden />
              </span>
            </button>
          </div>
          {images.length > 1 ? (
            <div className="mt-3 flex shrink-0 gap-2 overflow-x-auto">
              {images.map((img, i) => (
                <button
                  key={img.id || i}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`h-20 w-16 shrink-0 overflow-hidden border ${
                    i === activeImage ? 'border-[var(--color-border-strong)]' : 'border-transparent'
                  }`}
                >
                  <img src={img.url} alt={img.alt || product.name} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <div>
            <h1 className="text-3xl font-semibold tracking-wide">{product.name}</h1>
            <p className="mt-1 text-[var(--color-text-muted)]">{product.title}</p>
          </div>
          <p className="mt-4 text-lg font-medium">
            {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? (
              <s className="mr-3 text-[var(--color-text-muted)]">{formatInr(product.compareAtPrice)}</s>
            ) : null}
            <span>{formatInr(product.price)}</span>
          </p>
          <p className="mt-2 text-sm font-medium">
            {selectedVariant
              ? Number(selectedVariant.stockQty) > 0
                ? `${selectedVariant.stockQty} remaining in stock`
                : 'Out of stock'
              : `${(product.variants || []).reduce((sum, variant) => sum + (Number(variant.stockQty) || 0), 0)} remaining across sizes`}
          </p>
          {product.namingNote ? (
            <p className="mt-2 text-xs text-[var(--color-text-subtle)]">{product.namingNote}</p>
          ) : null}

          {colours.length > 0 ? (
            <div className="mt-8">
              <p className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                Colour — {colour || colours[0].colourName}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {colours.map((c) => (
                  <button
                    key={c.colourName}
                    type="button"
                    onClick={() => {
                      setColour(c.colourName);
                      setSize(null);
                    }}
                    className={`min-h-11 border px-3 text-sm ${
                      (colour || colours[0].colourName) === c.colourName
                        ? 'border-[var(--color-border-strong)]'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    {c.colourName}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                Size
              </p>
              {product.sizeChart?.rows?.some((row) => row.values?.some((value) => String(value || '').trim())) ? (
                <button type="button" onClick={() => setSizeOpen(true)} className="text-xs underline underline-offset-4">
                  DON&apos;T GUESS YOUR SIZE.
                </button>
              ) : (
                <Link to="/help/size-guide" className="text-xs underline underline-offset-4">
                  DON&apos;T GUESS YOUR SIZE.
                </Link>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {sizes.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={!v.available}
                  onClick={() => setSize(v.size)}
                  className={`min-h-11 min-w-11 border px-3 text-sm disabled:opacity-30 ${
                    (size || sizes[0]?.size) === v.size
                      ? 'border-[#1a1a1a] bg-[#141414] text-[#F5F2EC]'
                      : 'border-[var(--color-border)] text-[#141414]'
                  }`}
                >
                  {v.size}
                  <span className="mt-0.5 block text-[10px] tracking-normal opacity-70">
                    {Number(v.stockQty) > 0 ? `${v.stockQty} left` : 'None'}
                  </span>
                </button>
              ))}
            </div>
            {product.modelInfo || product.sizeGuide ? (
              <div className="mt-3 space-y-1 text-sm text-[var(--color-text-muted)]">
                {product.modelInfo ? <p>{product.modelInfo}</p> : null}
                {product.sizeGuide ? <p className="whitespace-pre-line">{product.sizeGuide}</p> : null}
              </div>
            ) : null}
            <p className="mt-3 text-sm text-[var(--color-text-muted)]">
              {selectedVariant
                ? Number(selectedVariant.stockQty) > 0
                  ? `${selectedVariant.stockQty} in stock · ${selectedVariant.size} / ${selectedVariant.colourName}`
                  : `Out of stock · ${selectedVariant.size} / ${selectedVariant.colourName}`
                : 'Select a size'}
            </p>
          </div>

          {product.allowsPersonalization ? (
            <div className="mt-6 space-y-4">
              <label className="block text-sm">
                Front text
                <input
                  className="mt-1 w-full border-b border-[var(--color-border)] bg-transparent py-2 outline-none"
                  maxLength={24}
                  value={personalization.textFront}
                  onChange={(e) => setPersonalization((p) => ({ ...p, textFront: e.target.value }))}
                  required
                />
              </label>
              <label className="block text-sm">
                Back text (optional)
                <input
                  className="mt-1 w-full border-b border-[var(--color-border)] bg-transparent py-2 outline-none"
                  maxLength={24}
                  value={personalization.textBack}
                  onChange={(e) => setPersonalization((p) => ({ ...p, textBack: e.target.value }))}
                />
              </label>
            </div>
          ) : null}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              className={`flex-1 ${inBag ? 'border-[#1c4332]' : ''}`}
              loading={add.isPending}
              disabled={!selectedVariant?.available}
              onClick={() => {
                if (!requireFrontText()) return;
                track('add_to_cart', {
                  currency: 'INR',
                  value: Number(product.price) || 0,
                  items: [{ item_id: product.id, item_name: product.name, quantity: 1 }],
                });
                add.mutate(addPayload());
              }}
            >
              {inBag ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Check size={16} weight="bold" />
                  Added
                </span>
              ) : (
                'Add to Bag'
              )}
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              disabled={!selectedVariant?.available}
              onClick={() => {
                if (!selectedVariant || !requireFrontText()) return;
                const buyNow = {
                  productId: product.id,
                  variantId: selectedVariant.id,
                  quantity: 1,
                  name: product.name,
                  title: product.title,
                  slug: product.slug,
                  size: selectedVariant.size,
                  colourName: selectedVariant.colourName,
                  image: images[0] || product.image,
                  lineTotal: Number(selectedVariant.price) || selectedVariant.price,
                  personalization: product.allowsPersonalization
                    ? {
                        textFront: personalization.textFront.trim(),
                        ...(personalization.textBack.trim()
                          ? { textBack: personalization.textBack.trim() }
                          : {}),
                      }
                    : undefined,
                };
                setBuyNow(buyNow);
                navigate('/checkout?mode=buynow', { state: buyNow });
              }}
            >
              Buy Now
            </Button>
          </div>

          <div className="mt-10 space-y-3 border-t border-[var(--color-border)] pt-6">
            {[
              ['Description', product.description],
              ['Key features', featuresText],
              ['Details', product.details],
              ['Fabric & materials', product.fabric],
              ['Fit', product.fit],
              ['Care', product.care || 'COLD WASH. LOW DRAMA.'],
              ['Shipping & Returns', product.shippingNote],
            ]
              .filter(([, body]) => body)
              .map(([label, body]) => (
                <details key={label} name="product-details" className="group border-b border-[var(--color-border)] pb-3">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium">
                    {label}
                    <span className="text-[var(--color-text-subtle)] group-open:hidden">+</span>
                    <span className="hidden text-[var(--color-text-subtle)] group-open:inline">−</span>
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-muted)]">
                    {body}
                  </p>
                </details>
              ))}
          </div>

        </div>
      </div>
      {sizeOpen && product.sizeChart?.rows?.some((row) => row.values?.some((value) => String(value || '').trim())) ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSizeOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Don't guess your size"
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto bg-[var(--color-bg)] p-6 shadow-xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Close"
                className="inline-flex h-11 w-11 items-center justify-center"
                onClick={() => setSizeOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <SizeChartView chart={product.sizeChart} />
          </div>
        </div>
      ) : null}
      <section className="mt-16 border-t border-[var(--color-border)] pt-10">
        <h2 className="text-xl font-semibold">Questions</h2>
        <div className="mt-4 border border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
          {PRODUCT_FAQS.map((item) => (
            <details key={item.q} className="group border-b border-[var(--color-border)] last:border-b-0">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <item.icon size={18} className="shrink-0 text-[var(--color-brand)]" aria-hidden />
                <span className="flex-1">{item.q}</span>
              </summary>
              <p className="px-4 pb-4 pl-11 text-sm leading-relaxed text-[var(--color-text-muted)]">{item.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">
          <Link to="/help/returns" className="underline">Returns & exchanges</Link>
          <span className="mx-2">·</span>
          <Link to="/help/shipping" className="underline">Shipping</Link>
        </p>
      </section>
      {product.related?.length ? (
        <section className="mt-16 border-t border-[var(--color-border)] pt-12">
          <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
            Suggested
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-wide">
            {product.categories?.[0]?.name ? `More ${product.categories[0].name}` : 'More from the edit'}
          </h2>
          <div className="mt-8">
            <ProductGrid products={product.related.slice(0, 4)} />
          </div>
        </section>
      ) : null}
      <ProductInstagram product={product} />
    </div>
  );
}
