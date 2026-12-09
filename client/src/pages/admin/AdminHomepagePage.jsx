import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, catalogApi } from '../../api/client';
import { Field, ImageField, Notice, PageHeader, VideoField } from '../../components/admin/AdminUI';
import { fmtDate } from '../../components/admin/adminFormat';

const PAGE_SLUGS = ['about-us', 'our-story', 'size-guide', 'shipping-delivery', 'returns-exchanges', 'faqs', 'contact', 'privacy', 'terms'];

/** Only the fields each storefront section actually renders. */
const SECTION_SPEC = {
  hero: {
    label: 'Hero',
    fields: ['title', 'subtitle', 'ctaLabel', 'ctaHref', 'media', 'gallery'],
    hints: { title: 'Large script headline' },
    galleryMax: 6,
    galleryHint: 'Extra stills. Shown when the background is an image, and if a video fails to load.',
  },
  new_arrivals: { label: 'New arrivals', fields: ['eyebrow', 'title', 'ctaLabel', 'ctaHref'], note: 'Choose up to 4 active products, in the order they should appear. Publish to update the homepage. With none chosen, the row stays the newest products marked New arrival.' },
  lookbook: {
    label: 'Lookbook',
    fields: ['eyebrow', 'title', 'gallery'],
    galleryMax: 12,
    altLabel: 'Label',
    galleryHint: 'Each image is one tile. The label sits on the photo. The link is where the tile opens. Leave the list empty to keep the built-in looks.',
  },
  udbhav: {
    label: 'Featured collection (Udbhav)',
    fields: ['eyebrow', 'title', 'subtitle', 'body', 'ctaLabel', 'ctaHref', 'media'],
    note: 'Empty fields fall back to the Udbhav collection’s own name, concept line, story and hero image.',
  },
  categories: { label: 'Find your silhouette', fields: ['eyebrow', 'title', 'subtitle'], note: 'Tiles and their photos come from visible categories — manage them under Categories.' },
  bestsellers: { label: 'Bestsellers', fields: ['eyebrow', 'title', 'ctaLabel', 'ctaHref', 'media'] },
  instagram: {
    label: 'The Ruux, out there',
    fields: ['eyebrow', 'title', 'subtitle', 'ctaLabel', 'ctaHref', 'gallery'],
    hints: { ctaHref: 'Instagram profile URL' },
    galleryMax: 6,
  },
  newsletter: { label: 'Newsletter', fields: ['title', 'body', 'ctaLabel'] },
};

const LABELS = {
  eyebrow: 'Eyebrow label',
  title: 'Heading',
  subtitle: 'Subheading',
  body: 'Body text',
  ctaLabel: 'Button label',
  ctaHref: 'Button link',
};
const LIMITS = { eyebrow: 80, title: 160, subtitle: 300, body: 2000, ctaLabel: 40, ctaHref: 1000 };
const linkOk = (v) => !v || /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v);

function statusOf(s) {
  if (!(s.draft || s.live).isActive) return ['', 'Hidden'];
  if (s.draft) return ['warn', 'Unpublished changes'];
  if (s.publishedAt) return ['ok', 'Published'];
  return ['', 'Built-in copy'];
}

function toForm(s) {
  const src = s.draft || s.live;
  return {
    title: src.title || '',
    subtitle: src.subtitle || '',
    body: src.body || '',
    ctaLabel: src.ctaLabel || '',
    ctaHref: src.ctaHref || '',
    mediaUrl: src.mediaUrl || '',
    mediaType: src.mediaType || 'none',
    sortOrder: src.sortOrder ?? 0,
    isActive: src.isActive !== false,
    eyebrow: src.config?.eyebrow || '',
    images: (src.config?.images || []).map((img) => ({ url: img.url || '', alt: img.alt || '', href: img.href || '' })),
    productIds: Array.isArray(src.config?.productIds) ? src.config.productIds.slice(0, 4) : [],
  };
}

function toBody(form, updatedAt, key) {
  const { eyebrow, images, productIds, ...rest } = form;
  const config = { eyebrow, images: images.filter((img) => img.url) };
  if (key === 'new_arrivals') config.productIds = (productIds || []).slice(0, 4);
  return {
    ...rest,
    sortOrder: Number(form.sortOrder) || 0,
    config,
    ...(updatedAt ? { expectedUpdatedAt: updatedAt } : {}),
  };
}

export function AdminHomepagePage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['admin-homepage'], queryFn: adminApi.homepage });
  const sections = data?.items || [];
  const [selected, setSelected] = useState(null);
  const active = sections.find((s) => s.key === selected) || sections[0];

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Homepage CMS' }]}
        title="Homepage CMS"
        description="Every heading, image and video on the landing page is edited here. Save a draft, then publish. An empty field keeps the designed line."
        actions={
          <a className="admin-btn" href="/" target="_blank" rel="noreferrer">
            View homepage
          </a>
        }
      />
      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {isLoading ? <p className="admin-muted">Loading sections…</p> : null}

      {active ? (
        <div className="admin-home-layout">
          <nav className="admin-card admin-stack" aria-label="Homepage sections">
            {sections.map((s) => {
              const [tone, label] = statusOf(s);
              return (
                <button
                  key={s.key}
                  type="button"
                  className={`admin-btn ${active.key === s.key ? 'admin-btn-primary' : ''}`}
                  style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4, width: '100%', height: 'auto', padding: '0.55rem 0.75rem', textAlign: 'left' }}
                  aria-current={active.key === s.key ? 'true' : undefined}
                  onClick={() => setSelected(s.key)}
                >
                  <span>{SECTION_SPEC[s.key]?.label || s.key}</span>
                  <span className={`admin-badge ${tone}`}>{label}</span>
                </button>
              );
            })}
          </nav>
          <SectionEditor key={`${active.key}-${active.updatedAt || 'new'}`} section={active} />
        </div>
      ) : null}

      <InstagramLinks />
      <HelpPages />
    </>
  );
}

function SectionEditor({ section }) {
  const qc = useQueryClient();
  const spec = SECTION_SPEC[section.key] || { label: section.key, fields: ['title', 'subtitle', 'body'] };
  const initial = toForm(section);
  const [form, setForm] = useState(initial);
  const [msg, setMsg] = useState(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const errors = {};
  if (!linkOk(form.ctaHref)) errors.ctaHref = 'Use a site path like /shop or a full https:// link.';
  if (form.images.some((img) => !linkOk(img.url) || !linkOk(img.href))) errors.gallery = 'Image and link URLs must be site paths or https:// links.';
  const invalid = Object.keys(errors).length > 0;

  const refresh = (text) => {
    setMsg({ tone: 'ok', text });
    qc.invalidateQueries({ queryKey: ['admin-homepage'] });
    qc.invalidateQueries({ queryKey: ['homepage'] });
  };
  const fail = (err) => setMsg({ tone: 'error', text: err.message });

  const saveDraft = () => adminApi.patchHomepage(section.key, toBody(form, section.updatedAt, section.key));
  const save = useMutation({ mutationFn: saveDraft, onSuccess: () => refresh('Draft saved — not live yet.'), onError: fail });
  const publish = useMutation({
    mutationFn: async () => {
      if (dirty || !section.draft) await saveDraft();
      return adminApi.publishHomepage(section.key);
    },
    onSuccess: () => refresh('Published — live on the homepage.'),
    onError: fail,
  });
  const discard = useMutation({ mutationFn: () => adminApi.discardHomepage(section.key), onSuccess: () => refresh('Draft discarded.'), onError: fail });
  const busy = save.isPending || publish.isPending || discard.isPending;

  const setImage = (i, patch) => setForm((f) => ({ ...f, images: f.images.map((img, x) => (x === i ? { ...img, ...patch } : img)) }));

  const text = (key) => (
    <Field key={key} label={LABELS[key]} error={errors[key]} hint={spec.hints?.[key] || (form[key].length > LIMITS[key] * 0.8 ? `${form[key].length}/${LIMITS[key]}` : null)}>
      {(fid) =>
        key === 'body' || key === 'subtitle' ? (
          <textarea id={fid} rows={key === 'body' ? 4 : 2} maxLength={LIMITS[key]} value={form[key]} onChange={set(key)} />
        ) : (
          <input id={fid} maxLength={LIMITS[key]} value={form[key]} onChange={set(key)} />
        )
      }
    </Field>
  );

  return (
    <section className="admin-card">
      <div className="admin-page-head" style={{ marginBottom: '0.75rem' }}>
        <div>
          <h2 style={{ marginBottom: 4 }}>{spec.label}</h2>
          <p className="admin-muted" style={{ margin: 0 }}>
            {section.publishedAt ? `Last published ${fmtDate(section.publishedAt)}.` : 'Not published yet. Empty fields keep the designed line until you publish your own.'}
            {section.draft ? ' A draft is waiting.' : ''}
          </p>
        </div>
        <div className="admin-page-actions">
          {section.draft ? (
            <button type="button" className="admin-btn" disabled={busy} onClick={() => window.confirm('Discard the unpublished draft?') && discard.mutate()}>
              Discard draft
            </button>
          ) : null}
          <button type="button" className="admin-btn" disabled={busy || invalid || !dirty} onClick={() => save.mutate()}>
            Save draft
          </button>
          <button type="button" className="admin-btn admin-btn-primary" disabled={busy || invalid} onClick={() => publish.mutate()}>
            {publish.isPending ? 'Publishing…' : 'Publish'}
          </button>
        </div>
      </div>
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>
        {msg?.text}
      </Notice>
      {spec.note ? <p className="admin-muted">{spec.note}</p> : null}
      {section.key === 'new_arrivals' ? (
        <ArrivalPicker value={form.productIds} onChange={(productIds) => setForm((f) => ({ ...f, productIds }))} />
      ) : null}

      <div className="admin-home-edit">
      <div>
      <div className="admin-row">
        <label className="admin-check">
          <input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Show this section
        </label>
        <Field label="Position" hint="Lower shows first">
          {(fid) => <input id={fid} type="number" min="0" max="100" value={form.sortOrder} onChange={set('sortOrder')} style={{ width: 90 }} />}
        </Field>
      </div>

      {spec.fields.map((key) => {
        if (LABELS[key]) return text(key);
        if (key === 'image') {
          return <ImageField key={key} label="Section image" folder={`homepage/${section.key}`} value={form.mediaUrl} aspect="16 / 9" onChange={(url) => setForm((f) => ({ ...f, mediaUrl: url, mediaType: url ? 'image' : 'none' }))} />;
        }
        if (key === 'media') {
          return (
            <div key={key}>
              <Field label="Background">
                {(fid) => (
                  <select id={fid} value={form.mediaType} onChange={set('mediaType')}>
                    <option value="video">Video</option>
                    <option value="image">Image slideshow / still</option>
                    <option value="none">Built-in default</option>
                  </select>
                )}
              </Field>
              {form.mediaType === 'video' ? (
                <VideoField label="Video" folder={`homepage/${section.key}`} value={form.mediaUrl} onChange={(url) => setForm((f) => ({ ...f, mediaUrl: url, mediaType: 'video' }))} />
              ) : form.mediaType === 'image' ? (
                <ImageField label="Section image" folder={`homepage/${section.key}`} value={form.mediaUrl} aspect="16 / 9" onChange={(url) => setForm((f) => ({ ...f, mediaUrl: url }))} />
              ) : null}
            </div>
          );
        }
        if (key === 'gallery') {
          return (
            <div key={key} className="admin-field">
              <label>{section.key === 'lookbook' ? 'Looks' : 'Images'} (up to {spec.galleryMax || 6})</label>
              {errors.gallery ? <span className="admin-field-error">{errors.gallery}</span> : null}
              <div className="admin-row">
                {form.images.map((img, i) => (
                  <div key={i} className="admin-card admin-stack">
                    <ImageField label={`Image ${i + 1}`} folder={`homepage/${section.key}`} value={img.url} aspect="4 / 5" onChange={(url) => setImage(i, { url })} />
                    <Field label={spec.altLabel || 'Alt text'}>{(fid) => <input id={fid} value={img.alt} maxLength={160} onChange={(e) => setImage(i, { alt: e.target.value })} />}</Field>
                    <Field label={section.key === 'instagram' ? 'Post link' : 'Link'}>{(fid) => <input id={fid} value={img.href} placeholder={section.key === 'instagram' ? 'https://instagram.com/p/…' : '/collections/udbhav'} onChange={(e) => setImage(i, { href: e.target.value })} />}</Field>
                    <button type="button" className="admin-btn admin-btn-sm admin-btn-danger" onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, x) => x !== i) }))}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              {form.images.length < (spec.galleryMax || 6) ? (
                <button type="button" className="admin-btn" onClick={() => setForm((f) => ({ ...f, images: [...f.images, { url: '', alt: '', href: '' }] }))}>
                  Add image
                </button>
              ) : null}
              <span className="admin-field-hint">{spec.galleryHint || 'Leave empty to use the built-in images.'}</span>
            </div>
          );
        }
        return null;
      })}
      </div>
      <aside className="admin-home-preview" aria-label="Section preview">
        {form.mediaType === 'video' && form.mediaUrl ? <video src={form.mediaUrl} muted playsInline autoPlay loop /> : null}
        {form.mediaType !== 'video' && (form.mediaUrl || form.images[0]?.url) ? <img src={form.mediaUrl || form.images[0].url} alt="" /> : null}
        <div className="copy">
          <p>{form.eyebrow || spec.label}</p>
          <strong>{form.title || 'Heading'}</strong>
          {form.subtitle ? <span>{form.subtitle}</span> : null}
          {form.body ? <span>{form.body}</span> : null}
        </div>
      </aside>
      </div>
    </section>
  );
}

function ArrivalPicker({ value, onChange }) {
  const [filter, setFilter] = useState('');
  const products = useQuery({
    queryKey: ['admin-products', 'new-arrivals'],
    queryFn: () => adminApi.products({ status: 'active', pageSize: 100, sort: 'name' }),
  });
  const items = products.data?.items || [];
  const byId = Object.fromEntries(items.map((product) => [product.id, product]));
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? items.filter((product) => `${product.name} ${product.title}`.toLowerCase().includes(needle))
    : items;

  const move = (index, step) => {
    const next = [...value];
    const target = index + step;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const toggle = (id) => {
    if (value.includes(id)) onChange(value.filter((picked) => picked !== id));
    else if (value.length < 4) onChange([...value, id]);
  };

  return (
    <div className="admin-field">
      <label>Homepage products</label>
      {products.isLoading ? <p className="admin-muted">Loading products…</p> : null}
      {products.error ? <p className="admin-field-error">{products.error.message}</p> : null}
      <ol style={{ margin: '0 0 0.75rem', padding: 0, listStyle: 'none' }}>
        {value.map((id, index) => {
          const product = byId[id];
          return (
            <li key={id} className="admin-split" style={{ gap: '0.5rem', padding: '0.35rem 0' }}>
              <span style={{ minWidth: 0 }}>
                {index + 1}. {product ? `${product.name} — ${product.title}` : 'Unavailable product'}
              </span>
              <button type="button" className="admin-btn admin-btn-sm" disabled={index === 0} onClick={() => move(index, -1)}>Up</button>
              <button type="button" className="admin-btn admin-btn-sm" disabled={index === value.length - 1} onClick={() => move(index, 1)}>Down</button>
              <button type="button" className="admin-btn admin-btn-sm admin-btn-danger" onClick={() => onChange(value.filter((picked) => picked !== id))}>Remove</button>
            </li>
          );
        })}
      </ol>
      {!value.length ? <p className="admin-muted">None chosen yet. The homepage keeps using the newest New arrival products until you publish a selection.</p> : null}
      <input
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder="Find a product"
        aria-label="Find a product"
        style={{ marginBottom: '0.5rem' }}
      />
      <div className="admin-checks" style={{ maxHeight: 280 }}>
        {visible.map((product) => {
          const checked = value.includes(product.id);
          return (
            <label key={product.id} className="admin-check" style={{ gridColumn: '1 / -1' }}>
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && value.length >= 4}
                onChange={() => toggle(product.id)}
              />
              {product.name} — {product.title}
            </label>
          );
        })}
      </div>
      {products.data?.total > items.length ? (
        <span className="admin-field-hint">Showing the first 100 active products. Search within that list.</span>
      ) : (
        <span className="admin-field-hint">{value.length} of 4 selected.</span>
      )}
    </div>
  );
}

function InstagramLinks() {
  const home = useQuery({ queryKey: ['homepage'], queryFn: catalogApi.homepage });
  const current = (home.data?.instagram?.links || []).map((l) => l.url).join('\n');
  return home.isLoading ? null : <InstagramLinksForm key={current} initial={current} />;
}

function InstagramLinksForm({ initial }) {
  const qc = useQueryClient();
  const [ig, setIg] = useState(initial);
  const [msg, setMsg] = useState(null);
  const urls = ig.split('\n').map((u) => u.trim()).filter(Boolean);
  const bad = urls.find((u) => !/^https?:\/\//i.test(u));
  const save = useMutation({
    mutationFn: () => adminApi.setHomepageInstagram(urls.map((url) => ({ url }))),
    onSuccess: () => {
      setMsg({ tone: 'ok', text: 'Instagram links saved.' });
      qc.invalidateQueries({ queryKey: ['homepage'] });
    },
    onError: (e) => setMsg({ tone: 'error', text: e.message }),
  });
  return (
    <section className="admin-card" style={{ marginTop: '1rem' }}>
      <h2>Instagram post links</h2>
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>
        {msg?.text}
      </Notice>
      <Field label="Post URLs" error={bad ? `Not a valid link: ${bad}` : null} hint="One per line, in tile order. Tiles without an editorial image link here.">
        {(fid) => <textarea id={fid} rows={4} value={ig} onChange={(e) => setIg(e.target.value)} />}
      </Field>
      <button type="button" className="admin-btn" disabled={Boolean(bad) || save.isPending} onClick={() => save.mutate()}>
        Save links
      </button>
    </section>
  );
}

function HelpPages() {
  const [slug, setSlug] = useState(PAGE_SLUGS[0]);
  const page = useQuery({ queryKey: ['admin-page', slug], queryFn: () => adminApi.page(slug) });
  return (
    <section className="admin-card" style={{ marginTop: '1rem' }}>
      <h2>Brand &amp; help pages</h2>
      <Field label="Page">
        {(fid) => (
          <select id={fid} value={slug} onChange={(e) => setSlug(e.target.value)}>
            {PAGE_SLUGS.map((s) => (
              <option key={s} value={s}>
                /{s}
              </option>
            ))}
          </select>
        )}
      </Field>
      {page.isLoading ? <p className="admin-muted">Loading…</p> : <PageForm key={`${slug}-${page.data?.updatedAt || ''}`} slug={slug} page={page.data} />}
    </section>
  );
}

function PageForm({ slug, page }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: page?.title || '', body: page?.body || '' });
  const [msg, setMsg] = useState(null);
  const save = useMutation({
    mutationFn: () => adminApi.upsertPage(slug, form),
    onSuccess: () => {
      setMsg({ tone: 'ok', text: `/${slug} saved.` });
      qc.invalidateQueries({ queryKey: ['admin-page', slug] });
      qc.invalidateQueries({ queryKey: ['page', slug] });
    },
    onError: (e) => setMsg({ tone: 'error', text: e.message }),
  });
  return (
    <>
      <Notice tone={msg?.tone} onClose={() => setMsg(null)}>
        {msg?.text}
      </Notice>
      {!page ? <p className="admin-muted">This page doesn&apos;t exist yet — saving creates it.</p> : null}
      <Field label="Title">{(fid) => <input id={fid} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />}</Field>
      <Field label="Body">{(fid) => <textarea id={fid} rows={10} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />}</Field>
      <button type="button" className="admin-btn admin-btn-primary" disabled={!form.title.trim() || save.isPending} onClick={() => save.mutate()}>
        Save page
      </button>
    </>
  );
}
