import { useState } from 'react';
import { Link } from 'react-router-dom';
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
          Opens when the order is marked Delivered, and stays open for 3 days. A reason is required.
        </IconCard>
        <IconCard icon={ArrowsLeftRight} title="Exchange · 7 days">
          Opens on the same delivery date and stays open for 7 days. After the return window closes, an exchange can still be requested until day 7.
        </IconCard>
        <IconCard icon={Clock} title="Cancel · 2 hours">
          You can cancel only while the order is still pending, and only within 2 hours of placing it.
        </IconCard>
      </div>

      <section className={card}>
        <h2 className="text-lg font-semibold">What we need</h2>
        <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
          <li>The piece should be unused, with the original tags.</li>
          <li>We inspect it before a refund or a replacement.</li>
          <li>One request per order. A second return or exchange cannot be opened on the same order.</li>
          <li>A request cannot be opened before delivery, or after its window has closed.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold">How a request works</h2>
        <div className="mt-4">
          <Steps
            items={[
              'Wait until the order is marked Delivered.',
              'Open the order in your account.',
              'Write the reason, then send a return within 3 days or an exchange within 7 days.',
              'We inspect the piece before we refund it or send a replacement.',
            ]}
          />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <IconCard icon={CreditCard} title="Prepaid refunds">
          A refund on a paid order goes back to the original payment method.
        </IconCard>
        <IconCard icon={Package} title="Cash on delivery">
          A cash-on-delivery refund is sent only after the returned piece passes inspection.
        </IconCard>
      </section>

      <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
        Pending means we have not taken a successful online payment, or a cash-on-delivery order is still waiting to be processed. Once the 2 hours pass, or the order is paid, shipped, or delivered, write to us through <Link to="/contact" className="underline">Contact</Link>.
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
        a: 'Yes, while the order is still pending, and only within 2 hours of placing it. After that, or once it is paid, shipped, or delivered, write to us through Contact.',
      },
    ],
  },
  {
    icon: ArrowUUpLeft,
    title: 'Returns',
    items: [
      {
        q: 'When can I return a piece?',
        a: 'A return opens after the order is marked Delivered, and stays open for 3 days. The request needs a reason. The piece should be unused, with its original tags. We inspect it before a refund.',
      },
      {
        q: 'Where does the refund go?',
        a: 'Prepaid refunds go back to the original payment method. Cash on delivery is refunded only after the returned piece passes inspection.',
      },
    ],
  },
  {
    icon: ArrowsLeftRight,
    title: 'Exchanges',
    items: [
      {
        q: 'How long is the exchange window?',
        a: 'An exchange stays open for 7 days after delivery and needs a reason. After the 3-day return window, an exchange can still be requested until day 7. One request per order.',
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

export function AboutPage() {
  return (
    <div className="space-y-10">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        TheRuux is an Indian streetwear label. The clothes are cut clean, then given a point of view: graphics, denim, embroidery, and the details you notice up close. We sell from theruux.in.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        <IconCard icon={TShirt} title="Quiet, then the detail">
          Pieces feel quiet at first glance. The personality is in the graphic, the hardware, the denim, the unexpected strap or stud.
        </IconCard>
        <IconCard icon={Tag} title="The brief">
          Beyond Boundaries is the brief: cross the line between a fashion editorial and everyday wear, without getting loud for the sake of noise.
        </IconCard>
        <IconCard icon={Package} title="What we ship">
          Each piece is listed with its fabric, fit, and size run. What you see on the product page is what we ship.
        </IconCard>
      </div>
      <section className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`}>
        <div>
          <p className={label}>Questions</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--color-text-muted)]">
            Order questions go through the contact form. Include the order number when you have one.
          </p>
        </div>
        <Link to="/contact" className="shop-continue inline-flex min-h-11 items-center justify-center border px-4 text-sm font-medium">
          Contact
        </Link>
      </section>
    </div>
  );
}

export function StoryPage() {
  return (
    <div className="space-y-10">
      <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)]">
        Udbhav is the collection about beginning again. The name means origin, an emergence. It is the launch collection.
      </p>
      <blockquote className={`${card} text-2xl font-semibold leading-snug md:text-3xl`}>
        We are still early. The attitude is not.
      </blockquote>
      <div className="grid gap-4 md:grid-cols-2">
        <IconCard icon={TShirt} title="Made to be worn">
          Graphics, denim construction, embroidery, and experimental detailing. The clothes are made to be worn, not just looked at.
        </IconCard>
        <IconCard icon={Tag} title="A name, then a title">
          Each piece carries a one-word name and a clear product title, so the story and the search both work.
        </IconCard>
      </div>
      <section className={card}>
        <h2 className="text-lg font-semibold">What the collection looks at</h2>
        <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
          Beginnings, transformation, ambition, freedom, and self-expression. The rest of the line follows the same idea: a name with a meaning, a cut you can live in, and a finish that holds up.
        </p>
      </section>
    </div>
  );
}
