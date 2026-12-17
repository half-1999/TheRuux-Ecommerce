import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowsLeftRight,
  ArrowUUpLeft,
  CaretDown,
  Clock,
  CreditCard,
  Lightning,
  MapPin,
  Package,
  Ruler,
  TShirt,
  Tag,
  Truck,
} from '@phosphor-icons/react';
import { SizeGuide } from '../size/SizeGuide';
import { catalogApi } from '../../api/client';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)]';
const label = 'text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]';

function IconCard({ icon: Icon, title, children }) {
  return (
    <article className={card}>
      <Icon size={22} className="text-[var(--color-brand)]" aria-hidden />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <div className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">{children}</div>
    </article>
  );
}

function Steps({ items }) {
  return (
    <ol className="space-y-4">
      {items.map((item, index) => (
        <li key={item} className="flex gap-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--color-brand)] text-sm font-semibold text-white">
            {index + 1}
          </span>
          <p className="pt-1 text-sm leading-relaxed">{item}</p>
        </li>
      ))}
    </ol>
  );
}

function Accordion({ items }) {
  const [open, setOpen] = useState(items[0]?.q || null);
  return (
    <div className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
      {items.map((item) => {
        const on = open === item.q;
        return (
          <div key={item.q} className="border-b border-[var(--color-border)] last:border-b-0">
            <button
              type="button"
              className="plain-hover flex min-h-11 w-full items-center justify-between gap-4 px-4 py-4 text-left text-sm font-medium"
              aria-expanded={on}
              onClick={() => setOpen(on ? null : item.q)}
            >
              {item.q}
              <CaretDown size={16} className={`shrink-0 transition-transform duration-200 ${on ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {on ? <p className="px-4 pb-4 text-sm leading-relaxed text-[var(--color-text-muted)]">{item.a}</p> : null}
          </div>
        );
      })}
    </div>
  );
}

export function SizeGuidePage() {
  return (
    <div className="mt-8 space-y-8">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        These are garment measurements in inches. Pick the size closest to a piece you already like, then check the chart on the product page. Some pieces have their own size run.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        <IconCard icon={Ruler} title="Keep the tape level">
          Measure with a soft tape. Keep it flat, snug, and not tight.
        </IconCard>
        <IconCard icon={TShirt} title="Use a piece you own">
          Lay a shirt or pair of pants that fits you, and compare those numbers with the chart.
        </IconCard>
        <IconCard icon={Tag} title="Read the product chart">
          When a product page has its own chart, use that one. It is the measurement for that piece.
        </IconCard>
      </div>
      <SizeGuide />
    </div>
  );
}

export function ReturnsPage() {
  return (
    <div className="mt-8 space-y-10">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        A return or an exchange starts only after the order is marked Delivered. You send the request from the order in your account, with a reason.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        <IconCard icon={ArrowUUpLeft} title="Return · 3 days">
          Opens when the order is marked Delivered, and stays open for 3 days. The deadline is counted from the delivery date on the order.
        </IconCard>
        <IconCard icon={ArrowsLeftRight} title="Exchange · 7 days">
          Opens on the same delivery date and stays open for 7 days. A same-size change or another piece both use this window.
        </IconCard>
        <IconCard icon={Clock} title="Cancel · 24 hours">
          You can cancel while the order is pending or paid, until it is marked Processing, and only within 24 hours of placing it. After 24 hours the cancel option closes.
        </IconCard>
      </div>

      <section className={card}>
        <h2 className="text-lg font-semibold">What we need</h2>
        <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
          <li>The piece should be unused, with the original tags.</li>
          <li>We inspect it before a refund or a replacement. Stock is added back only when that inspection passes.</li>
          <li>One open request per piece. A rejected request can be sent again while the window is still open.</li>
          <li>A return refund is what you paid for that piece after discounts, minus a ₹150 return service charge taken once, paid to the bank account you submit. Shipping is not refunded with the piece.</li>
          <li>An exchange has no service charge. The difference uses both listed prices. If the replacement costs more, you pay that difference online through Cashfree. Cash on delivery is not offered for that payment. If it costs less, the difference is refunded to your bank account.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold">How a request works</h2>
        <div className="mt-4">
          <Steps
            items={[
              'Wait until the order is marked Delivered. The return and exchange dates are counted from that delivery.',
              'Open the order in your account and choose the piece.',
              'Choose a reason, add photos, and for a refund add the bank account.',
              'We review the request, collect the piece, and inspect it before a refund or a replacement is sent.',
            ]}
          />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <IconCard icon={CreditCard} title="Return refund">
          Approved returns refund what you paid for the piece after discounts, minus the ₹150 return service charge once, to the bank account on the request, after inspection. A return is never refunded just because it was submitted.
        </IconCard>
        <IconCard icon={Package} title="Exchange difference">
          A higher-priced replacement is paid through Cashfree after inspection. A lower-priced replacement refunds the listed-price difference to your bank account. Equal listed prices need no payment. There is no exchange service charge.
        </IconCard>
      </section>

      <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
        You can cancel an order from your account within 24 hours of placing it, until it is marked Processing. After 24 hours, or once it is processing, use <Link to="/contact" className="underline">Contact</Link>.
      </p>
    </div>
  );
}

export function ShippingPage() {
  return (
    <div className="mt-8 space-y-10">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        We ship across India. You choose standard or express at checkout, and the charge is shown before you pay.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <IconCard icon={Package} title="Standard · 3 to 5 business days">
          The usual option. Any charge for this method is listed at checkout.
        </IconCard>
        <IconCard icon={Lightning} title="Express · 1 to 2 business days">
          The faster option. Its charge is listed next to it at checkout, before you pay.
        </IconCard>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <IconCard icon={CreditCard} title="How you pay">
          Cash on delivery is collected when the order arrives. Online payment is taken by Cashfree. An online order is confirmed only after that payment is verified.
        </IconCard>
        <IconCard icon={MapPin} title="Tracking">
          A tracking note is added when the order is marked shipped. You can read it under Account, then Orders. Delivery times can move during festivals, or if the address needs a correction.
        </IconCard>
      </div>
      <section>
        <h2 className="text-lg font-semibold">From checkout to your door</h2>
        <div className="mt-4">
          <Steps
            items={[
              'You place the order and choose standard or express.',
              'Cash on delivery is confirmed when you place it. An online order is confirmed when Cashfree reports the payment as paid.',
              'We ship the order. The tracking note appears once it is marked shipped.',
              'It arrives in the window you chose. If the address needs a correction, or it is a festival period, the date can move.',
            ]}
          />
        </div>
      </section>
    </div>
  );
}

const FAQ = [
  {
    icon: Package,
    title: 'Orders',
    items: [
      {
        q: 'When is my order placed?',
        a: 'A cash-on-delivery order is placed when you confirm checkout. An online order is placed when Cashfree confirms the payment.',
      },
      {
        q: 'How do I see an order?',
        a: 'Sign in, open Account, then Orders. The order page shows the status, the pieces, and the address we ship to.',
      },
      {
        q: 'Can I add text to a tee?',
        a: 'IDENTITY takes front text, which is required, and optional back text. You add it with Buy Now or Add to Bag.',
      },
    ],
  },
  {
    icon: Clock,
    title: 'Cancel',
    items: [
      {
        q: 'Can I cancel?',
        a: 'Yes, within 24 hours of placing it, until the order is marked Processing. After 24 hours the cancel option closes even if the order is still waiting. Once it is processing, shipped, or delivered, write to us through Contact.',
      },
    ],
  },
  {
    icon: ArrowUUpLeft,
    title: 'Returns',
    items: [
      {
        q: 'When can I return a piece?',
        a: 'A return opens after the order is marked Delivered, and stays open for 3 days from that delivery date. Choose a reason, add photos, and give the bank account for the refund. The refund is what you paid for the piece after discounts, minus a ₹150 return service charge taken once, after we inspect the piece.',
      },
      {
        q: 'Where does the refund go?',
        a: 'To the bank account you submit with the return, after the piece passes inspection. The ₹150 return service charge is deducted once from what you paid for that piece.',
      },
    ],
  },
  {
    icon: ArrowsLeftRight,
    title: 'Exchanges',
    items: [
      {
        q: 'How long is the exchange window?',
        a: 'An exchange stays open for 7 days after delivery. You can choose another size or variant of the same piece, or another product. The difference uses listed prices, not the discounted amount you paid. There is no exchange service charge. A higher price is paid through Cashfree. A lower price is refunded to your bank account.',
      },
    ],
  },
  {
    icon: Truck,
    title: 'Shipping',
    items: [
      {
        q: 'Where do you ship?',
        a: 'Across India.',
      },
      {
        q: 'How long does delivery take?',
        a: 'Standard is 3 to 5 business days. Express is 1 to 2 business days. The choice and the charge are shown at checkout.',
      },
      {
        q: 'How do I track a parcel?',
        a: 'A tracking note is added when the order is marked shipped. Open the order in your account to read it.',
      },
    ],
  },
  {
    icon: Ruler,
    title: 'Size and fit',
    items: [
      {
        q: 'Are the pieces unisex?',
        a: 'Yes. The shop is organised by product type: shirts, t-shirts, bottoms, and sets.',
      },
      {
        q: 'What does oversized mean here?',
        a: 'Dropped shoulders, a roomier body, and an intentional length. Use the size guide, and the notes on the product page.',
      },
      {
        q: 'Are the chart numbers body measurements?',
        a: 'No. The size guide shows garment measurements in inches. If a product has its own chart, that chart is the one for that piece.',
      },
    ],
  },
];

export function FaqPage() {
  return (
    <div className="mt-8 space-y-10">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        Short answers for orders, shipping, size, and returns. For anything about a specific order, include the order number in <Link to="/contact" className="underline">Contact</Link>.
      </p>
      {FAQ.map((group) => (
        <section key={group.title}>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <group.icon size={20} className="text-[var(--color-brand)]" aria-hidden />
            {group.title}
          </h2>
          <div className="mt-4">
            <Accordion items={group.items} />
          </div>
        </section>
      ))}
    </div>
  );
}

const IDENTITY = [
  ['01', 'Identity', 'Contemporary Indian streetwear'],
  ['02', 'Personality', 'Bold · Rebellious · Expressive · Progressive'],
  ['03', 'Philosophy', 'Individuality over conformity'],
  ['04', 'Audience', 'People who see fashion as self-expression'],
];

const DEFINES = [
  ['Individuality', 'Everyone has a unique identity. The designs are there so you can express yours, without seeking approval or following an expectation.'],
  ['Street culture', 'Streetwear is more than a fashion category. It reflects culture, creativity, music, art, and the communities that shape it. That spirit is in the work.'],
  ['Comfort meets character', 'Style should feel as good as it looks. Wearable design, everyday versatility, and a look with a point of view.'],
  ['Design without limits', 'Creativity thrives when conventions are challenged. The work comes from experimentation, evolving influences, and a willingness to look again.'],
  ['Rooted in India. Open to the world.', 'The identity begins in India. The inspiration has no border. Cultural roots, and a look toward the future of streetwear.'],
];

function Prose({ children }) {
  return <div className="max-w-3xl space-y-5 text-base leading-relaxed text-[var(--color-text-muted)]">{children}</div>;
}

function IdentityIndex() {
  return (
    <section aria-label="Brand" className="grid overflow-hidden border border-[var(--color-border)] lg:grid-cols-[minmax(16rem,0.78fr)_1fr]">
      <div className="flex min-h-64 flex-col justify-between bg-[var(--color-brand)] p-6 text-[#F5F2EC] md:p-10">
        <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-white/70">05 · Tagline</p>
        <p className="mt-10 font-[family-name:var(--font-script)] text-[length:var(--text-hero-script)] leading-[0.95]">Beyond Boundaries</p>
      </div>
      <dl className="bg-[var(--color-bg-elevated)]">
        {IDENTITY.map(([n, term, value]) => (
          <div key={term} className="grid gap-2 border-b border-[var(--color-border)] px-6 py-6 last:border-b-0 sm:grid-cols-[9.5rem_1fr] sm:items-baseline sm:gap-6 md:px-8">
            <dt className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
              {n} {term}
            </dt>
            <dd className="text-xl font-semibold leading-snug md:text-2xl">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function AboutPage() {
  return (
    <div className="space-y-16 md:space-y-20">
      <Prose>
        <p>Fashion is more than what you wear. It is an expression of who you are, what you believe, and how you choose to show up in the world.</p>
        <p>At TheRuux, clothing is not about fitting an expectation. It is about breaking away from one. Rooted in street culture and inspired by individuality, the label makes contemporary streetwear that brings distinctive design, everyday comfort, and a bold point of view into the same piece.</p>
        <p>Every silhouette and detail follows the same belief. Personal style should be authentic, effortless, and entirely your own. Style has no rules. Identity has no limits. Creativity should not be restricted by convention.</p>
        <p>Whether you are making a statement or simply expressing yourself, TheRuux is built so you can wear your identity without compromise. The work is not there to follow a trend. It is for people who choose their own direction.</p>
        <p className="text-lg font-semibold text-[var(--color-text)]">We challenge boundaries. TheRuux — Beyond Boundaries.</p>
      </Prose>

      <IdentityIndex />

      <section>
        <p className={label}>What defines us</p>
        <h2 className="mt-3 max-w-xl text-3xl font-semibold leading-tight">Five ideas the clothes have to live up to.</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-2">
          {DEFINES.map(([title, text], index) => (
            <li key={title} className={`${card} ${index === DEFINES.length - 1 ? 'md:col-span-2' : ''}`}>
              <p className="font-mono text-xs text-[var(--color-brand)]">0{index + 1}</p>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-text-muted)]">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="bg-[var(--color-brand)] p-6 text-[#F5F2EC] md:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-white/70">Vision</p>
          <h2 className="mt-3 text-2xl font-semibold leading-snug">A distinct voice in contemporary streetwear.</h2>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-white/80">
            <p>A brand that represents individuality, creative freedom, and a culture that moves beyond limitations.</p>
            <p>A community where people are free to explore who they are, keep their differences, and express themselves without a boundary drawn for them.</p>
          </div>
        </article>
        <article className={card}>
          <p className={label}>Mission</p>
          <h2 className="mt-3 text-2xl font-semibold leading-snug">Streetwear with a point, and a cut you can live in.</h2>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
            <p>Meaningful streetwear that combines distinctive design, everyday comfort, and contemporary influences.</p>
            <p>The aim is more than a collection. It is a connection with people who treat fashion as self-expression, and treat individuality as something worth celebrating.</p>
          </div>
        </article>
      </section>

      <section className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`}>
        <div>
          <p className={label}>On the product page</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--color-text-muted)]">
            Each piece is listed with its fabric, fit, and size run. Graphics, denim, and embroidery are called out there. What you see is what ships from theruux.in. Order questions go through Contact. Include the order number when you have one.
          </p>
        </div>
        <Link to="/contact" className="shop-continue inline-flex min-h-11 shrink-0 items-center justify-center border px-4 text-sm font-medium">
          Contact
        </Link>
      </section>
    </div>
  );
}

const STORY = [
  {
    n: '01',
    title: 'Origin',
    text: 'TheRuux was born in India with a vision to bring a fresh perspective to contemporary streetwear. The references are India’s diverse culture, an evolving creative landscape, youth expression, and a growing street-style movement. The aim was a label that connects cultural roots with modern fashion.',
  },
  {
    n: '02',
    title: 'The exchange',
    text: 'India holds contrasts, colour, creativity, and individuality in the same frame. Streets, communities, traditions, and emerging subcultures trade ideas all the time. That energy is the approach to design.',
  },
  {
    n: '03',
    title: 'The clothes',
    text: 'Those influences become contemporary silhouettes, a distinctive look, and pieces you can wear on an ordinary day. The collections are for people who want comfort and still refuse to compromise on character. Clothing as an extension of personality, not only a necessity.',
  },
  {
    n: '04',
    title: 'More than a label',
    text: 'TheRuux is building a space for self-expression and creative freedom, for a generation that refuses to be defined by limitations.',
  },
];

export function StoryPage() {
  const shots = useQuery({
    queryKey: ['story-udbhav'],
    queryFn: () => catalogApi.collection('udbhav'),
    staleTime: 60_000,
    retry: false,
  });
  const collection = shots.data;
  const piece = collection?.products?.[0];
  const productShot = piece?.image?.url || '';
  const hero = collection?.heroMediaType === 'video' ? '' : collection?.heroMediaUrl || '';
  const shot = productShot || (hero.includes('res.cloudinary.com') ? hero : '');

  return (
    <div className="space-y-20 md:space-y-28">
      <section className="grid items-end gap-8 border-b border-[var(--color-border)] pb-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16 lg:pb-16">
        <div>
          <p className={label}>The beginning</p>
          <h2 className="mt-3 text-3xl font-semibold leading-[1.1] md:text-5xl">A space for self-expression, not only a clothing label.</h2>
        </div>
        <p className="max-w-xl text-base leading-relaxed text-[var(--color-text-muted)] md:text-lg">
          Rooted in identity. Driven by creativity. Inspired by culture. Made to go beyond.
        </p>
      </section>

      <section aria-label="The story">
        <ol className="border-t border-[var(--color-border)]">
          {STORY.map((chapter) => (
            <li key={chapter.n} className="grid gap-3 border-b border-[var(--color-border)] py-8 md:grid-cols-[7.5rem_14rem_1fr] md:items-baseline md:gap-8 md:py-10">
              <p className="font-mono text-xs text-[var(--color-brand)]">{chapter.n}</p>
              <h3 className="text-xl font-semibold md:text-2xl">{chapter.title}</h3>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-muted)] md:text-base">{chapter.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg-elevated)] lg:grid-cols-2">
        <div className="relative min-h-72 bg-[var(--color-bg-muted)]">
          {shot ? (
            <img src={shot} alt={piece?.name ? `${piece.name} from Udbhav` : 'Udbhav'} className="absolute inset-0 h-full w-full object-cover" />
          ) : shots.isFetched ? (
            <div className="flex h-full min-h-72 items-end p-6">
              <p className="text-sm uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">The edit</p>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col justify-between gap-8 p-6 md:p-10">
          <div>
            <p className={label}>Launch collection</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight md:text-4xl">Udbhav</h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--color-text-muted)] md:text-base">
              Origin. An emergence. A beginning again. Graphics, denim, embroidery, and a cut made to be lived in.
            </p>
          </div>
          <Link to="/collections/udbhav" className="shop-continue inline-flex min-h-11 w-fit items-center border px-4 text-sm font-medium">
            View Udbhav
          </Link>
        </div>
      </section>

      <section>
        <p className={label}>How the work is held</p>
        <dl className="mt-6 grid gap-px bg-[var(--color-border)] md:grid-cols-3">
          {[
            ['Rooted', 'The identity begins in India.'],
            ['Open', 'The inspiration has no border.'],
            ['Worn', 'A piece has to earn its place in a real day.'],
          ].map(([term, text]) => (
            <div key={term} className="bg-[var(--color-bg)] p-6 md:p-8">
              <dt className="text-lg font-semibold">{term}</dt>
              <dd className="mt-3 text-sm leading-relaxed text-[var(--color-text-muted)]">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-8 bg-[var(--color-bg-inverse)] px-6 py-12 text-[#F5F2EC] md:px-12 md:py-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-16">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-white/60">The Ruux community</p>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.1] md:text-5xl">For those who choose their own path.</h2>
        </div>
        <div className="space-y-4 text-sm leading-relaxed text-white/80 md:text-base">
          <p>TheRuux is for the people who question the ordinary, keep their individuality, and are willing to stand apart. Creators, explorers, dreamers, rebels, and anyone who knows there is more than one way to define themselves.</p>
          <p>You do not need a category. You do not need a template. The strongest statement is being who you are. This is streetwear, and it is also a mindset.</p>
          <p className="pt-2 text-xs font-semibold uppercase tracking-[var(--tracking-caps)] text-[#F5F2EC]">TheRuux — Beyond Boundaries</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link to="/about" className="shop-continue inline-flex min-h-11 items-center justify-center border px-4 text-sm font-medium">
          About TheRuux
        </Link>
        <Link to="/collections/udbhav" className="shop-continue inline-flex min-h-11 items-center justify-center border px-4 text-sm font-medium">
          Udbhav
        </Link>
      </div>
    </div>
  );
}
