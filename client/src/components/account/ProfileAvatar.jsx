import { GenderFemale, GenderMale, User } from '@phosphor-icons/react';

const AVATAR = {
  male: { icon: GenderMale, label: 'Male profile' },
  female: { icon: GenderFemale, label: 'Female profile' },
};

export function ProfileAvatar({ gender, size = 48 }) {
  const choice = AVATAR[gender] || { icon: User, label: 'Profile' };
  const Icon = choice.icon;
  return (
    <span
      className="flex shrink-0 items-center justify-center bg-[#103020] text-[#F5F2EC]"
      style={{ width: size, height: size }}
      role="img"
      aria-label={choice.label}
    >
      <Icon size={Math.round(size * 0.46)} aria-hidden />
    </span>
  );
}

export function roleLabel(role) {
  return role === 'admin' ? 'Admin' : 'Customer';
}

export function statusLabel(status) {
  return status === 'disabled' ? 'Disabled' : 'Active';
}
