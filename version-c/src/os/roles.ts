/**
 * What someone does at the practice. It decides what their desktop shows:
 * a doctor doesn't need bills, an accountant doesn't need episodes or results.
 */
export type Role = 'manager' | 'doctor' | 'nurse' | 'secretary' | 'accountant';

export interface RoleInfo {
  id: Role;
  label: string;
  /** What they see, in a few words. */
  blurb: string;
}

export const ROLES: RoleInfo[] = [
  { id: 'manager', label: 'Practice manager', blurb: 'Everything' },
  { id: 'doctor', label: 'Doctor', blurb: 'Care, scripts and results' },
  { id: 'nurse', label: 'Nurse', blurb: 'Care and results, no prescribing' },
  { id: 'secretary', label: 'Secretary', blurb: 'Contacts, bookings and billing' },
  { id: 'accountant', label: 'Accountant', blurb: 'Billing and covers' },
];

export const DEFAULT_ROLE: Role = 'manager';
export const roleInfo = (r: Role | undefined) => ROLES.find((x) => x.id === (r ?? DEFAULT_ROLE))!;
