import { assets, PROFILE_WALLPAPERS } from '../../os/assets';
import type { Patient } from './data';

/** Stable small hash so a patient always gets the same wallpaper. */
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function wallpaperFor(patient: Pick<Patient, 'id' | 'sex'>) {
  const sex = patient.sex === 'Male' ? 'male' : 'female';
  return assets.profileWallpaper(sex, (hash(patient.id) % PROFILE_WALLPAPERS[sex]) + 1);
}

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('');

/** Profile picture: a gender wallpaper with the patient's age (initials if age isn't known). */
export function PatientAvatar({ patient, size = 'md' }: { patient: Pick<Patient, 'id' | 'sex' | 'age' | 'name'>; size?: 'dot' | 'sm' | 'md' }) {
  const male = patient.sex === 'Male';
  return (
    <span
      className={`pt-patient-avatar pt-patient-avatar--${size}${male ? ' is-male' : ''}`}
      style={{ backgroundImage: `url(${wallpaperFor(patient)})` }}
      aria-hidden="true"
    >
      {size === 'dot' ? null : patient.age ? patient.age : initials(patient.name)}
    </span>
  );
}
