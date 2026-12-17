import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { catalogApi } from '../api/client';
import { Seo } from '../components/seo/Seo';
import { AboutPage, FaqPage, ReturnsPage, ShippingPage, SizeGuidePage, StoryPage } from '../components/content/StorePages';

const BRAND_BANNER = {
  'about-us': {
    kicker: 'About TheRuux',
    headline: 'Not made to fit in. Made to move beyond.',
    description: 'Contemporary Indian streetwear for people who see fashion as self-expression. TheRuux — Beyond Boundaries.',
  },
  'our-story': {
    kicker: 'Our Story',
    headline: 'Born in India. Inspired by the streets. Driven by individuality.',
    description: 'TheRuux was born in India, connecting cultural roots with contemporary streetwear. Beyond Boundaries.',
  },
};

const TITLES = {
  'about-us': 'About Us',
  'our-story': 'Our Story',
  'size-guide': 'Size Guide',
  'returns-exchanges': 'Returns & Exchanges',
  'shipping-delivery': 'Shipping & Delivery',
  faqs: 'FAQs',
};

const STRUCTURED = {
  'about-us': AboutPage,
  'our-story': StoryPage,
  'size-guide': SizeGuidePage,
  'returns-exchanges': ReturnsPage,
  'shipping-delivery': ShippingPage,
  faqs: FaqPage,
};

const SLUG_MAP = {
  'size-guide': 'size-guide',
  shipping: 'shipping-delivery',
  returns: 'returns-exchanges',
  faqs: 'faqs',
  privacy: 'privacy',
  terms: 'terms',
  'about-us': 'about-us',
  'our-story': 'our-story',
  contact: 'contact',
};

export function CmsPage({ slug: slugProp, title: titleProp }) {
  const params = useParams();
  const { pathname } = useLocation();
  const raw = slugProp || params.slug;
  const apiSlug = SLUG_MAP[raw] || raw;
  const { data, isLoading } = useQuery({
    queryKey: ['page', apiSlug],
    queryFn: () => catalogApi.page(apiSlug),
    retry: false,
  });

  const title = data?.title || titleProp || TITLES[apiSlug] || raw?.replace(/-/g, ' ');
  const body = data?.body;
  const banner = BRAND_BANNER[apiSlug];
  const hasBanner = Boolean(banner);
  const Page = STRUCTURED[apiSlug];

  return (
    <div className="min-h-[70svh]">
      <Seo
        title={`${title} | TheRuux`}
        description={(banner?.description || body || title).replace(/\s+/g, ' ').slice(0, 160)}
        path={pathname}
      />
      {hasBanner && (
        // Explicit height: the image is absolutely positioned, and the fixed header overlaps the top.
        <section className="relative isolate flex min-h-[58svh] items-end overflow-hidden bg-[var(--color-bg-inverse)] pt-[calc(var(--header-height)+1.5rem)] md:min-h-[68svh]">
          <div className="absolute inset-0 -z-10 bg-[var(--color-bg-inverse)]" aria-hidden />
          <div className="mx-auto w-full max-w-[var(--container)] px-[var(--space-header-x)] pb-10 text-[#F5F2EC] md:pb-16">
            <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-white/60">{banner.kicker}</p>
            <h1 className="mt-3 max-w-4xl text-[length:var(--text-display)] font-semibold leading-[1.05]">{banner.headline}</h1>
            <p className="mt-6 text-sm uppercase tracking-[var(--tracking-caps)] text-white/70">Beyond Boundaries</p>
          </div>
        </section>
      )}
      <div className={`mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 ${hasBanner ? 'pt-12 md:pt-16' : 'pt-50'}`}>
        {!hasBanner ? (
          <>
            <nav className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
              <Link to="/">Home</Link>
              <span className="mx-2">/</span>
              <span>{title}</span>
            </nav>
            <h1 className="mt-4 text-3xl font-semibold md:text-4xl">{title}</h1>
          </>
        ) : null}
        {Page ? (
          <Page />
        ) : isLoading ? (
          <p className="mt-8 text-[var(--color-text-muted)]">Loading…</p>
        ) : (
          <div className={`mt-8 whitespace-pre-wrap text-base leading-relaxed text-[var(--color-text-muted)] ${apiSlug === 'privacy' || apiSlug === 'terms' ? 'max-w-none' : 'max-w-[var(--container-narrow)]'}`}>
            {body || 'Content coming soon.'}
          </div>
        )}
      </div>
    </div>
  );
}
