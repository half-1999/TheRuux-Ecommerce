import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Eye, EyeSlash, IdentificationCard, MapPin, User } from '@phosphor-icons/react';
import { meApi } from '../../api/client';
import { ProfileAvatar, roleLabel, statusLabel } from '../../components/account/ProfileAvatar';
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

function formatWhen(value) {
  if (!value) return 'Not recorded yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded yet';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function blank(value) {
  return String(value || '').trim();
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

function SectionTitle({ icon: Icon, title, text }) {
  return (
    <div className="flex items-start gap-3">
      <Icon size={20} className="mt-0.5 text-[#103020]" aria-hidden />
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {text ? <p className="mt-1 text-sm text-[var(--color-text-muted)]">{text}</p> : null}
      </div>
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">{label}</p>
      <p className="mt-1 text-sm">{value || 'Not added'}</p>
    </div>
  );
}

export function AccountDetailsPage() {
  const sessionUser = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ['me'], queryFn: meApi.get });
  const addresses = useQuery({ queryKey: ['addresses'], queryFn: meApi.addresses });
  const user = profile.data?.user || sessionUser;
  const saved = (addresses.data?.items || []).find((item) => item.isDefault) || addresses.data?.items?.[0] || null;

  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [gender, setGender] = useState('undisclosed');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [weddingAnniversary, setWeddingAnniversary] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [company, setCompany] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('IN');
  const [postalCode, setPostalCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [profileError, setProfileError] = useState('');
  const [profileOk, setProfileOk] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordOk, setPasswordOk] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const apply = (nextUser, nextAddress) => {
    const name = splitName(nextUser?.name);
    setFirst(name.first);
    setLast(name.last);
    setGender(nextUser?.gender || 'undisclosed');
    setDateOfBirth(nextUser?.dateOfBirth || '');
    setWeddingAnniversary(nextUser?.weddingAnniversary || '');
    setMarketingConsent(Boolean(nextUser?.marketingConsent));
    setPhone(nextUser?.phone || '');
    setUsername(nextUser?.username || '');
    setJobTitle(nextUser?.jobTitle || '');
    setDepartment(nextUser?.department || '');
    setCompany(nextUser?.company || '');
    setEmployeeId(nextUser?.employeeId || '');
    setLine1(nextAddress?.line1 || '');
    setCity(nextAddress?.city || '');
    setState(nextAddress?.state || '');
    setCountry(nextAddress?.country || 'IN');
    setPostalCode(nextAddress?.postalCode || '');
  };

  useEffect(() => {
    if (seeded || profile.isLoading || addresses.isLoading) return;
    apply(user, saved);
    setSeeded(true);
  }, [seeded, profile.isLoading, addresses.isLoading, user, saved]);

  const resetProfile = () => {
    apply(user, saved);
    setFieldErrors({});
    setProfileError('');
    setProfileOk('');
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const name = [first, last].map((part) => part.trim()).filter(Boolean).join(' ');
    const errors = {};
    if (!first.trim()) errors.first = 'Enter your first name.';
    if (username.trim() && !/^[a-zA-Z0-9._]{3,32}$/.test(username.trim())) {
      errors.username = 'Use 3–32 letters, numbers, dots, or underscores.';
    }
    if (dateOfBirth && dateOfBirth > new Date().toISOString().slice(0, 10)) {
      errors.dateOfBirth = 'Date of birth cannot be in the future.';
    }
    if (weddingAnniversary && weddingAnniversary > new Date().toISOString().slice(0, 10)) {
      errors.weddingAnniversary = 'Anniversary date cannot be in the future.';
    }
    const addressStarted = [line1, city, state, postalCode].some((value) => blank(value));
    if (addressStarted) {
      if (!blank(line1)) errors.line1 = 'Enter the street address.';
      if (!blank(city)) errors.city = 'Enter the city.';
      if (!blank(state)) errors.state = 'Enter the state.';
      if (!/^[1-9]\d{5}$/.test(blank(postalCode))) errors.postalCode = 'Enter a 6-digit Indian PIN code.';
      if (!/^[a-zA-Z]{2}$/.test(blank(country))) errors.country = 'Use a two-letter country code.';
    }
    setFieldErrors(errors);
    if (!name || Object.keys(errors).length) {
      setProfileError(name ? 'Check the highlighted fields.' : 'Enter your name.');
      setProfileOk('');
      return;
    }

    setSaving(true);
    setProfileError('');
    setProfileOk('');
    try {
      const data = await meApi.update({
        name,
        phone: phone.trim(),
        gender,
        dateOfBirth: dateOfBirth || '',
        weddingAnniversary: weddingAnniversary || '',
        marketingConsent,
        username: username.trim(),
        jobTitle: jobTitle.trim(),
        department: department.trim(),
        company: company.trim(),
        employeeId: employeeId.trim(),
      });
      if (addressStarted) {
        const payload = {
          fullName: name,
          phone: phone.trim(),
          line1: line1.trim(),
          city: city.trim(),
          state: state.trim(),
          postalCode: postalCode.trim(),
          country: country.trim().toUpperCase(),
          isDefault: true,
        };
        if (saved?.id) await meApi.updateAddress(saved.id, payload);
        else await meApi.createAddress(payload);
      }
      setSession({ user: data.user, accessToken });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['addresses'] });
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
    <AccountPage title="Account Details" description="Manage your personal information, work details, and account record.">
      <form onSubmit={saveProfile} className="space-y-5">
        <section className={card}>
          <SectionTitle icon={User} title="Personal information" text="The account stores one name. First and last name are saved together." />
          <div className="mt-5 flex items-center gap-4">
            <ProfileAvatar gender={gender} size={64} />
            <p className="text-sm text-[var(--color-text-muted)]">The avatar follows the gender you choose.</p>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input label="First name" name="firstName" value={first} onChange={(event) => setFirst(event.target.value)} error={fieldErrors.first} required autoComplete="given-name" />
            <Input label="Last name" name="lastName" value={last} onChange={(event) => setLast(event.target.value)} autoComplete="family-name" />
            <label className="flex flex-col gap-2">
              <span className="text-xs font-medium uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-muted)]">Gender</span>
              <select
                name="gender"
                value={gender}
                onChange={(event) => setGender(event.target.value)}
                className="min-h-11 border-0 border-b border-[var(--color-border)] bg-transparent py-2 outline-none focus:border-[var(--color-brand)]"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="undisclosed">Other / Prefer not to say</option>
              </select>
            </label>
            <Input label="Date of birth" name="dateOfBirth" type="date" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} error={fieldErrors.dateOfBirth} max={new Date().toISOString().slice(0, 10)} />
            <Input label="Wedding anniversary" name="weddingAnniversary" type="date" value={weddingAnniversary} onChange={(event) => setWeddingAnniversary(event.target.value)} error={fieldErrors.weddingAnniversary} max={new Date().toISOString().slice(0, 10)} hint="Used for anniversary notes if you opt in." />
            <label className="flex items-center gap-3 sm:col-span-2">
              <input type="checkbox" checked={marketingConsent} onChange={(event) => setMarketingConsent(event.target.checked)} />
              <span className="text-sm">Send birthday and anniversary messages</span>
            </label>
            <Input label="Phone number" name="phone" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" hint="Used on orders and delivery." />
            <Input label="Email address" name="email" value={user?.email || ''} disabled hint="This is your sign-in address." autoComplete="email" />
          </div>
        </section>

        <section className={card}>
          <SectionTitle icon={Briefcase} title="Professional information" text="Optional. Leave a field blank if it does not apply." />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input label="Job title" name="jobTitle" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} autoComplete="organization-title" />
            <Input label="Department" name="department" value={department} onChange={(event) => setDepartment(event.target.value)} />
            <Input label="Company" name="company" value={company} onChange={(event) => setCompany(event.target.value)} autoComplete="organization" />
            <Input label="Employee ID" name="employeeId" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} hint="Only if your organization uses one." />
          </div>
        </section>

        <section className={card}>
          <SectionTitle icon={MapPin} title="Address" text="This is your default saved address. A separate billing book is not stored." />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input className="sm:col-span-2" label="Street address" name="line1" value={line1} onChange={(event) => setLine1(event.target.value)} error={fieldErrors.line1} autoComplete="address-line1" />
            <Input label="City" name="city" value={city} onChange={(event) => setCity(event.target.value)} error={fieldErrors.city} autoComplete="address-level2" />
            <Input label="State" name="state" value={state} onChange={(event) => setState(event.target.value)} error={fieldErrors.state} autoComplete="address-level1" />
            <Input label="Country" name="country" value={country} onChange={(event) => setCountry(event.target.value)} error={fieldErrors.country} hint="Two-letter code. IN is India." autoComplete="country" maxLength={2} />
            <Input label="PIN code" name="postalCode" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} error={fieldErrors.postalCode} inputMode="numeric" autoComplete="postal-code" hint="6-digit Indian PIN." />
          </div>
          <p className="mt-4 text-sm text-[var(--color-text-muted)]">
            <Link to="/account/addresses" className="underline underline-offset-4">Manage all addresses</Link>
          </p>
        </section>

        <section className={card}>
          <SectionTitle icon={IdentificationCard} title="Account information" text="Role and status come from the account record and are not edited here." />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input label="Username" name="username" value={username} onChange={(event) => setUsername(event.target.value)} error={fieldErrors.username} autoComplete="username" hint="Optional. 3–32 letters, numbers, dots, or underscores." />
            <Fact label="User role" value={roleLabel(user?.role)} />
            <Fact label="Account status" value={statusLabel(user?.status)} />
            <Fact label="Account created" value={formatWhen(user?.createdAt)} />
            <Fact label="Last login" value={formatWhen(user?.lastLoginAt)} />
            <Fact label="Last updated" value={formatWhen(user?.updatedAt)} />
          </div>
        </section>

        {profileError ? <p className="text-sm text-[var(--color-danger)]" role="alert">{profileError}</p> : null}
        {profileOk ? <p className="text-sm text-[var(--color-success)]" role="status">{profileOk}</p> : null}
        <div className="flex flex-wrap gap-3">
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
        {passwordOk ? <p className="mt-4 text-sm text-[var(--color-success)]" role="status">{passwordOk}</p> : null}
        <Button type="submit" className="mt-6" loading={passwordBusy}>Update password</Button>
      </form>
    </AccountPage>
  );
}
