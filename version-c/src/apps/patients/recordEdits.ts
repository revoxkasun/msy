/**
 * Cara on an open record: reading a request and turning it into one change to
 * the record (add, edit, tick, delete, rename, status). Rules only; the demo
 * has no model. Nothing changes until the person applies it.
 */
import { KIND_LABEL } from './Canvas';
import type { EOC, Patient, Profile, Touchpoint } from './data';
import { draftTouchpoint } from './minion';
import { newId, touch, type ListItem, type RecordDoc, type RecordRef, type Tone } from './records';

export type RecordEdit =
  | { op: 'add'; section: string; item: ListItem }
  | { op: 'remove'; section: string; itemId: string }
  | { op: 'tick'; section: string; itemId: string; done: boolean }
  | { op: 'status'; value: Touchpoint['status'] | EOC['status'] }
  | { op: 'rename'; value: string }
  | { op: 'detail'; value: string }
  | { op: 'when'; value: string }
  | { op: 'sticky'; value: string }
  | { op: 'contact'; field: ContactField; value: string }
  | { op: 'addTp'; tp: Touchpoint }
  | { op: 'deleteTp' }
  | { op: 'age'; age: number; dob: string }
  | { op: 'deleteEoc'; eocId: string };

type ContactField = 'phone' | 'email' | 'address' | 'gp' | 'language' | 'preferred' | 'bestTime' | 'interpreter' | 'needs' | 'reminders';

/** A change Cara proposes: what it does, where, and before → after. */
export interface Proposal {
  edit: RecordEdit;
  /** The card it changes, which glows while she works and flashes when applied. */
  section: string;
  /** "Add to Notes", "Change status". */
  label: string;
  before?: string;
  after: string;
  /** Deleting asks with a red button. */
  danger?: boolean;
  /** On the canvas: the card that glows while Cara works ('summary' or an episode id). */
  glow?: string;
}

export interface RecordContext {
  patient: Patient;
  record: RecordRef;
  doc: RecordDoc;
  prescribe: boolean;
}

export const recordTitle = ({ patient, record }: Pick<RecordContext, 'patient' | 'record'>) => {
  if (record.kind === 'patient') return patient.name;
  const eoc = patient.eocs.find((e) => e.id === record.eocId);
  if (record.kind === 'eoc') return eoc?.title ?? '';
  return eoc?.touchpoints.find((t) => t.id === record.tpId)?.title ?? '';
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => cap(s.trim().replace(/^["'“‘]|["'”’.]$/g, '').trim());
const STATUS_LABEL: Record<string, string> = { done: 'Done', scheduled: 'Scheduled', review: 'Review', active: 'Active', closed: 'Closed' };
const FIELD_LABEL: Record<ContactField, string> = { phone: 'Phone', email: 'Email', address: 'Address', gp: 'GP', language: 'Language', preferred: 'Preferred contact', bestTime: 'Best time', interpreter: 'Interpreter', needs: 'Communication needs', reminders: 'SMS reminders' };

/** Words in an item's title that a request has to mention for Cara to pick it. */
const keyWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'from', 'this', 'that'].includes(w));

/** The list item a request names: the one sharing the most words with it. */
function findItem(doc: RecordDoc, text: string, sections: string[]) {
  const said = new Set(keyWords(text));
  let best: { section: string; item: ListItem } | null = null;
  let score = 0;
  for (const id of sections) {
    for (const item of doc.sections[id]?.items ?? []) {
      const words = keyWords(item.title);
      const hit = words.filter((w) => said.has(w)).length;
      const s = words.length ? hit / words.length + hit * 0.01 : 0;
      if (hit >= 1 && s > score) {
        score = s;
        best = { section: id, item };
      }
    }
  }
  return score >= 0.34 ? best : null;
}

/** What follows "to …", a colon, or quotes. */
function valueAfter(text: string, words: RegExp) {
  const quoted = text.match(/["“]([^"”]+)["”]/);
  if (quoted) return quoted[1].trim();
  const colon = text.match(/:\s+(.+)$/);
  if (colon) return colon[1].trim();
  const m = text.match(new RegExp(`${words.source}.*?\\b(?:to|as|into)\\s+(.+)$`, 'i'));
  return m ? m[m.length - 1].trim() : '';
}

/** "add a note that the daughter visits at 3pm" → "the daughter visits at 3pm". */
function addValue(text: string, noun: RegExp) {
  const quoted = text.match(/["“]([^"”]+)["”]/);
  if (quoted) return quoted[1];
  const colon = text.match(/:\s+(.+)$/);
  if (colon) return colon[1];
  const m = text.match(new RegExp(`${noun.source}\\s*(?:-|—|that says|that|saying|to say|about|called|named|for|of|:)?\\s*(.*)$`, 'i'));
  if (m && m[1].trim()) return m[1];
  // "add Metformin 500 mg to medications"
  const to = text.match(/\b(?:add|create|write|log|put|record)\s+(?:a |an |the )?(.+?)\s+(?:to|in|on|under)\s+(?:the\s+)?[a-z -]+$/i);
  return to ? to[1] : '';
}

/** Lists Cara can add to, delete from and tick, on this record. */
function editableSections(ctx: RecordContext) {
  return Object.values(ctx.doc.sections)
    .filter((s) => (s.kind === 'list' && !s.items.some((i) => i.open)) || s.kind === 'checklist')
    .filter((s) => ctx.prescribe || !['scripts', 'meds'].includes(s.id))
    .map((s) => s.id);
}

/** Which list an "add …" request is for, by its words. */
function addSection(ctx: RecordContext, t: string): { id: string; noun: RegExp } | null {
  const { record, doc } = ctx;
  const has = (id: string) => !!doc.sections[id];
  const rules: [RegExp, string[]][] = [
    [/\bnotes?\b/, ['notes']],
    [/\b(follow[- ]?ups?|tasks?|to-?dos?|actions?|reminders?)\b/, record.kind === 'tp' ? ['actions'] : ['plan']],
    [/\b(care plan|plan|goals?)\b/, ['plan', 'actions']],
    [/\b(medications?|meds?|drugs?|scripts?|prescriptions?|\d+ ?mg|tablets?)\b/, ['meds', 'scripts']],
    [/\b(attachments?|files?|documents?|pdfs?|reports?)\b/, ['files']],
    [/\b(next of kin|contacts?)\b/, ['contacts']],
    [/\b(addresse?s?|postal)\b/, ['addresses']],
    [/\b(covers?|insurance)\b/, ['covers']],
  ];
  for (const [re, ids] of rules) {
    const m = t.match(re);
    const id = ids.find(has);
    if (m && id) return { id, noun: new RegExp(`\\b${m[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') };
  }
  return null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDob = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
/** Age on a day, from a date of birth. */
export function ageOn(dob: Date, now = new Date()) {
  const had = now.getMonth() > dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() >= dob.getDate());
  return now.getFullYear() - dob.getFullYear() - (had ? 0 : 1);
}
const parseDob = (s: string) => {
  const d = new Date(s.replace(/(\d)(st|nd|rd|th)\b/, '$1'));
  return Number.isNaN(d.getTime()) || d.getFullYear() < 1900 || d > new Date() ? null : d;
};

/** The episode a request names: "this" on an episode or touchpoint, else the most title words. */
function findEoc(patient: Patient, text: string, here: EOC | null) {
  if (here && /this/.test(text)) return here;
  const said = new Set(keyWords(text));
  let best: EOC | null = null;
  let score = 0;
  for (const e of patient.eocs) {
    const words = keyWords(e.title);
    const hit = words.filter((w) => said.has(w)).length;
    const s = words.length ? hit / words.length : 0;
    if (hit && s > score) {
      score = s;
      best = e;
    }
  }
  return best ?? (here && !said.size ? here : null);
}

/**
 * Changes to the patient that make sense from anywhere, the canvas included:
 * their mobile number, their age or date of birth, deleting an episode.
 */
export function planPatient(text: string, ctx: Pick<RecordContext, 'patient' | 'record' | 'doc'>): Proposal | { error: string } | null {
  const t = text.toLowerCase().trim();
  const { patient, record, doc } = ctx;
  const here = record.kind === 'patient' ? null : patient.eocs.find((e) => e.id === record.eocId) ?? null;
  const first = patient.name.split(' ')[0];
  const personCard = doc.sections.person ? 'person' : 'details';
  if (/^\s*(what|which|who|why|how|is|are|does|do|did|when)\b/.test(t)) return null;

  // Delete an episode of care, and everything in it.
  if (/\b(delete|remove)\b/.test(t) && /\b(episode|eoc)\b/.test(t)) {
    const e = findEoc(patient, t.replace(/\b(delete|remove|episode|of|care|eoc|the)\b/g, ' '), here);
    if (!e) return { error: `Which episode? ${first} has ${patient.eocs.map((x) => x.title).join(', ')}.` };
    const n = e.touchpoints.length;
    return { edit: { op: 'deleteEoc', eocId: e.id }, section: record.kind === 'patient' ? 'eocs' : 'details', label: 'Delete episode of care', before: e.title, after: `Deleted, with its ${n} touchpoint${n === 1 ? '' : 's'}`, danger: true, glow: e.id };
  }

  // Mobile number.
  if (/\b(mobile|phone|cell)\b/.test(t) && /\b(change|update|set|new|is now|edit)\b/.test(t)) {
    const v = (text.match(/(\+?\d[\d\s-]*\d)/)?.[1] ?? '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    if (!v) return { error: `What’s ${first}’s new mobile number?` };
    if (v.replace(/\D/g, '').length < 8) return { error: `${v} looks too short for a mobile number.` };
    return { edit: { op: 'contact', field: 'phone', value: v }, section: 'contact', label: 'Change mobile', before: patient.profile.phone || 'Not added', after: v, glow: 'summary' };
  }

  // Date of birth: the age follows.
  if (/\b(date of birth|dob|born|birthday|birth date)\b/.test(t) && /\b(change|update|set|is|was|correct|fix)\b/.test(t)) {
    const raw = text.match(/\b(?:to|is|was|on)\s+(.+)$/i)?.[1] ?? text.match(/(\d{1,2}\s+\w+\s+\d{4}|\d{4}-\d{2}-\d{2})/)?.[1] ?? '';
    const d = parseDob(raw.trim());
    if (!d) return { error: 'I couldn’t read that date. Try “change date of birth to 3 Apr 1970”.' };
    const age = ageOn(d);
    return { edit: { op: 'age', age, dob: fmtDob(d) }, section: personCard, label: 'Change date of birth', before: `${patient.profile.dob || 'Not added'} · ${patient.age} years`, after: `${fmtDob(d)} · ${age} years`, glow: 'summary' };
  }

  // Age: the year of birth follows, keeping the day and month.
  if (/\bage\b|\byears? old\b/.test(t) && /\b(change|update|set|is|correct|fix|make)\b/.test(t)) {
    const n = Number(text.match(/\b(\d{1,3})\b/)?.[1]);
    if (!n || n > 120) return { error: `How old is ${first}? Say “change age to 55”.` };
    if (n === patient.age) return { error: `${first} is already ${n}.` };
    const old = parseDob(patient.profile.dob) ?? new Date(new Date().getFullYear() - patient.age, 0, 1);
    const now = new Date();
    const d = new Date(old);
    d.setFullYear(now.getFullYear() - n);
    if (ageOn(d, now) !== n) d.setFullYear(d.getFullYear() - 1);
    return { edit: { op: 'age', age: n, dob: fmtDob(d) }, section: personCard, label: 'Change age', before: `${patient.age} years · born ${patient.profile.dob || '?'}`, after: `${n} years · born ${fmtDob(d)}`, glow: 'summary' };
  }
  return null;
}

/**
 * Turns a request into a proposed change, a reason it can't be done, or null
 * when it isn't a change at all (a question).
 */
export function planEdit(text: string, ctx: RecordContext): Proposal | { error: string } | null {
  const t = text.toLowerCase().trim();
  const { patient, record, doc } = ctx;
  const eoc = record.kind === 'patient' ? null : patient.eocs.find((e) => e.id === record.eocId) ?? null;
  const tp = record.kind === 'tp' ? eoc?.touchpoints.find((x) => x.id === record.tpId) ?? null : null;
  const lists = editableSections(ctx);
  if (/^\s*(what|which|who|why|how|is|are|does|do|did|when|can you tell)\b/.test(t)) return null;

  const whole = planPatient(text, ctx);
  if (whole) return whole;

  // Delete this touchpoint.
  if (tp && /\b(delete|remove|cancel)\b/.test(t) && /\b(this|the)\s+(touchpoint|appointment|visit|call|result|message|record)\b/.test(t)) {
    return { edit: { op: 'deleteTp' }, section: 'details', label: 'Delete touchpoint', before: tp.title, after: `Removed from ${eoc!.title}`, danger: true };
  }

  // Delete an item from a list.
  if (/\b(delete|remove|drop|get rid of|clear)\b/.test(t)) {
    if (/\bsticky\b/.test(t)) return doc.sticky ? { edit: { op: 'sticky', value: '' }, section: record.kind === 'patient' ? 'billing' : record.kind === 'eoc' ? 'summary' : 'findings', label: 'Remove sticky note', before: doc.sticky, after: 'No sticky note', danger: true } : { error: 'There’s no sticky note to remove.' };
    const found = findItem(doc, t, lists);
    if (!found) return { error: 'I couldn’t find that here. Name the item as it shows on its card.' };
    const sec = doc.sections[found.section];
    return { edit: { op: 'remove', section: found.section, itemId: found.item.id }, section: found.section, label: `Delete from ${sec.title}`, before: found.item.title, after: 'Deleted', danger: true };
  }

  // Tick or untick a checklist item.
  const checklists = lists.filter((id) => doc.sections[id].kind === 'checklist');
  const untick = /\b(untick|uncheck|not done|undo)\b/.test(t);
  if (untick || /\b(tick|check off|complete|mark|done|finished)\b/.test(t)) {
    const found = findItem(doc, t.replace(/\b(as )?(done|complete[d]?|finished)\b/g, ''), checklists);
    if (found) {
      const sec = doc.sections[found.section];
      return { edit: { op: 'tick', section: found.section, itemId: found.item.id, done: !untick }, section: found.section, label: untick ? `Untick in ${sec.title}` : `Tick off in ${sec.title}`, before: found.item.title, after: untick ? 'Not done' : 'Done' };
    }
  }

  // Status.
  if (record.kind !== 'patient') {
    const tpStatus = /\b(done|complete[d]?|finished)\b/.test(t) ? 'done' : /\b(scheduled?|booked)\b/.test(t) ? 'scheduled' : /\b(review|needs review|flag)\b/.test(t) ? 'review' : null;
    const eocStatus = /\b(close|closed|discharge|end)\b/.test(t) ? 'closed' : /\b(reopen|re-open|active|open again)\b/.test(t) ? 'active' : null;
    const asked = /\b(mark|set|change|make|status|close|reopen|re-open|flag|end|discharge)\b/.test(t);
    if (tp && asked && tpStatus) {
      if (tp.status === tpStatus) return { error: `${tp.title} is already ${STATUS_LABEL[tpStatus].toLowerCase()}.` };
      return { edit: { op: 'status', value: tpStatus }, section: 'details', label: 'Change status', before: STATUS_LABEL[tp.status], after: STATUS_LABEL[tpStatus] };
    }
    if (!tp && eoc && asked && eocStatus) {
      if (eoc.status === eocStatus) return { error: `${eoc.title} is already ${STATUS_LABEL[eocStatus].toLowerCase()}.` };
      return { edit: { op: 'status', value: eocStatus }, section: 'details', label: eocStatus === 'closed' ? 'Close episode' : 'Reopen episode', before: STATUS_LABEL[eoc.status], after: STATUS_LABEL[eocStatus] };
    }
  }

  // Rename.
  if (record.kind !== 'patient' && (/\brename\b/.test(t) || /\b(change|update|set|edit)\b.*\b(title|name)\b/.test(t))) {
    const v = clean(valueAfter(text, /\b(rename|title|name)\b/i));
    if (!v) return { error: 'What should I call it? Say “rename it to …”.' };
    const before = tp ? tp.title : eoc!.title;
    return { edit: { op: 'rename', value: v }, section: 'details', label: 'Rename', before, after: v };
  }

  // The patient's own details.
  if (record.kind === 'patient') {
    const pr = patient.profile as Profile;
    // Reminders on or off.
    if (/\breminders?\b/.test(t) && /\b(on|off|stop|start|enable|disable|turn|no|yes|consent)\b/.test(t)) {
      const on = !/\b(off|stop|disable|no|don’t|don't|opt out)\b/.test(t);
      if (!!pr.reminders === on) return { error: `SMS reminders are already ${on ? 'on' : 'off'}.` };
      return { edit: { op: 'contact', field: 'reminders', value: on ? 'On' : 'Off' }, section: 'contact', label: on ? 'Turn on SMS reminders' : 'Turn off SMS reminders', before: pr.reminders ? 'On' : 'Off', after: on ? 'On' : 'Off' };
    }
    // How they'd like to be reached.
    const pref = /\bprefer\w*\b|\bpreferred\b/.test(t) ? (/\b(sms|text)\b/.test(t) ? 'SMS' : /\be-?mail\b/.test(t) ? 'Email' : /\b(phone|call)\b/.test(t) ? 'Phone' : null) : null;
    if (pref && !/\btime\b/.test(t)) return { edit: { op: 'contact', field: 'preferred', value: pref }, section: 'contact', label: 'Change preferred contact', before: pr.preferred ?? 'No preference', after: pref };
    // Interpreter.
    if (/\binterpreter\b/.test(t)) {
      if (/\b(no|not|doesn’t|doesn't|remove)\b/.test(t)) return { edit: { op: 'contact', field: 'interpreter', value: '' }, section: doc.sections.person ? 'person' : 'contact', label: 'Interpreter', before: pr.interpreter || 'Not needed', after: 'Not needed' };
      const lang = text.match(/\b([A-Z][a-z]+)\s+interpreter\b/)?.[1] ?? text.match(/\binterpreter\b.*?\b(?:for|in)\s+([A-Za-z]+)/i)?.[1] ?? valueAfter(text, /\binterpreter\b/i);
      if (!lang) return { error: 'Which language does the interpreter need?' };
      return { edit: { op: 'contact', field: 'interpreter', value: cap(lang) }, section: doc.sections.person ? 'person' : 'contact', label: 'Interpreter', before: pr.interpreter || 'Not needed', after: cap(lang) };
    }
    const field: ContactField | null = /\b(best time|call time|when to call)\b/.test(t) ? 'bestTime' : /\b(needs?|hearing|deaf|sight|vision|memory)\b/.test(t) && /\b(add|change|update|set|note)\b/.test(t) ? 'needs' : /\b(phone|mobile|number)\b/.test(t) ? 'phone' : /\be-?mail\b/.test(t) ? 'email' : /\b(gp|doctor)\b/.test(t) ? 'gp' : /\blanguage\b/.test(t) ? 'language' : /\baddress\b/.test(t) && /\b(change|update|set|edit|moved)\b/.test(t) ? 'address' : null;
    if (field && /\b(change|update|set|edit|new|moved|is now|add|note)\b/.test(t)) {
      const raw = valueAfter(text, /\b(phone|mobile|number|e-?mail|gp|doctor|language|address|time|call|needs?)\b/i).replace(/\.$/, '').trim();
      // Emails stay as typed, in lower case; everything else starts with a capital.
      const v = field === 'email' ? raw.toLowerCase() : field === 'phone' ? raw : clean(raw);
      if (!v) return { error: `What’s the new ${FIELD_LABEL[field].toLowerCase()}?` };
      const before = String(pr[field as keyof Profile] ?? '') || 'Not added';
      return { edit: { op: 'contact', field, value: v }, section: field === 'address' ? 'contact' : ['language', 'gp', 'needs'].includes(field) && doc.sections.person ? 'person' : 'contact', label: `Change ${FIELD_LABEL[field].toLowerCase()}`, before, after: v };
    }
  }

  // Date and time.
  if (tp && /\b(move|reschedule|change the (date|time|day)|push|bring forward)\b/.test(t)) {
    const v = clean(valueAfter(text, /\b(move|reschedule|date|time|day|push|forward)\b/i));
    if (!v) return { error: 'When to? Say “move it to Friday 10:00”.' };
    return { edit: { op: 'when', value: v }, section: 'details', label: 'Reschedule', before: tp.when, after: v };
  }

  // Sticky note.
  if (/\bsticky\b/.test(t)) {
    const v = clean(valueAfter(text, /\bsticky( note)?\b/i));
    if (!v) return { error: 'What should the sticky note say?' };
    return { edit: { op: 'sticky', value: v }, section: record.kind === 'patient' ? 'billing' : record.kind === 'eoc' ? 'summary' : 'findings', label: 'Sticky note', before: doc.sticky || 'None', after: v };
  }

  // Detail, description or summary.
  if (record.kind !== 'patient' && /\b(change|update|set|edit|rewrite)\b/.test(t) && /\b(detail|details|description|summary|reason)\b/.test(t)) {
    const v = valueAfter(text, /\b(detail|details|description|summary|reason)\b/i);
    if (!v) return { error: 'What should it say?' };
    const before = (tp ? tp.detail : eoc!.summary).replace(/==/g, '');
    return { edit: { op: 'detail', value: cap(v) }, section: tp ? 'details' : 'summary', label: tp ? 'Change detail' : 'Change summary', before, after: cap(v) };
  }

  // Add to a list.
  if (/\b(add|create|write|log|record|put|note down|jot)\b/.test(t)) {
    const target = addSection(ctx, t);
    if (target) {
      if (!lists.includes(target.id)) return { error: `I can’t add to ${doc.sections[target.id].title} for you. ${['meds', 'scripts'].includes(target.id) ? 'Only a doctor can add scripts.' : ''}`.trim() };
      const v = clean(addValue(text, target.noun));
      if (!v) return { error: `What should I add to ${doc.sections[target.id].title}?` };
      const sec = doc.sections[target.id];
      const checklist = sec.kind === 'checklist';
      // A contact, cover or address: "Tom Mitchell, son, 0412 333 444" → a name and its details.
      const parts = ['contacts', 'covers', 'addresses', 'scripts', 'meds'].includes(target.id) ? v.split(/\s*,\s*/) : [v];
      const title = parts[0];
      const detail = parts.length > 1 ? parts.slice(1).join(' · ') : 'Added by Cara, Care Minion';
      const item: ListItem = { id: newId(), title, detail, date: 'Today', ...(checklist ? { done: false } : { tag: 'New', tone: 'blue' as Tone }) };
      return { edit: { op: 'add', section: target.id, item }, section: target.id, label: `Add to ${sec.title}`, after: parts.join(' · ') };
    }
  }

  // An episode: book, call or order something there, as a new touchpoint.
  if (record.kind === 'eoc' && eoc && /\b(book|schedule|arrange|order|request|call|phone|ring|message|text|send|new touch ?point|add a (visit|call|test|scan|appointment))\b/.test(t)) {
    const draft = draftTouchpoint(patient, eoc, text);
    return { edit: { op: 'addTp', tp: draft }, section: 'touchpoints', label: 'New touchpoint', after: `${draft.title} · ${KIND_LABEL[draft.kind]} · ${draft.when}` };
  }
  // A touchpoint: the same words make a follow-up.
  if (tp && doc.sections.actions && /\b(book|schedule|arrange|order|request|call|phone|ring|message|text|send|remind)\b/.test(t)) {
    const item: ListItem = { id: newId(), title: clean(text), detail: 'Added by Cara, Care Minion', date: 'Today', done: false };
    return { edit: { op: 'add', section: 'actions', item }, section: 'actions', label: 'Add to Follow-ups', after: item.title };
  }

  if (/\b(add|create|change|update|edit|delete|remove|set|mark|rename|move)\b/.test(t)) return { error: 'I’m not sure what to change. Try “add a note: …”, “mark as done”, “rename to …” or “delete …”.' };
  return null;
}

/** The record's changes, the episode's or touchpoint's, and the patient's, from one proposal. */
export interface EditEffects {
  doc?: (d: RecordDoc) => RecordDoc;
  eoc?: Partial<EOC>;
  tp?: Partial<Touchpoint>;
  patient?: (p: Patient) => Partial<Patient>;
  /** The touchpoint is gone: close its layer. */
  close?: boolean;
  /** Open this record after (a new touchpoint). */
  open?: RecordRef;
}

const BY = 'by Cara, Care Minion';

export function applyEdit(p: Proposal, ctx: Pick<RecordContext, 'patient' | 'record'>): EditEffects {
  const { patient, record } = ctx;
  const eoc = record.kind === 'patient' ? null : patient.eocs.find((e) => e.id === record.eocId) ?? null;
  const tp = record.kind === 'tp' ? eoc?.touchpoints.find((x) => x.id === record.tpId) ?? null : null;
  const name = tp?.title ?? eoc?.title ?? patient.name;
  const e = p.edit;
  const items = (id: string, fn: (items: ListItem[]) => ListItem[], log: [string, string]) => (d: RecordDoc) =>
    touch({ ...d, sections: { ...d.sections, [id]: { ...d.sections[id], items: fn(d.sections[id].items) } } }, id, log);
  switch (e.op) {
    case 'add':
      return { doc: items(e.section, (l) => [e.item, ...l], [`Added to ${p.label.replace(/^Add to /, '').toLowerCase()}`, `${e.item.title} · ${BY}`]) };
    case 'remove':
      return { doc: items(e.section, (l) => l.filter((i) => i.id !== e.itemId), [`Deleted from ${p.label.replace(/^Delete from /, '').toLowerCase()}`, `${p.before} · ${BY}`]) };
    case 'tick':
      return { doc: items(e.section, (l) => l.map((i) => (i.id === e.itemId ? { ...i, done: e.done } : i)), [e.done ? 'Ticked off' : 'Unticked', `${p.before} · ${BY}`]) };
    case 'status':
      return { ...(tp ? { tp: { status: e.value as Touchpoint['status'] } } : { eoc: { status: e.value as EOC['status'] } }), doc: (d) => touch(d, 'details', [`Status: ${p.after}`, `${name} · ${BY}`]) };
    case 'rename':
      return { ...(tp ? { tp: { title: e.value } } : { eoc: { title: e.value } }), doc: (d) => touch(d, 'details', ['Renamed', `${p.before} → ${e.value} · ${BY}`]) };
    case 'detail':
      return { ...(tp ? { tp: { detail: e.value } } : { eoc: { summary: e.value } }), doc: (d) => touch(d, p.section, [tp ? 'Edited detail' : 'Edited summary', `${name} · ${BY}`]) };
    case 'when':
      return { tp: { when: e.value, status: tp?.status === 'done' ? 'done' : 'scheduled' }, doc: (d) => touch(d, 'details', ['Rescheduled', `${e.value} · ${BY}`]) };
    case 'sticky':
      return { doc: (d) => touch({ ...d, sticky: e.value }, p.section, ['Edited sticky note', `${e.value || 'Removed'} · ${BY}`]) };
    case 'contact':
      return {
        patient: (pt) => ({ profile: { ...pt.profile, [e.field]: e.field === 'reminders' ? e.value === 'On' : e.field === 'interpreter' || e.field === 'preferred' ? e.value || undefined : e.value } }),
        doc: (d) =>
          touch(
            e.field === 'address' && d.sections.addresses
              ? { ...d, sections: { ...d.sections, addresses: { ...d.sections.addresses, items: d.sections.addresses.items.map((i) => (i.title === 'Home' ? { ...i, detail: e.value } : i)) } } }
              : d,
            p.section, ['Edited contact details', `${p.label.replace(/^Change /, '')}: ${e.value} · ${BY}`]) };
    case 'addTp':
      return { eoc: { touchpoints: [...(eoc?.touchpoints ?? []), e.tp] }, doc: (d) => touch(d, 'touchpoints', ['Added touchpoint', `${e.tp.title} · ${BY}`]) };
    case 'age':
      return { patient: (pt) => ({ age: e.age, profile: { ...pt.profile, dob: e.dob } }), doc: (d) => touch(d, p.section, [p.label, `${p.after} · ${BY}`]) };
    case 'deleteEoc': {
      const gone = patient.eocs.find((x) => x.id === e.eocId);
      const inside = record.kind !== 'patient' && record.eocId === e.eocId;
      return {
        patient: (pt) => ({ eocs: pt.eocs.filter((x) => x.id !== e.eocId) }),
        doc: record.kind === 'patient' ? (d) => touch(d, 'eocs', ['Deleted episode of care', `${gone?.title ?? ''} · ${BY}`]) : undefined,
        close: inside,
      };
    }
    case 'deleteTp':
      return { eoc: { touchpoints: (eoc?.touchpoints ?? []).filter((x) => x.id !== tp?.id) }, close: true };
  }
}

/** Things to try on this record. */
export function recordSuggestions(ctx: RecordContext, only?: string[]): string[] {
  const { patient, record, doc } = ctx;
  const first = patient.name.split(' ')[0];
  const eoc = record.kind === 'patient' ? null : patient.eocs.find((e) => e.id === record.eocId) ?? null;
  const tp = record.kind === 'tp' ? eoc?.touchpoints.find((x) => x.id === record.tpId) ?? null : null;
  const out: string[] = [];
  if (only && record.kind === 'patient') {
    const has = (id: string) => only.includes(id);
    if (has('contact')) {
      const pr = patient.profile;
      out.push('Change phone to 0412 000 111');
      out.push(pr.preferred === 'SMS' ? 'Prefers a phone call' : 'Prefers SMS');
      out.push(pr.reminders ? 'Turn off SMS reminders' : 'Turn on SMS reminders');
      out.push(pr.interpreter ? 'No interpreter needed' : 'Needs a Mandarin interpreter');
    }
    if (has('notes')) {
      out.push(`Add a note: ${first} prefers morning calls`);
      const note = doc.sections.notes?.items[0];
      if (note) out.push(`Delete the note ${note.title.toLowerCase()}`);
    }
    if (has('covers')) out.push('Add a cover: Bupa Silver, No. 4410 2291');
    if (has('contacts')) out.push('Add a contact: Tom Mitchell, son, 0412 333 444', 'Change address to 4 Ocean St, Bondi NSW 2026');
    if (has('scripts') && ctx.prescribe) out.push('Add a script: Paracetamol 1 g, as needed');
    if (has('billing')) out.push('What’s outstanding?');
    out.push('What needs me here?');
    return [...new Set(out)].slice(0, 4);
  }
  const open = (id: string) => doc.sections[id]?.items.find((i) => !i.done);
  if (tp) {
    if (tp.status !== 'done') out.push('Mark this as done');
    const todo = open('actions');
    if (todo) out.push(`Tick off ${todo.title.toLowerCase()}`);
    out.push(`Add a note: discussed with ${first}`);
    out.push('Add a follow-up: repeat in 2 weeks');
  } else if (eoc) {
    out.push(`Book a review for ${eoc.title.toLowerCase()}`);
    const goal = open('plan');
    if (goal) out.push(`Tick off ${goal.title.toLowerCase()}`);
    out.push('Add a note: plan discussed with the family');
    if (eoc.status === 'active') out.push('Close this episode');
  } else {
    out.push(`Add a note: ${first} prefers morning calls`);
    out.push('Change phone to 0412 000 111');
    const note = doc.sections.notes?.items[0];
    if (note) out.push(`Delete the note ${note.title.toLowerCase()}`);
  }
  return out.slice(0, 4);
}
