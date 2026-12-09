import { useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';
import { meApi } from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { Button, Input } from '../../components/ui';
import { AccountPage } from './AccountLayout';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';

function splitName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function PasswordField({ label, name, value, onChange, autoComplete, error }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <Input
        label={label}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        error={error}
        required
      />
      <button
        type="button"
        className="link-btn mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-[var(--color-text-muted)]"
        onClick={() => setVisible((open) => !open)}
      >
        {visible ? <EyeSlash size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}

export function AccountDetailsPage() {
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const accessToken = useAuthStore((s) => s.accessToken);
  const initial = splitName(user?.name);
  const [first, setFirst] = useState(initial.first);
  const [last, setLast] = useState(initial.last);
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileError, setProfileError] = useState('');
  const [profileOk, setProfileOk] = useState('');
  const [saving, setSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordOk, setPasswordOk] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const resetProfile = () => {
    const next = splitName(user?.name);
    setFirst(next.first);
    setLast(next.last);
    setPhone(user?.phone || '');
    setProfileError('');
    setProfileOk('');
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const name = [first, last].map((part) => part.trim()).filter(Boolean).join(' ');
    if (!name) {
      setProfileError('Enter your name.');
      setProfileOk('');
      return;
    }
    setSaving(true);
    setProfileError('');
    setProfileOk('');
    try {
      const data = await meApi.update({ name, phone: phone.trim() });
      setSession({ user: data.user, accessToken });
      setProfileOk('Account details saved.');
    } catch (err) {
      setProfileError(err.message || 'Could not save your details.');
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setPasswordError('Use at least 8 characters.');
      setPasswordOk('');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The new password and confirmation do not match.');
      setPasswordOk('');
      return;
    }
    setPasswordBusy(true);
    setPasswordError('');
    setPasswordOk('');
    try {
      await meApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOk('Password updated.');
    } catch (err) {
      setPasswordError(err.message || 'Could not update the password.');
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <AccountPage title="Account Details" description="Manage your personal information and password.">
      <form onSubmit={saveProfile} className={card}>
        <h2 className="text-lg font-semibold">Personal information</h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          The account stores one name. First and last name are saved together.
        </p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Input label="First name" name="firstName" value={first} onChange={(event) => setFirst(event.target.value)} required autoComplete="given-name" />
          <Input label="Last name" name="lastName" value={last} onChange={(event) => setLast(event.target.value)} autoComplete="family-name" />
          <Input label="Email address" name="email" value={user?.email || ''} disabled hint="This is your sign-in address." autoComplete="email" />
          <Input label="Phone number" name="phone" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" hint="Used on orders and delivery." />
        </div>
        {profileError ? <p className="mt-4 text-sm text-[var(--color-danger)]" role="alert">{profileError}</p> : null}
        {profileOk ? <p className="mt-4 text-sm text-[var(--color-success)]">{profileOk}</p> : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" loading={saving}>Save changes</Button>
          <Button type="button" variant="secondary" onClick={resetProfile}>Cancel</Button>
        </div>
      </form>

      <form onSubmit={savePassword} className={`${card} mt-5`}>
        <h2 className="text-lg font-semibold">Password</h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">Enter your current password, then choose a new one.</p>
        <div className="mt-5 grid max-w-xl gap-5">
          <PasswordField label="Current password" name="currentPassword" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
          <PasswordField label="New password" name="newPassword" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" error={newPassword && newPassword.length < 8 ? 'Use at least 8 characters.' : ''} />
          <PasswordField label="Confirm new password" name="confirmPassword" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" error={confirmPassword && confirmPassword !== newPassword ? 'Does not match the new password.' : ''} />
        </div>
        {passwordError ? <p className="mt-4 text-sm text-[var(--color-danger)]" role="alert">{passwordError}</p> : null}
        {passwordOk ? <p className="mt-4 text-sm text-[var(--color-success)]">{passwordOk}</p> : null}
        <Button type="submit" className="mt-6" loading={passwordBusy}>Update password</Button>
      </form>
    </AccountPage>
  );
}
