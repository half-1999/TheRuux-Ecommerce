import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

export function RequireAuth({ children }) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const [hydrated, setHydrated] = useState(() => useAuthStore.persist.hasHydrated());

  useEffect(() => {
    if (useAuthStore.persist.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }
    return useAuthStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  // A full reload from Cashfree happens before the saved sign-in is read. Redirecting
  // immediately sends a signed-in customer to the login page.
  if (!hydrated) {
    return (
      <div className="px-[var(--space-header-x)] py-28">
        {location.search.includes('cashfree_order') ? 'Checking payment…' : 'Loading…'}
      </div>
    );
  }

  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/auth/login" replace state={{ from }} />;
  }

  return children;
}
