import { assets } from './assets';
import type { Account, Organisation } from './types';

const logoBase = { src: assets.avatar('f8da4') };

export const organisations = {
  revox: { name: 'Revox', logoLayers: [logoBase, { src: assets.avatar('f8ca1') }] },
  mediTrust: { name: 'MediTrust', logoLayers: [logoBase, { src: assets.avatar('2f56c') }] },
  origin: { name: 'Origin', logoLayers: [logoBase, { src: assets.avatar('4bf8c'), style: 'cover-tall' }] },
} satisfies Record<string, Organisation>;

const base = { src: assets.avatar('8ae1f') };
const day = 86_400_000;

type Seed = Omit<Account, 'addedAt' | 'lastUsedAt' | 'credentialIds'>;

/** Accounts saved on this demo device, in the order they were added. */
export function seedAccounts(count = 10, now = Date.now()): Account[] {
  const all: Seed[] = [
    { id: 'daniel', role: 'manager', firstName: 'Daniel', lastName: 'Ross', organisation: organisations.revox, avatarLayers: [{ src: assets.avatar('72b33') }], unread: 2 },
    { id: 'hayden', role: 'doctor', firstName: 'Hayden', lastName: 'Clarke', organisation: organisations.revox, avatarLayers: [{ src: assets.avatar('a156c') }], unread: 3, wallpaperFilter: 'hue-rotate(-28deg) saturate(1.15)' },
    { id: 'melisa', role: 'nurse', firstName: 'Melisa', lastName: 'Fernando', organisation: organisations.mediTrust, avatarLayers: [base, { src: assets.avatar('5397d') }], unread: 12, wallpaperFilter: 'hue-rotate(38deg)' },
    { id: 'ethan', role: 'secretary', firstName: 'Ethan', lastName: 'Brooks', organisation: organisations.mediTrust, avatarLayers: [{ src: assets.avatar('d8211') }], unread: 1, wallpaperFilter: 'hue-rotate(115deg) saturate(0.9)' },
    { id: 'shermila', role: 'accountant', firstName: 'Shermila', lastName: 'Silva', organisation: organisations.mediTrust, avatarLayers: [base, { src: assets.avatar('38800') }], unread: 0, wallpaperFilter: 'hue-rotate(-70deg)' },
    { id: 'benjamin', role: 'doctor', firstName: 'Benjamin', lastName: 'Cole', organisation: organisations.origin, avatarLayers: [base, { src: assets.avatar('75f92') }], unread: 5, wallpaperFilter: 'hue-rotate(170deg)' },
    { id: 'liam-c', role: 'doctor', firstName: 'Liam', lastName: 'Carter', organisation: organisations.mediTrust, avatarLayers: [base], unread: 0 },
    { id: 'liam-n', role: 'nurse', firstName: 'Liam', lastName: 'Nguyen', organisation: organisations.mediTrust, avatarLayers: [{ src: assets.avatar('b8f19') }], unread: 7, wallpaperFilter: 'saturate(0.6)' },
    { id: 'noah', role: 'secretary', firstName: 'Noah', lastName: 'Kim', organisation: organisations.revox, avatarLayers: [{ src: assets.avatar('d8211') }], unread: 0 },
    { id: 'ava', role: 'accountant', firstName: 'Ava', lastName: 'Patel', organisation: organisations.origin, avatarLayers: [{ src: assets.avatar('b8f19') }], unread: 4 },
  ];
  const n = Math.max(1, Math.min(count, all.length));
  return all.slice(0, n).map((a, i) => ({
    ...a,
    addedAt: now - (n - i) * 30 * day,
    lastUsedAt: now - i * 3_600_000,
    credentialIds: [],
  }));
}

/**
 * Every account list: the most recently used account first (per review).
 * Ties fall back to when the account was added.
 */
export function byRecentUse(accounts: Account[]): Account[] {
  return [...accounts].sort((a, b) => b.lastUsedAt - a.lastUsedAt || a.addedAt - b.addedAt);
}
