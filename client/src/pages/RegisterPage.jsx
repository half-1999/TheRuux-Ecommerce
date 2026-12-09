import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Envelope, Lock, PhoneCallIcon, User } from '@phosphor-icons/react';
import { Button } from '../components/ui';
import { AuthField, AuthFrame, AuthMessage } from '../components/auth/AuthFrame';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

export function RegisterPage() {
  const register = useAuthStore((s) => s.register);
  const push = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const location = useLocation();
  const next = safeReturn(location.state?.from);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const name = [first.trim(), last.trim()].filter(Boolean).join(' ');
    if (!first.trim()) nextErrors.first = 'Enter your first name.';
    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    if (password !== confirm) nextErrors.confirm = 'The two passwords do not match.';
    setFieldErrors(nextErrors);
    setError('');
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      await register({ name, email, password });
      push({ title: 'Account created.' });
      navigate(next || '/account', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Create account"
      headline="Make it yours."
      line="Create your account. Discover your style. Go beyond boundaries."
      statement="Not made to fit in. Made to move beyond."
      shotIndex={1}
    >
      <h2 className="text-3xl font-semibold tracking-[-0.03em]">Create your account</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--color-text-muted)]">
        Join TheRuux and make every expression your own.
      </p>
      {next.startsWith('/checkout') ? (
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">Create an account to continue to checkout.</p>
      ) : null}
      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <AuthField
            label="First name"
            name="firstName"
            icon={User}
            autoComplete="given-name"
            placeholder="First name"
            value={first}
            error={fieldErrors.first}
            onChange={(e) => setFirst(e.target.value)}
            required
          />
          <AuthField
            label="Last name"
            name="lastName"
            autoComplete="family-name"
            placeholder="Last name"
            value={last}
            onChange={(e) => setLast(e.target.value)}
          />
        </div>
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
          label="Mobile number"
          name="phone"
          type="tel"
          icon={PhoneCallIcon}
          autoComplete="tel"
          placeholder="+91 9876543210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          pattern="[0-9]{10}"
        />
        <AuthField
          label="Password"
          name="password"
          icon={Lock}
          reveal
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="At least 8 characters."
          value={password}
          error={fieldErrors.password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <AuthMessage>{error}</AuthMessage>
        <Button type="submit" loading={loading} className="auth-submit w-full" trailingIcon={<ArrowRight size={16} />}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-sm text-[var(--color-text-muted)]">
        Already have an account?{' '}
        <Link to="/auth/login" state={location.state} className="font-medium text-[var(--color-text)] underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}

function safeReturn(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return '';
  return path;
}
