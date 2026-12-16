/* Trash Bin: what has been moved here, by whom, and why. All names and content are fictional. */

export type TrashApp = 'nexus' | 'reports' | 'calendar' | 'files';
export type TrashKind = 'image' | 'pdf' | 'doc' | 'folder' | 'chat' | 'report' | 'task';
export type TagId = 'important' | 'marketing' | 'fundraiser';

export interface Person {
  name: string;
  /** Gradient used for their avatar. */
  hue: number;
}

export const ME: Person = { name: 'You', hue: 140 };
export const PEOPLE = {
  hayden: { name: 'Hayden Clarke', hue: 260 },
  mark: { name: 'Mark Clinton', hue: 20 },
  isabella: { name: 'Isabella Moore', hue: 320 },
  noah: { name: 'Noah Perera', hue: 180 },
  pasindu: { name: 'Pasindu Silva', hue: 160 },
} satisfies Record<string, Person>;

export interface ChatMessage {
  from: string;
  hue?: number;
  time: string;
  text: string;
  mine?: boolean;
}

export interface TrashItem {
  id: string;
  name: string;
  kind: TrashKind;
  app: TrashApp;
  /** Image shown as the thumbnail (documents, images, folders). */
  thumb?: string;
  owner: Person;
  /** Who moved it here. */
  trashedBy: Person;
  /** When it was moved here (sortable) and how that reads. */
  trashedAt: number;
  trashedLabel: string;
  updatedAt: number;
  updatedLabel: string;
  size: number;
  /** Where it goes back to on Restore. */
  location: string;
  reason?: string;
  tags: TagId[];
  /** Members of a chat, people it was shared with, or people a task is assigned to. */
  people: Person[];
  /** One line under the preview: "6 tiles · Runs daily at 8.00 am". */
  summary?: string;
  messages?: ChatMessage[];
  messageCount?: number;
  /** What a folder holds, shown in its snapshot. */
  files?: FolderFile[];
  /** "14 Mar, 10.02 am by you" */
  createdLabel?: string;
}

export interface FolderFile {
  name: string;
  kind: 'pdf' | 'image' | 'doc';
  thumb: string;
}

export const APP_LABEL: Record<TrashApp, string> = { nexus: 'Nexus', reports: 'Reports', calendar: 'Calendar', files: 'Files' };
export const TAGS: { id: TagId; label: string; color: string }[] = [
  { id: 'important', label: 'Important', color: '#f0545c' },
  { id: 'marketing', label: 'Marketing', color: '#13b927' },
  { id: 'fundraiser', label: 'Fundraiser', color: '#1a6fd8' },
];

const t = (iso: string) => new Date(iso).getTime();
const MB = 1024 * 1024;

const SYDNEY: ChatMessage[] = [
  { from: 'Hayden', hue: 260, time: '9.34 am', text: 'Main changes: consent now sits on page one, and the emergency contact fields are grouped together.\n\nI’ve also applied the clinic’s new colour palette to the header.' },
  { from: 'Hayden', hue: 260, time: '9.35 am', text: 'Please leave comments in the doc so we keep everything in one place.' },
  { from: 'Pasindu', hue: 160, time: '9.41 am', text: 'Thanks Hayden. I’ll go through it this afternoon.' },
  { from: 'You', time: '9.44 am', text: 'Looks good to me.', mine: true },
];

export const seedTrash = (): TrashItem[] => [
  {
    id: 'sydney-chat', name: 'Sydney chat', kind: 'chat', app: 'nexus', owner: ME, trashedBy: ME,
    trashedAt: t('2026-05-02T16:12'), trashedLabel: 'Tue 2 May, 4.12 pm', updatedAt: t('2026-05-02T09:44'), updatedLabel: '2 May 9:44 AM',
    size: 1.4 * MB, location: 'Nexus › Chats', reason: 'Moved to the new handovers chat.', tags: ['important'],
    people: [PEOPLE.mark, PEOPLE.isabella, PEOPLE.noah, ME], messages: SYDNEY, messageCount: 128,
    summary: '128 messages · 6 files', createdLabel: '14 Mar, 10.02 am by you',
  },
  {
    id: 'login-activity', name: 'Login activity', kind: 'report', app: 'reports', owner: PEOPLE.noah, trashedBy: PEOPLE.noah,
    trashedAt: t('2026-05-02T16:10'), trashedLabel: 'Tue 2 May, 4.10 pm', updatedAt: t('2026-05-01T08:00'), updatedLabel: '1 May 8:00 AM',
    size: 0.8 * MB, location: 'Report › Internal › Login activity', reason: 'Replaced by the monthly performance report.', tags: [],
    people: [PEOPLE.mark, PEOPLE.noah, ME], summary: '6 tiles · Runs daily at 8.00 am',
  },
  {
    id: 'intake-forms', name: 'Intake forms', kind: 'folder', app: 'calendar', thumb: 'folder', owner: PEOPLE.isabella, trashedBy: ME,
    trashedAt: t('2026-05-01T11:20'), trashedLabel: 'Mon 1 May, 11.20 am', updatedAt: t('2026-04-28T15:00'), updatedLabel: '28 Apr 3:00 PM',
    size: 1.2 * MB, location: 'Calendar › Clinic › Intake forms', reason: 'Replaced by the new intake forms folder.', tags: ['marketing'],
    people: [PEOPLE.mark, PEOPLE.isabella, ME], summary: '4 files · 1.2 MB',
    files: [
      { name: 'Consent form.pdf', kind: 'pdf', thumb: 'assets/trash/legal-brief.png' },
      { name: 'New patient details.pdf', kind: 'pdf', thumb: 'assets/trash/legal-structure.png' },
      { name: 'Medical history.pdf', kind: 'pdf', thumb: 'assets/trash/legal-brief.png' },
      { name: 'Privacy notice.pdf', kind: 'pdf', thumb: 'assets/trash/legal-brief.png' },
    ],
  },
  {
    id: 'review-q3', name: 'Review Q3', kind: 'task', app: 'nexus', owner: PEOPLE.hayden, trashedBy: ME,
    trashedAt: t('2026-04-30T17:05'), trashedLabel: 'Sun 30 Apr, 5.05 pm', updatedAt: t('2026-04-30T15:00'), updatedLabel: '30 Apr 3:00 PM',
    size: 0.2 * MB, location: 'Nexus › Needs you', reason: 'Finance is handling the variance review now.', tags: ['fundraiser'],
    people: [PEOPLE.hayden, ME], summary: '2 subtasks · 1 attachment',
  },
  {
    id: 'contracts', name: 'Contracts.png', kind: 'image', app: 'files', thumb: 'assets/trash/contracts.png', owner: ME, trashedBy: ME,
    trashedAt: t('2026-05-14T16:00'), trashedLabel: 'Sun 14 May, 4.00 pm', updatedAt: t('2026-05-14T16:00'), updatedLabel: '14 May 4:00 PM',
    size: 15.2 * MB, location: 'Files › Legal', tags: [], people: [ME],
  },
  {
    id: 'trade-mark', name: 'Trade Mark Docs', kind: 'folder', app: 'files', thumb: 'folder', owner: PEOPLE.hayden, trashedBy: PEOPLE.hayden,
    trashedAt: t('2026-05-15T16:20'), trashedLabel: 'Mon 15 May, 4.20 pm', updatedAt: t('2026-05-15T16:20'), updatedLabel: '15 May 4:20 PM',
    size: 23.2 * MB, location: 'Files › Legal › Trade marks', reason: 'Filed with the registrar; copies kept by the firm.', tags: ['important', 'marketing'],
    people: [PEOPLE.hayden, PEOPLE.mark, ME], summary: '4 files · 23.2 MB',
    files: [
      { name: 'Application.pdf', kind: 'pdf', thumb: 'assets/trash/legal-brief.png' },
      { name: 'Brand guidelines.pdf', kind: 'pdf', thumb: 'assets/trash/legal-structure.png' },
      { name: 'Filing fee receipt.jpeg', kind: 'image', thumb: 'assets/trash/receipt.jpg' },
      { name: 'Registration certificate.pdf', kind: 'pdf', thumb: 'assets/trash/legal-brief.png' },
    ],
  },
  {
    id: 'legal-brief', name: 'Legal Brief.pdf', kind: 'pdf', app: 'files', thumb: 'assets/trash/legal-brief.png', owner: PEOPLE.hayden, trashedBy: PEOPLE.hayden,
    trashedAt: t('2025-12-23T18:30'), trashedLabel: 'Tue 23 Dec, 6.30 pm', updatedAt: t('2024-12-23T18:30'), updatedLabel: '23 Dec 2024 6:30 PM',
    size: 100.2 * MB, location: 'Files › Legal', reason: 'Superseded by the signed version.', tags: [], people: [PEOPLE.hayden, ME],
  },
  {
    id: 'legal-structure', name: 'Legal Structure.pdf', kind: 'pdf', app: 'files', thumb: 'assets/trash/legal-structure.png', owner: PEOPLE.hayden, trashedBy: PEOPLE.hayden,
    trashedAt: t('2025-12-02T01:00'), trashedLabel: 'Tue 2 Dec, 1.00 am', updatedAt: t('2024-12-02T01:00'), updatedLabel: '2 Dec 2024 1:00 AM',
    size: 2.2 * MB, location: 'Files › Legal', tags: ['fundraiser'], people: [PEOPLE.hayden],
  },
  {
    id: 'receipt', name: 'Adverse reaction receipt.jpeg', kind: 'image', app: 'files', thumb: 'assets/trash/receipt.jpg', owner: PEOPLE.hayden, trashedBy: PEOPLE.hayden,
    trashedAt: t('2025-12-02T00:59'), trashedLabel: 'Tue 2 Dec, 12.59 am', updatedAt: t('2024-12-02T01:00'), updatedLabel: '2 Dec 2024 1:00 AM',
    size: 234 * 1024, location: 'Files › Receipts', reason: 'Uploaded twice.', tags: [], people: [PEOPLE.hayden],
  },
  {
    id: 'employee-contract', name: 'Employee Contract', kind: 'doc', app: 'files', thumb: 'assets/trash/legal-brief.png', owner: PEOPLE.hayden, trashedBy: PEOPLE.hayden,
    trashedAt: t('2025-12-02T00:58'), trashedLabel: 'Tue 2 Dec, 12.58 am', updatedAt: t('2024-12-02T01:00'), updatedLabel: '2 Dec 2024 1:00 AM',
    size: 125.2 * MB, location: 'Files › HR › Contracts', tags: [], people: [PEOPLE.hayden, PEOPLE.isabella],
  },
];

export function formatSize(bytes: number): string {
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

/** "Adverse reaction receipt.jpeg" → "Adv...Receipt.jpeg": keeps the start and the extension. */
export function shortName(name: string, max = 20): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot) : '';
  const base = dot > 0 ? name.slice(0, dot) : name;
  const lastWord = base.split(' ').pop() ?? '';
  const tail = (lastWord.charAt(0).toUpperCase() + lastWord.slice(1) + ext).slice(-(max - 6));
  return `${base.slice(0, 3)}...${tail}`;
}

/* ---------------- store: one Trash Bin on the device, shared by the window and the Dock ---------------- */

type Listener = () => void;
let items: TrashItem[] = seedTrash();
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export const trashStore = {
  get: () => items,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Back where it came from. Returns the item so it can be put back (Undo). */
  restore(id: string) {
    const item = items.find((i) => i.id === id);
    items = items.filter((i) => i.id !== id);
    emit();
    return item;
  },
  /** Gone for good. */
  remove(id: string) {
    items = items.filter((i) => i.id !== id);
    emit();
  },
  empty() {
    items = [];
    emit();
  },
  /** Several at once (a multi-selection). Returns what left, for Undo. */
  restoreMany(ids: string[]) {
    const out = items.filter((i) => ids.includes(i.id));
    items = items.filter((i) => !ids.includes(i.id));
    emit();
    return out;
  },
  removeMany(ids: string[]) {
    const out = items.filter((i) => ids.includes(i.id));
    items = items.filter((i) => !ids.includes(i.id));
    emit();
    return out;
  },
  /** Undo: put items back. */
  put(...back: TrashItem[]) {
    const ids = back.map((b) => b.id);
    items = [...items.filter((i) => !ids.includes(i.id)), ...back];
    emit();
  },
  /** Tests and the demo: back to the seeded items. */
  reset() {
    items = seedTrash();
    emit();
  },
};
