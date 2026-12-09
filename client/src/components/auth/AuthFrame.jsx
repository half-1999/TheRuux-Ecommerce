import { useEffect, useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';
import { catalogApi } from '../../api/client';

let catalogShot;

const loadShots = () => {
  if (!catalogShot) {
    catalogShot = catalogApi
      .products({ limit: 4 })
      .then((data) => data.items || [])
      .catch(() => []);
  }
  return catalogShot;
};

export function AuthFrame({ kicker, headline, line, statement, shotIndex = 0, children }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let live = true;
    loadShots().then((items) => {
      if (!live) return;
      const shot = items[shotIndex] || items[0];
      setSrc(shot?.image?.url || '');
    });
    return () => {
      live = false;
    };
  }, [shotIndex]);

  return (
    <section className="grid bg-[var(--color-bg)] pt-[var(--header-offset)] lg:min-h-[100dvh] lg:grid-cols-[minmax(0,1.08fr)_minmax(22rem,0.92fr)]">
      <aside className="relative flex min-h-72 flex-col justify-end overflow-hidden bg-[#103020] text-[#F5F2EC] lg:min-h-full">
        {src ? (
          <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => setSrc('')}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07150f] via-[#103020]/75 to-[#103020]/45" aria-hidden />
        <div className="relative z-[1] flex min-h-72 flex-col justify-between p-6 sm:p-10 lg:min-h-full lg:p-14">
          <img
            src="/brand/logo.png"
            alt="TheRuux"
            className="h-9 w-auto self-start object-contain brightness-0 invert sm:h-11"
          />
          <div className="mt-10 max-w-xl">
            <p className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[#F5F2EC]/75">{kicker}</p>
            <h1 className="mt-3 max-w-[12ch] text-[clamp(2.75rem,6vw,5.4rem)] font-semibold leading-[0.9] tracking-[-0.035em] text-balance">
              {headline}
            </h1>
            <p className="mt-5 max-w-sm text-base text-[#F5F2EC]/90">{line}</p>
            <p className="mt-4 max-w-xs text-sm text-[#F5F2EC]/70">{statement}</p>
            <p className="mt-8 text-xs uppercase tracking-[var(--tracking-caps)] text-[#F5F2EC]/80">
              THERUUX — Beyond Boundaries
            </p>
          </div>
        </div>
      </aside>
      <div className="flex items-center px-5 py-10 sm:px-10 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-md lg:mx-0">{children}</div>
      </div>
    </section>
  );
}

export function AuthField({
  label,
  icon: Icon,
  error,
  hint,
  reveal = false,
  type = 'text',
  className = '',
  ...props
}) {
  const [shown, setShown] = useState(false);
  const inputId = props.id || props.name;

  return (
    <label className={`flex flex-col gap-2 ${className}`} htmlFor={inputId}>
      <span className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">
        {label}
      </span>
      <span className="flex min-h-12 items-center gap-2 border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 transition-colors focus-within:border-[var(--color-brand)]">
        {Icon ? <Icon size={18} aria-hidden className="shrink-0 text-[var(--color-text-muted)]" /> : null}
        <input
          id={inputId}
          type={reveal ? (shown ? 'text' : 'password') : type}
          className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[var(--color-text)] outline-none placeholder:text-[var(--color-text-subtle)]"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          {...props}
        />
        {reveal ? (
          <button
            type="button"
            className="icon-btn inline-flex h-9 w-9 shrink-0 items-center justify-center text-[var(--color-text-muted)]"
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
            onClick={() => setShown((open) => !open)}
          >
            {shown ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        ) : null}
      </span>
      {hint && !error ? (
        <span id={`${inputId}-hint`} className="text-xs text-[var(--color-text-subtle)]">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${inputId}-error`} className="text-xs text-[var(--color-danger)]" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

export function AuthMessage({ tone = 'error', children }) {
  if (!children) return null;
  const alert = tone === 'error';
  return (
    <p
      role={alert ? 'alert' : 'status'}
      className={`text-sm ${alert ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]'}`}
    >
      {children}
    </p>
  );
}
