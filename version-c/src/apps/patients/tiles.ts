/**
 * The tiles view: a patient's record as tilesets of cards, like the Reporting app.
 * Each person can hide tilesets and add their own tiles (trackers, charts,
 * reports, notes); that layout is theirs and is kept in the browser.
 * All content is fictional demo data.
 */
import { money, needsYou, type EOC, type Patient, type Touchpoint } from './data';
import type { Access } from './access';
import type { ListItem, RecordDoc, RecordRef } from './records';

export type TilesetId = 'inbox' | 'personal' | 'contact' | 'insurance' | 'fees' | 'eocs';

export const TILESETS: { id: TilesetId; title: string; hint: string }[] = [
  { id: 'inbox', title: 'Inbox', hint: 'What’s pending and what’s urgent' },
  { id: 'personal', title: 'Personal details', hint: 'Who the patient is' },
  { id: 'contact', title: 'Contact details', hint: 'How to reach them' },
  { id: 'insurance', title: 'Insurance', hint: 'Covers and claims' },
  { id: 'fees', title: 'Fees and payments', hint: 'Invoices, payments and what’s owed' },
  { id: 'eocs', title: 'EoCs and touchpoints', hint: 'Episodes of care, doctor notes and allergies' },
];

/** Tilesets a role can see. */
export const tilesetAllowed = (id: TilesetId, a: Access) => (id === 'fees' ? a.billing : id === 'eocs' ? a.episodes : true);

export type TileKind = 'tracker' | 'chart' | 'report' | 'note';

export const TILE_KINDS: { kind: TileKind; title: string; hint: string }[] = [
  { kind: 'tracker', title: 'Tracker', hint: 'Log items and keep a running list' },
  { kind: 'chart', title: 'Chart', hint: 'See the numbers as bars' },
  { kind: 'report', title: 'Report', hint: 'Totals at a glance' },
  { kind: 'note', title: 'Note', hint: 'Free text for the team' },
];

/** What each tileset can hold, and what each added tile is called there. */
export const CATALOG: Record<TilesetId, Partial<Record<TileKind, string>>> = {
  inbox: { note: 'Handover note' },
  personal: { tracker: 'Measurements', note: 'Note' },
  contact: { tracker: 'Contact log', note: 'Note' },
  insurance: { tracker: 'Claims', report: 'Cover report', note: 'Note' },
  fees: { tracker: 'Payment log', chart: 'Fees by invoice', report: 'Fees report', note: 'Note' },
  eocs: { tracker: 'Observations', chart: 'Touchpoints by type', report: 'Care report', note: 'Note' },
};

export interface AddedTile {
  id: string;
  kind: TileKind;
  tileset: TilesetId;
  title: string;
}

export interface Layout {
  hidden: TilesetId[];
  added: AddedTile[];
}

/** A logged entry in a tracker tile. Amounts are in dollars for the payment log. */
export interface Entry {
  id: string;
  label: string;
  amount?: number;
  date: string;
}

/** What added tiles hold for one patient: tracker entries and note text, by tile id. */
export interface TileData {
  entries: Record<string, Entry[]>;
  notes: Record<string, string>;
}
export const emptyTileData = (): TileData => ({ entries: {}, notes: {} });

const KEY = 'pt-tiles-v1';
const EMPTY: Layout = { hidden: [], added: [] };

export function loadLayout(role: string): Layout {
  try {
    const raw = window.localStorage.getItem(`${KEY}:${role}`);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw) as Layout;
    return { hidden: Array.isArray(v.hidden) ? v.hidden : [], added: Array.isArray(v.added) ? v.added : [] };
  } catch {
    return EMPTY;
  }
}

export function saveLayout(role: string, layout: Layout) {
  try {
    window.localStorage.setItem(`${KEY}:${role}`, JSON.stringify(layout));
  } catch {
    /* Private mode or full storage: the layout lasts until the window closes. */
  }
}

let n = 0;
export const tileId = () => `tile-${Date.now().toString(36)}-${++n}`;

/* ---------------- the episode shown by default ---------------- */

/** The episode that matters now: an open one that needs someone, else the first open one, else the first. */
export function currentEoc(p: Patient): EOC | null {
  const open = p.eocs.filter((e) => e.status === 'active');
  return open.find((e) => needsYou(e) > 0) ?? open[0] ?? p.eocs[0] ?? null;
}

/* ---------------- the inbox ---------------- */

export type Priority = 'high' | 'medium' | 'low';

export interface InboxItem {
  id: string;
  priority: Priority;
  title: string;
  detail: string;
  /** Where it opens: a record, or a summary drawer. */
  open: { record: RecordRef } | { drawer: string };
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** A cover's expiry ("Expires 06/2027") within six months of today. */
function expiresSoon(item: ListItem, now = new Date()) {
  const m = item.date.match(/(\d{1,2})\/(\d{4})/);
  if (!m) return false;
  const end = new Date(Number(m[2]), Number(m[1]), 0);
  const soon = new Date(now);
  soon.setMonth(soon.getMonth() + 6);
  return end <= soon;
}

/** What's pending for this patient, most urgent first. */
export function inboxFor(p: Patient, profile: RecordDoc, a: Access): InboxItem[] {
  const out: InboxItem[] = [];
  if (a.episodes) {
    for (const e of p.eocs) {
      for (const t of e.touchpoints) {
        if (t.status === 'review') out.push({ id: `rev-${t.id}`, priority: 'high', title: `${t.title} needs review`, detail: e.title, open: { record: { kind: 'tp', eocId: e.id, tpId: t.id } } });
      }
    }
  }
  if (a.billing) {
    for (const i of profile.sections.billing?.items ?? []) {
      if (i.tag === 'Overdue') out.push({ id: `inv-${i.id}`, priority: 'high', title: `${i.title} is overdue`, detail: `${money(i.amount ?? 0)} · since ${i.date}`, open: { drawer: 'billing' } });
      else if (i.tag === 'Due') out.push({ id: `inv-${i.id}`, priority: 'medium', title: `${i.title} is due`, detail: money(i.amount ?? 0), open: { drawer: 'billing' } });
    }
  }
  for (const c of profile.sections.covers?.items ?? []) {
    if (c.tag === 'Expired') out.push({ id: `cov-${c.id}`, priority: 'medium', title: `${c.title} has expired`, detail: c.detail, open: { drawer: 'covers' } });
    else if (expiresSoon(c)) out.push({ id: `cov-${c.id}`, priority: 'medium', title: `${c.title} expires soon`, detail: c.date, open: { drawer: 'covers' } });
  }
  if (a.episodes) {
    for (const e of p.eocs.filter((x) => x.status === 'active')) {
      for (const t of e.touchpoints.filter((x: Touchpoint) => x.status === 'scheduled')) {
        out.push({ id: `up-${t.id}`, priority: 'low', title: `${t.title}`, detail: `Scheduled ${t.when} · ${e.title}`, open: { record: { kind: 'tp', eocId: e.id, tpId: t.id } } });
      }
    }
  }
  return out.sort((x, y) => PRIORITY_ORDER[x.priority] - PRIORITY_ORDER[y.priority]);
}
