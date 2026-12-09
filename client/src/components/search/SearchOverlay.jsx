import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../../api/client';
import { useUiStore } from '../../store/uiStore';
import { EASE } from '../../animations/motion';
import { formatInr } from '../../lib/media';

export function SearchOverlay() {
  const open = useUiStore((s) => s.searchOpen);
  const close = useUiStore((s) => s.closeSearch);
  const [q, setQ] = useState('');

  const term = q.trim();
  const { data, isFetching } = useQuery({
    queryKey: ['search-overlay', term],
    queryFn: () => catalogApi.search(term),
    enabled: open && term.length > 0,
  });
  const picks = useQuery({
    queryKey: ['search-picks'],
    queryFn: () => catalogApi.bestsellers(4),
    enabled: open && term.length === 0,
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: catalogApi.categories,
    enabled: open && term.length === 0,
  });

  const results = data?.items || [];

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[var(--z-modal)] bg-[var(--color-bg)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE }}
        >
          <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pt-8">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                Search
              </p>
              <button
                type="button"
                className="min-h-11 text-sm"
                onClick={() => {
                  setQ('');
                  close();
                }}
              >
                Close
              </button>
            </div>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search TheRuux…"
              className="mt-6 w-full border-0 border-b border-[var(--color-border)] bg-transparent py-4 text-2xl outline-none placeholder:text-[var(--color-text-subtle)]"
            />
            <div className="mt-8 max-h-[70vh] overflow-y-auto">
              {!term && categories.data?.items?.length ? (
                <ul className="flex flex-wrap gap-2">
                  {categories.data.items.map((category) => (
                    <li key={category.id || category.slug}>
                      <Link
                        to={`/shop/${category.slug}`}
                        onClick={close}
                        className="inline-flex min-h-11 items-center border border-[var(--color-border)] px-4 text-sm"
                      >
                        {category.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              {!term ? <p className="mt-6 text-sm text-[var(--color-text-muted)]">Or start with a piece.</p> : null}
              {isFetching || picks.isFetching ? <p className="mt-4 text-sm text-[var(--color-text-muted)]">Looking…</p> : null}
              {!isFetching && term && results.length === 0 ? (
                <div>
                  <p className="font-semibold tracking-wide">Nothing matched.</p>
                  <p className="mt-1 text-sm text-[var(--color-text-muted)]">Try another word.</p>
                </div>
              ) : null}
              <ul className="mt-4 divide-y divide-[var(--color-border)]">
                {(term ? results : picks.data?.items || []).map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={() => {
                        setQ('');
                        close();
                      }}
                      className="flex min-h-14 items-center gap-3 py-3"
                    >
                      {item.image?.url ? (
                        <img src={item.image.url} alt="" className="h-14 w-11 object-cover" />
                      ) : (
                        <span className="h-14 w-11 bg-[var(--color-bg-muted)]" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{item.name}</span>
                        {item.title ? <span className="mt-0.5 block truncate text-sm text-[var(--color-text-muted)]">{item.title}</span> : null}
                      </span>
                      <span className="text-sm">{formatInr(item.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {term ? (
                <Link
                  to={`/search?q=${encodeURIComponent(q)}`}
                  onClick={() => {
                    setQ('');
                    close();
                  }}
                  className="mt-6 inline-block text-sm uppercase tracking-[var(--tracking-caps)] underline"
                >
                  View all results
                </Link>
              ) : null}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
