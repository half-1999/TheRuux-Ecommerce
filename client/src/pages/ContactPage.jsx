import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, EnvelopeSimple, InstagramLogo, MapPin, Phone, Timer } from '@phosphor-icons/react';
import { catalogApi } from '../api/client';
import { Button, Input } from '../components/ui';
import { Seo } from '../components/seo/Seo';
import { useAuthStore } from '../store/authStore';

const CATEGORIES = [
  ['order', 'Order Related'],
  ['product', 'Product Information'],
  ['size', 'Size & Fitting'],
  ['shipping', 'Shipping & Delivery'],
  ['returns', 'Returns & Refunds'],
  ['payment', 'Payment Issues'],
  ['general', 'General Inquiry'],
  ['other', 'Other'],
];

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4';

export function ContactPage() {
  const user = useAuthStore((s) => s.user);
  const info = useQuery({ queryKey: ['contact-info'], queryFn: catalogApi.contactInfo });
  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    category: 'general',
    orderNumber: '',
    subject: '',
    message: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      name: current.name || user.name || '',
      email: current.email || user.email || '',
      phone: current.phone || user.phone || '',
    }));
  }, [user]);

  const facts = [
    info.data?.email ? { icon: EnvelopeSimple, label: 'Support email', value: info.data.email } : null,
    info.data?.phone ? { icon: Phone, label: 'Phone', value: info.data.phone } : null,
    info.data?.address ? { icon: MapPin, label: 'Address', value: info.data.address } : null,
    info.data?.hours ? { icon: Clock, label: 'Working hours', value: info.data.hours } : null,
    info.data?.responseTime ? { icon: Timer, label: 'Response time', value: info.data.responseTime } : null,
  ].filter(Boolean);

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email.';
    if (!form.category) next.category = 'Choose a category.';
    if (!form.subject.trim()) next.subject = 'Enter a subject.';
    if (!form.message.trim()) next.message = 'Write a message.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setLoading(true);
    setError('');
    try {
      const result = await catalogApi.contact({
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        orderNumber: form.orderNumber.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setReference(result.reference);
    } catch (err) {
      setError(err.message || 'Could not send the message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pt-50 pb-24">
      <Seo title="Contact Us | TheRuux" description="Orders, sizing, and delivery. We read every note sent from this form." path="/contact" />
      <h1 className="text-3xl font-semibold">Contact Us</h1>
      <p className="mt-2 max-w-xl text-sm text-[var(--color-text-muted)]">Orders, sizing, and delivery. We read every note sent from this form.</p>
      <p className="mt-4 max-w-xl text-sm">Tell us what you need. A question about a size, an order, or a delivery is enough to start.</p>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">Customer support</h2>
          {facts.map((fact) => (
            <div key={fact.label} className={card}>
              <div className="flex items-start gap-3">
                <fact.icon size={18} aria-hidden />
                <div>
                  <p className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">{fact.label}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{fact.value}</p>
                </div>
              </div>
            </div>
          ))}
          {!info.isLoading && !facts.length ? (
            <div className={card}>
              <p className="text-sm text-[var(--color-text-muted)]">Use the form to reach us. Phone, address, and hours appear here when they are saved in store settings.</p>
            </div>
          ) : null}
          {info.data?.instagramUrl ? (
            <a href={info.data.instagramUrl} className={`${card} flex items-center gap-3`} target="_blank" rel="noreferrer">
              <InstagramLogo size={18} aria-hidden />
              <span className="text-sm">Instagram</span>
            </a>
          ) : null}
        </section>

        <section className={card}>
          {reference ? (
            <div>
              <h2 className="text-xl font-semibold">Message received</h2>
              <p className="mt-3 text-sm">Your reference number is <strong>{reference}</strong>. Keep it if you write to us again about the same note.</p>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={submit} noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <Input label="Full name" name="name" value={form.name} onChange={set('name')} error={errors.name} required autoComplete="name" />
                <Input label="Email address" name="email" type="email" value={form.email} onChange={set('email')} error={errors.email} required autoComplete="email" />
                <Input label="Phone number" name="phone" value={form.phone} onChange={set('phone')} autoComplete="tel" hint="Optional" />
                <label className="flex flex-col gap-2">
                  <span className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">Query category</span>
                  <select name="category" value={form.category} onChange={set('category')} className="min-h-11 border-0 border-b border-[var(--color-border)] bg-transparent py-2 outline-none focus:border-[var(--color-brand)]">
                    {CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <Input label="Order ID" name="orderNumber" value={form.orderNumber} onChange={set('orderNumber')} hint="Optional. Add it when the question is about an order." />
                <Input label="Subject" name="subject" value={form.subject} onChange={set('subject')} error={errors.subject} required />
              </div>
              <label className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">Message</span>
                <textarea required rows={6} value={form.message} onChange={set('message')} className="border border-[var(--color-border)] bg-transparent p-3 outline-none focus:border-[var(--color-brand)]" />
                {errors.message ? <span className="text-xs text-red-700">{errors.message}</span> : null}
              </label>
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <Button type="submit" loading={loading}>Send message</Button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
