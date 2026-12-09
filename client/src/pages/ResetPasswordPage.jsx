import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock } from '@phosphor-icons/react';
import { Button } from '../components/ui';
import { AuthField, AuthFrame, AuthMessage } from '../components/auth/AuthFrame';
import { api } from '../api/client';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      navigate('/auth/login', { replace: true, state: { reset: true } });
    } catch (err) {
      setError(err.message || 'Could not update the password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      kicker="Account"
      headline="New password."
      line="Choose something you have not used here before."
      statement="Not made to fit in. Made to move beyond."
      shotIndex={3}
    >
      <h2 className="text-3xl font-semibold tracking-[-0.03em]">Choose a new password</h2>
      <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--color-text-muted)]">Use at least 8 characters.</p>
      {token ? (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <AuthField
            label="New password"
            name="password"
            icon={Lock}
            reveal
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <AuthField
            label="Confirm new password"
            name="confirm"
            icon={Lock}
            reveal
            autoComplete="new-password"
            placeholder="Repeat your password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <AuthMessage>{error}</AuthMessage>
          <Button type="submit" loading={loading} className="auth-submit w-full" trailingIcon={<ArrowRight size={16} />}>
            Update password
          </Button>
        </form>
      ) : (
        <div className="mt-8">
          <AuthMessage>This reset link is missing its token. Request a new one from the sign-in page.</AuthMessage>
        </div>
      )}
      <p className="mt-8 text-sm text-[var(--color-text-muted)]">
        <Link to="/auth/login" className="font-medium text-[var(--color-text)] underline underline-offset-4">
          Return to sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
