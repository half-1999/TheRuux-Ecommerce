import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Envelope } from '@phosphor-icons/react';
import { Button } from '../components/ui';
import { AuthField, AuthFrame, AuthMessage } from '../components/auth/AuthFrame';
import { api } from '../api/client';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(err.message || 'Could not send the reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Account"
      headline="Reset."
      line="A fresh password, then back to the drop."
      statement="Not made to fit in. Made to move beyond."
      shotIndex={2}
    >
      <h2 className="text-3xl font-semibold tracking-[-0.03em]">Reset your password</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--color-text-muted)]">
        Enter the email on your account. If we find it, we send a link that works for 30 minutes.
      </p>
      {sent ? (
        <div className="mt-8">
          <AuthMessage tone="success">
            If an account exists for that email, we sent a reset link. It works for 30 minutes.
          </AuthMessage>
        </div>
      ) : (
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
          <AuthMessage>{error}</AuthMessage>
          <Button type="submit" loading={loading} className="auth-submit w-full" trailingIcon={<ArrowRight size={16} />}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-8 text-sm text-[var(--color-text-muted)]">
        <Link to="/auth/login" className="font-medium text-[var(--color-text)] underline underline-offset-4">
          Return to sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
