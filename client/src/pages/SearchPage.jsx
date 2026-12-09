import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { catalogApi } from '../api/client';
import { ProductGrid } from '../components/product/ProductGrid';
import { formatInr } from '../lib/media';

function useDebounced(value, ms = 180) {
  const [ready, setReady] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setReady(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return ready;
}

export function SearchPage() {
  const [params] = useSearchParams();
  const submitted = params.get('q') || '';
  const navigate = useNavigate();
  const [draft, setDraft] = useState(submitted);
  const typed = useDebounced(draft.trim());

  useEffect(() => {
    setDraft(submitted);
  }, [submitted]);

  const suggestions = useQuery({
    queryKey: ['search-suggest', typed],
    queryFn: () => catalogApi.search(typed),
    enabled: typed.length > 0 && typed !== submitted,
  });

  const results = useQuery({
    queryKey: ['search', submitted],
    queryFn: () => catalogApi.search(submitted),
    enabled: Boolean(submitted),
  });

  const picks = useQuery({
    queryKey: ['search-picks'],
    queryFn: async () => {
      const best = await catalogApi.bestsellers(8);
      if (best.items?.length) return best.items;
      const list = await catalogApi.products({ pageSize: 8, sort: 'newest' });
      return list.items || [];
    },
  });

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: catalogApi.categories,
  });

  const suggestItems = suggestions.data?.items || [];
  const showSuggest = typed.length > 0 && typed !== submitted;

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pt-50 pb-24">
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">TheRuux</p>
      <h1 className="mt-2 text-3xl font-semibold md:text-4xl">Search</h1>
      <p className="mt-2 max-w-xl text-sm text-[var(--color-text-muted)]">
        Look up a piece by name, or start from a type below.
      </p>

      <form
        className="relative mt-8 max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          const value = draft.trim();
          navigate(value ? `/search?q=${encodeURIComponent(value)}` : '/search');
        }}
      >
        <label className="sr-only" htmlFor="search-q">
          Search
        </label>
        <MagnifyingGlass size={18} className="pointer-events-none absolute top-3.5 left-3 text-[var(--color-text-subtle)]" aria-hidden />
        <input
          id="search-q"
          name="q"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Name, title, denim, tee…"
          autoComplete="off"
          className="min-h-12 w-full border border-[var(--color-border)] bg-[var(--color-bg-elevated)] py-3 pr-4 pl-10 text-base outline-none focus:border-[var(--color-brand)]"
        />
        {showSuggest ? (
          <div className="absolute z-20 mt-1 w-full border border-[var(--color-border)] bg-[var(--color-bg-elevated)] shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
            {suggestions.isFetching ? <p className="px-4 py-3 text-sm text-[var(--color-text-muted)]">Looking…</p> : null}
            {!suggestions.isFetching && suggestItems.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[var(--color-text-muted)]">No matches yet. Try another word, or press enter.</p>
            ) : null}
            <ul>
              {suggestItems.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <Link to={`/product/${item.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-[var(--color-bg-muted)]">
                    {item.image?.url ? (
                      <img src={item.image.url} alt="" className="h-14 w-11 object-cover" />
                    ) : (
                      <span className="h-14 w-11 bg-[var(--color-bg-muted)]" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{item.name}</span>
                      {item.title ? <span className="block truncate text-sm text-[var(--color-text-muted)]">{item.title}</span> : null}
                    </span>
                    <span className="text-sm">{formatInr(item.price)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {suggestItems.length ? (
              <button type="submit" className="w-full border-t border-[var(--color-border)] px-4 py-3 text-left text-sm font-medium">
                See all results for “{typed}”
              </button>
            ) : null}
          </div>
        ) : null}
      </form>

      {!submitted ? (
        <div className="mt-10">
          {categories.data?.items?.length ? (
            <div>
              <h2 className="text-lg font-semibold">Shop by type</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {categories.data.items.map((category) => (
                  <li key={category.id || category.slug}>
                    <Link
                      to={`/shop/${category.slug}`}
                      className="inline-flex min-h-11 items-center border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-4 text-sm hover:border-[var(--color-brand)]"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-10">
            <h2 className="text-lg font-semibold">Pieces to start with</h2>
            <div className="mt-6">
              <ProductGrid products={picks.data} loading={picks.isLoading} empty="Nothing is listed yet." />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-10">
          <h2 className="text-lg font-semibold">Results for “{submitted}”</h2>
          <div className="mt-6">
            <ProductGrid products={results.data?.items} loading={results.isFetching} empty="Nothing matched that search." />
          </div>
          {!results.isFetching && results.data?.items?.length === 0 ? (
            <div className="mt-12">
              <h2 className="text-lg font-semibold">Pieces to start with</h2>
              <div className="mt-6">
                <ProductGrid products={picks.data} loading={picks.isLoading} />
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
