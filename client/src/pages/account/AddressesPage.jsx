import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, PencilSimple, Star, Trash } from '@phosphor-icons/react';
import { meApi } from '../../api/client';
import { Button, Input, Skeleton } from '../../components/ui';
import { requestGeolocation, reverseGeocode } from '../../lib/geolocation';
import { AccountPage } from './AccountLayout';

const card = 'border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-5';

const blank = (isDefault = false) => ({
  fullName: '',
  phone: '',
  label: 'Home',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'IN',
  isDefault,
});

function fromAddress(address) {
  return {
    fullName: address.fullName || '',
    phone: address.phone || '',
    label: address.label || 'Home',
    line1: address.line1 || '',
    line2: address.line2 || '',
    city: address.city || '',
    state: address.state || '',
    postalCode: address.postalCode || '',
    country: address.country || 'IN',
    isDefault: Boolean(address.isDefault),
  };
}

export function AddressesPage() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['addresses'], queryFn: meApi.addresses });
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [locating, setLocating] = useState(false);
  const items = data?.items || [];

  const refresh = (text) => {
    qc.invalidateQueries({ queryKey: ['addresses'] });
    setNotice(text);
    setFormError('');
    setForm(null);
    setEditingId(null);
  };

  const save = useMutation({
    mutationFn: (body) => (editingId ? meApi.updateAddress(editingId, body) : meApi.createAddress(body)),
    onSuccess: () => refresh(editingId ? 'Address updated.' : 'Address saved.'),
    onError: (err) => setFormError(err.message || 'Could not save this address.'),
  });
  const remove = useMutation({
    mutationFn: meApi.deleteAddress,
    onSuccess: () => refresh('Address removed.'),
    onError: (err) => setNotice(err.message || 'Could not remove this address.'),
  });
  const makeDefault = useMutation({
    mutationFn: meApi.setDefaultAddress,
    onSuccess: () => refresh('Default address updated.'),
    onError: (err) => setNotice(err.message || 'Could not update the default address.'),
  });

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const fillFromLocation = async () => {
    setLocating(true);
    setFormError('');
    try {
      const { lat, lon } = await requestGeolocation();
      const addr = await reverseGeocode(lat, lon);
      setForm((current) => ({
        ...(current || blank()),
        line1: addr.line1 || current?.line1 || '',
        line2: addr.line2 || current?.line2 || '',
        city: addr.city || current?.city || '',
        state: addr.state || current?.state || '',
        postalCode: addr.postalCode || current?.postalCode || '',
        country: addr.country || current?.country || 'IN',
      }));
    } catch {
      setFormError('Location is unavailable. Type the address instead.');
    } finally {
      setLocating(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!/^[1-9]\d{5}$/.test(String(form.postalCode || '').trim())) {
      setFormError('Enter a 6-digit Indian PIN code.');
      return;
    }
    if (String(form.country || '').trim().length !== 2) {
      setFormError('Use a 2-letter country code, such as IN.');
      return;
    }
    setFormError('');
    save.mutate({
      ...form,
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      label: form.label.trim() || 'Home',
      line1: form.line1.trim(),
      line2: form.line2.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode.trim(),
      country: form.country.trim().toUpperCase(),
    });
  };

  return (
    <AccountPage title="My Addresses" description="Manage the addresses saved for checkout.">
      {notice ? <p className="mb-4 text-sm text-[var(--color-success)]">{notice}</p> : null}
      {error ? <p className="mb-4 text-sm text-[var(--color-danger)]">{error.message}</p> : null}
      {isLoading ? <Skeleton className="h-32 w-full" /> : null}

      {!isLoading && !items.length && !form ? (
        <div className={`${card} text-center`}>
          <MapPin size={28} className="mx-auto text-[#103020]" aria-hidden />
          <h2 className="mt-3 text-lg font-semibold">No saved addresses</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-text-muted)]">
            Add one here so checkout can reuse it.
          </p>
          <Button className="mt-5" onClick={() => { setForm(blank(true)); setEditingId(null); setNotice(''); }}>
            Add new address
          </Button>
        </div>
      ) : null}

      <ul className="grid gap-4 md:grid-cols-2">
        {items.map((address) => (
          <li key={address.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{address.fullName || address.label || 'Address'}</p>
                <p className="mt-1 text-xs uppercase tracking-[var(--tracking-caps)] text-[var(--color-text-subtle)]">
                  {address.label || 'Home'}
                  {address.isDefault ? ' · Default' : ''}
                </p>
              </div>
              {address.isDefault ? <Star size={18} weight="fill" className="text-[#103020]" aria-label="Default address" /> : null}
            </div>
            <p className="mt-3 text-sm text-[var(--color-text-muted)]">
              {address.phone ? <>{address.phone}<br /></> : null}
              {address.line1}
              {address.line2 ? <>, {address.line2}</> : null}
              <br />
              {address.city}, {address.state} {address.postalCode}
              <br />
              {address.country}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                className="min-h-10 px-3"
                onClick={() => { setEditingId(address.id); setForm(fromAddress(address)); setFormError(''); setNotice(''); }}
              >
                <PencilSimple size={16} aria-hidden /> Edit
              </Button>
              {!address.isDefault ? (
                <Button variant="secondary" className="min-h-10 px-3" disabled={makeDefault.isPending} onClick={() => makeDefault.mutate(address.id)}>
                  Set as default
                </Button>
              ) : null}
              <Button
                variant="danger"
                className="min-h-10 px-3"
                disabled={remove.isPending}
                onClick={() => window.confirm('Remove this address?') && remove.mutate(address.id)}
              >
                <Trash size={16} aria-hidden /> Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {!form && items.length ? (
        <Button className="mt-5" variant="secondary" onClick={() => { setForm(blank(items.length === 0)); setEditingId(null); setFormError(''); }}>
          Add new address
        </Button>
      ) : null}

      {form ? (
        <form onSubmit={submit} className={`${card} mt-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{editingId ? 'Edit address' : 'Add address'}</h2>
            <Button type="button" variant="secondary" loading={locating} onClick={fillFromLocation}>
              Use my location
            </Button>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Input label="Full name" name="fullName" value={form.fullName} onChange={set('fullName')} autoComplete="name" placeholder="Name for this address" />
            <Input label="Phone number" name="phone" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="10-digit mobile" />
            <Input label="Address label" name="label" value={form.label} onChange={set('label')} placeholder="Home" hint="A short name, such as Home or Work." />
            <Input label="Country" name="country" value={form.country} onChange={set('country')} required maxLength={2} autoComplete="country" placeholder="IN" />
            <div className="sm:col-span-2">
              <Input label="Address line 1" name="line1" value={form.line1} onChange={set('line1')} required autoComplete="address-line1" placeholder="Street, building" />
            </div>
            <div className="sm:col-span-2">
              <Input label="Address line 2" name="line2" value={form.line2} onChange={set('line2')} autoComplete="address-line2" placeholder="Area, landmark (optional)" />
            </div>
            <Input label="City" name="city" value={form.city} onChange={set('city')} required autoComplete="address-level2" />
            <Input label="State" name="state" value={form.state} onChange={set('state')} required autoComplete="address-level1" />
            <Input label="Postal code" name="postalCode" value={form.postalCode} onChange={set('postalCode')} required inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="400001" />
          </div>
          <label className="mt-5 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isDefault} onChange={set('isDefault')} />
            Set as default address
          </label>
          {formError ? <p className="mt-4 text-sm text-[var(--color-danger)]" role="alert">{formError}</p> : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button type="submit" loading={save.isPending}>{editingId ? 'Save changes' : 'Save address'}</Button>
            <Button type="button" variant="secondary" onClick={() => { setForm(null); setEditingId(null); setFormError(''); }}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </AccountPage>
  );
}
