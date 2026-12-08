/**
 * What each role sees in Patients. A doctor doesn't need bills; a secretary books and bills
 * but doesn't see scripts or results; an accountant sees billing, covers and contact only.
 */
import { DEFAULT_ROLE, type Role } from '../../os/roles';
import type { RecordDoc } from './records';

export interface Access {
  role: Role;
  /** Clinical detail: the summary, allergies, scripts, results and findings. */
  clinical: boolean;
  /** Invoices and money. */
  billing: boolean;
  /** Episodes of care and their touchpoints on the canvas. */
  episodes: boolean;
  /** Add touchpoints: book visits, calls and messages. */
  book: boolean;
  /** Open new episodes of care. */
  openEpisodes: boolean;
  /** Add scripts and medications. */
  prescribe: boolean;
  /** Cara, who reads episodes and adds touchpoints. */
  cara: boolean;
}

const ALL: Omit<Access, 'role'> = { clinical: true, billing: true, episodes: true, book: true, openEpisodes: true, prescribe: true, cara: true };

const BY_ROLE: Record<Role, Omit<Access, 'role'>> = {
  manager: ALL,
  doctor: { ...ALL, billing: false },
  nurse: { ...ALL, billing: false, prescribe: false, openEpisodes: false },
  secretary: { ...ALL, clinical: false, prescribe: false, openEpisodes: false },
  accountant: { clinical: false, billing: true, episodes: false, book: false, openEpisodes: false, prescribe: false, cara: false },
};

export const accessFor = (role: Role = DEFAULT_ROLE): Access => ({ role, ...BY_ROLE[role] });
export const FULL_ACCESS = accessFor('manager');

/** Cards with clinical detail, on the patient's record, an episode or a touchpoint. */
const CLINICAL = new Set(['scripts', 'results', 'meds', 'findings', 'summary', 'plan', 'files']);
/** What an accountant sees of a patient. */
const ACCOUNTS_ONLY = new Set(['contact', 'addresses', 'contacts', 'covers', 'billing', 'log']);

/** Whether a card shows for this role. */
export function allows(access: Access, sectionId: string, kind?: string) {
  if (access.role === 'accountant') return ACCOUNTS_ONLY.has(sectionId);
  if (!access.billing && (sectionId === 'billing' || kind === 'billing')) return false;
  if (!access.clinical && CLINICAL.has(sectionId)) return false;
  if (!access.episodes && sectionId === 'eocs') return false;
  return true;
}

/** A record with only the cards this role sees. Edits still go to the whole record. */
export function forAccess(doc: RecordDoc, access: Access): RecordDoc {
  if (access.role === 'manager') return doc;
  const ok = (id: string) => !!doc.sections[id] && allows(access, id, doc.sections[id].kind);
  const sections = Object.fromEntries(Object.entries(doc.sections).filter(([id]) => ok(id)));
  return {
    ...doc,
    sections,
    columns: doc.columns.map((c) => c.filter(ok)),
    initial: doc.initial.map((c) => c.filter(ok)),
    sticky: access.clinical ? doc.sticky : '',
  };
}
