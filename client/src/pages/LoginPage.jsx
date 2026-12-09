import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Envelope, Lock } from '@phosphor-icons/react';
import { Button } from '../components/ui';
import { AuthField, AuthFrame, AuthMessage } from '../components/auth/AuthFrame';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

export function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const push = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const location = useLocation();
  const next = safeReturn(location.state?.from);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await login({ email, password });
      push({ title: 'Welcome back.' });
      navigate(next || (data.user?.role === 'admin' ? '/admin' : '/account'), { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Sign in"
      headline="Welcome back."
      line="Your style. Your identity. Your space."
      statement="Not made to fit in. Made to move beyond."
      shotIndex={0}
    >
      <h2 className="text-3xl font-semibold tracking-[-0.03em]">Welcome back</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--color-text-muted)]">
        Sign in to your RUUX account and continue your journey.
      </p>
      {next.startsWith('/checkout') ? (
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">Sign in to continue to checkout.</p>
      ) : null}
      {location.state?.reset ? (
        <div className="mt-4">
          <AuthMessage tone="success">Password updated. Sign in with the new one.</AuthMessage>
        </div>
      ) : null}
      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <AuthField
          label="Email address"
          name="email"
          type="email"
          icon={Envelope}
          autoComplete="email"
          placeholder="you@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <AuthField
          label="Password"
          name="password"
          icon={Lock}
          reveal
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="flex justify-end">
          <Link to="/auth/forgot-password" className="text-sm underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        <AuthMessage>{error}</AuthMessage>
        <Button type="submit" loading={loading} className="auth-submit w-full" trailingIcon={<ArrowRight size={16} />}>
          Sign in
        </Button>
      </form>
      <p className="mt-8 text-sm text-[var(--color-text-muted)]">
        New to TheRuux?{' '}
        <Link to="/auth/register" state={location.state} className="font-medium text-[var(--color-text)] underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}

function safeReturn(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return '';
  return path;
}
