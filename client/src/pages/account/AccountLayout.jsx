import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  House,
  List,
  MapPin,
  Package,
  SignOut,
  User,
  Heart,
} from '@phosphor-icons/react';
import { useAuthStore } from '../../store/authStore';
import { LoginPage } from '../LoginPage';

const LINKS = [
  { to: '/account', label: 'Overview', end: true, icon: House },
  { to: '/account/orders', label: 'My Orders', icon: Package },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/details', label: 'Account Details', icon: User },
  { to: '/account/addresses', label: 'My Addresses', icon: MapPin },
];

const linkClass = ({ isActive }) =>
  `account-nav-link flex min-h-11 items-center gap-3 px-3 text-sm transition-colors duration-200 ${
    isActive ? 'bg-[#103020] text-[#F5F2EC]' : 'text-[#141414]'
  }`;

export function AccountPage({ title, description, children }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-wide md:text-3xl">{title}</h1>
      {description ? <p className="mt-2 max-w-2xl text-sm text-[var(--color-text-muted)]">{description}</p> : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}

export function AccountLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = LINKS.find((link) => (link.end ? pathname === link.to : pathname.startsWith(link.to)));

  if (!user && pathname.startsWith('/account/wishlist')) {
    return (
      <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 pt-50">
        <Outlet />
      </div>
    );
  }

  if (!user) return <LoginPage />;

  const initial = String(user.name || user.email || 'A').trim().charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-[var(--container)] px-[var(--space-header-x)] pb-24 pt-50">
      <div className="grid items-start gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-10">
        <aside className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] shadow-[0_8px_30px_rgba(0,0,0,0.04)] lg:sticky lg:top-28">
          <div className="flex items-center gap-3 border-b border-[var(--color-border)] p-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#103020] text-lg font-semibold text-[#F5F2EC]" aria-hidden>
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-[var(--color-text-muted)]">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            className="link-btn flex min-h-11 w-full items-center justify-between px-4 text-sm lg:hidden"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="inline-flex items-center gap-2">
              <List size={18} aria-hidden />
              {current?.label || 'Account'}
            </span>
            <span className="text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
              {menuOpen ? 'Close' : 'Menu'}
            </span>
          </button>

          <nav className={`${menuOpen ? 'block' : 'hidden'} border-t border-[var(--color-border)] p-2 lg:block lg:border-t-0`} aria-label="Account">
            {LINKS.map((link) => {
              const Icon = link.icon;
              return (
                <NavLink key={link.to} to={link.to} end={link.end} className={linkClass} onClick={() => setMenuOpen(false)}>
                  <Icon size={18} aria-hidden />
                  {link.label}
                </NavLink>
              );
            })}
            <button
              type="button"
              className="account-nav-link link-btn mt-2 flex min-h-11 w-full items-center gap-3 border-t border-[var(--color-border)] px-3 text-sm text-[#141414]"
              onClick={() => logout()}
            >
              <SignOut size={18} aria-hidden />
              Logout
            </button>
          </nav>
        </aside>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
