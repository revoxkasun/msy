/**
 * Personalised views: what each person chooses to see on the patient canvas.
 * Kept per role in this browser, so it lasts between visits.
 */
export interface ViewPrefs {
  /** Person-summary lines that are hidden (their record section ids). */
  hidden: string[];
  /** Closed episodes are left off the canvas. */
  hideClosed: boolean;
}

export const DEFAULT_PREFS: ViewPrefs = { hidden: [], hideClosed: false };

/** The person-summary lines, in canvas order. */
export const SUMMARY_LINES: { id: string; title: string }[] = [
  { id: 'contact', title: 'Contact' },
  { id: 'billing', title: 'Billing' },
  { id: 'covers', title: 'Covers' },
  { id: 'notes', title: 'Notes' },
  { id: 'scripts', title: 'Scripts & results' },
  { id: 'contacts', title: 'Contacts & addresses' },
];

const key = (role: string) => `pt-view-v1:${role}`;

export function loadPrefs(role: string): ViewPrefs {
  try {
    const raw = localStorage.getItem(key(role));
    if (!raw) return DEFAULT_PREFS;
    const v = JSON.parse(raw) as Partial<ViewPrefs>;
    return { hidden: Array.isArray(v.hidden) ? v.hidden.filter((x) => typeof x === 'string') : [], hideClosed: !!v.hideClosed };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(role: string, prefs: ViewPrefs) {
  try {
    localStorage.setItem(key(role), JSON.stringify(prefs));
  } catch {
    /* private mode: the choice lasts while the app is open */
  }
}

export const isDefault = (p: ViewPrefs) => p.hidden.length === 0 && !p.hideClosed;
