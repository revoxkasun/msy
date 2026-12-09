/**
 * The record page: an Episode of Care or a touchpoint opened for editing.
 * Its content is split into section cards, laid out in columns on a canvas.
 * All content is fictional demo data.
 */
import { money, SPECIALTY_LABEL, type EOC, type Patient, type Specialty, type Touchpoint } from './data';

export type Tone = 'blue' | 'green' | 'red' | 'grey' | 'amber';

export interface ListItem {
  id: string;
  title: string;
  detail: string;
  date: string;
  tag?: string;
  tone?: Tone;
  /** Checklist items only. */
  done?: boolean;
  /** Invoices only, in dollars. */
  amount?: number;
  /** Rows that open a record. */
  open?: RecordRef;
}

export type SectionKind =
  /** The record's own fields; Edit changes the record on the patient canvas too. */
  | 'details'
  /** Counts, the summary and a sticky note. */
  | 'summary'
  /** A touchpoint's result, with values. */
  | 'findings'
  /** An episode's touchpoints; each opens. */
  | 'touchpoints'
  /** The episode a touchpoint belongs to. */
  | 'episode'
  | 'team'
  /** Items you can add to and delete from. */
  | 'list'
  | 'checklist'
  | 'log'
  /** Who the patient is: name, birth, MRN, language and GP. */
  | 'person'
  /** How to reach them: phone, email, next of kin, address. */
  | 'contact'
  /** Counts, money and invoices. */
  | 'billing'
  /** Every episode of care, each with its touchpoints. */
  | 'eocs';

export interface Section {
  id: string;
  title: string;
  kind: SectionKind;
  items: ListItem[];
  updatedAt: number;
}

export interface RecordDoc {
  key: string;
  sections: Record<string, Section>;
  /** Section ids per column, top to bottom. */
  columns: string[][];
  /** The layout it started with, for Tidy up. */
  initial: string[][];
  sticky: string;
}

export type RecordRef =
  /** The person: contact, covers, billing, notes and every episode. `focus` is the section to show first. */
  | { kind: 'patient'; focus?: string; add?: number }
  | { kind: 'eoc'; eocId: string }
  | { kind: 'tp'; eocId: string; tpId: string };

export const recordKey = (patientId: string, r: RecordRef) =>
  r.kind === 'patient' ? `${patientId}/profile` : r.kind === 'eoc' ? `${patientId}/${r.eocId}` : `${patientId}/${r.eocId}/${r.tpId}`;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

let uid = 0;
export const newId = () => `i${++uid}`;

const item = (title: string, detail: string, date: string, tag?: string, tone?: Tone, done?: boolean): ListItem => ({ id: newId(), title, detail, date, tag, tone, done });

/* ---------------- episode content by specialty ---------------- */

const PLAN: Record<Specialty, ListItem[]> = {
  acute: [
    item('Repeat troponin at 12 hours', 'Escalate to cardiology if still rising', 'Today', 'Clinical', 'blue'),
    item('Continuous ECG monitoring', 'Telemetry bed, alert on ST changes', '1 Dec', 'Nursing', 'grey', true),
    item('Echo before discharge', 'Check left ventricle function', 'Tomorrow', 'Imaging', 'blue'),
  ],
  endocrinology: [
    item('HbA1c below 7% in 3 months', 'Recheck in March', 'Mar 2027', 'Goal', 'green'),
    item('Tolerates Metformin 1 g', 'Ask about stomach upset at review', '12 Dec', 'Clinical', 'blue'),
    item('Annual foot and eye checks', 'Both done this year', 'Aug', 'Screening', 'grey', true),
  ],
  cardiology: [
    item('Home BP below 135/85', 'Twice-daily readings for a week each month', 'Ongoing', 'Goal', 'green'),
    item('Kidney function yearly', 'On an ACE inhibitor', '15 Nov', 'Lab', 'grey', true),
  ],
  orthopaedics: [
    item('Walk unaided', 'Physio twice a week', 'Week 6', 'Goal', 'green', true),
    item('Knee flexion 110°', 'Reached at 6 weeks', 'Mar 2025', 'Physio', 'grey', true),
  ],
  respiratory: [
    item('Wean oxygen to room air', 'Target SpO₂ 88–92%', 'This week', 'Goal', 'green'),
    item('Inhaler technique check', 'Before discharge', 'Discharge', 'Nursing', 'blue'),
    item('Pulmonary rehab referral', 'Community team', 'After discharge', 'Referral', 'grey'),
  ],
};

const MEDS: Record<Specialty, ListItem[]> = {
  acute: [
    item('Aspirin 75 mg', 'Once daily, oral', '1 Dec', 'Active', 'green'),
    item('Enoxaparin 40 mg', 'Once daily, subcutaneous', '1 Dec', 'Active', 'green'),
  ],
  endocrinology: [
    item('Metformin 1 g', 'Twice daily with meals', '28 Nov', 'Changed', 'amber'),
    item('Atorvastatin 20 mg', 'At night', 'Mar 2024', 'Repeat', 'blue'),
  ],
  cardiology: [item('Lisinopril 10 mg', 'Once daily', 'Jun 2022', 'Repeat', 'blue')],
  orthopaedics: [item('Paracetamol 1 g', 'Up to four times daily, as needed', 'Feb 2025', 'Stopped', 'grey')],
  respiratory: [
    item('Prednisolone 30 mg', 'Once daily for 5 days', '29 Nov', 'Course', 'amber'),
    item('Tiotropium inhaler', 'Once daily', '2023', 'Repeat', 'blue'),
  ],
};

const NOTES: Record<Specialty, ListItem[]> = {
  acute: [item('Pain settled overnight', 'No chest pain since 02:00; resting comfortably', '2 Dec', 'Nursing', 'blue')],
  endocrinology: [item('Diet discussed', 'Keen to try the low-GI plan; daughter cooks most meals', '28 Nov', 'Clinical', 'blue')],
  cardiology: [item('Prefers morning appointments', 'Works afternoons', 'Jun 2024', 'Admin', 'grey')],
  orthopaedics: [item('Discharge summary sent', 'Copied to the GP', 'Feb 2025', 'Comms', 'blue')],
  respiratory: [item('Smoking cessation offered', 'Accepted a referral', '30 Nov', 'Clinical', 'blue')],
};

const clone = (items: ListItem[]) => items.map((i) => ({ ...i, id: newId() }));

/* ---------------- touchpoint content ---------------- */

/** Values shown with a lab result. */
const VALUES: Record<string, [string, string][]> = {
  'Troponin (repeat)': [
    ['Result', '38 ng/L'],
    ['At 6 hours', '22 ng/L'],
    ['Normal', 'Below 14 ng/L'],
  ],
  HbA1c: [
    ['Result', '8.1%'],
    ['August', '7.6%'],
    ['Target', 'Below 7%'],
  ],
  'Kidney function': [
    ['eGFR', '74'],
    ['Potassium', '4.3 mmol/L'],
    ['Creatinine', '82 µmol/L'],
  ],
  'Blood gas': [
    ['pCO₂', '6.9 kPa'],
    ['pH', '7.37'],
    ['pO₂', '8.4 kPa'],
  ],
  Haemoglobin: [
    ['Result', '98 g/L'],
    ['Before surgery', '121 g/L'],
    ['Normal', '115–165 g/L'],
  ],
};

export const touchpointValues = (tp: Touchpoint) => VALUES[tp.title] ?? [];

function followUps(tp: Touchpoint): ListItem[] {
  if (tp.status === 'review') return [item('Review the result', `Sign off the ${tp.title} result`, 'Today', 'Needs you', 'red'), item('Tell the patient', 'Phone or at the next visit', 'This week', 'Comms', 'blue')];
  if (tp.status === 'scheduled') return [item('Send a reminder', 'SMS the day before', 'Day before', 'Reception', 'blue'), item('Confirm transport', 'Ask at the reminder call', 'Day before', 'Admin', 'grey')];
  return [item('File to the record', 'Done automatically', tp.when, 'Admin', 'grey', true)];
}

function attachments(tp: Touchpoint): ListItem[] {
  const files: Partial<Record<Touchpoint['kind'], ListItem[]>> = {
    lab: [item(`${tp.title} report.pdf`, 'From the hospital lab', tp.when, 'PDF', 'grey')],
    imaging: [item(`${tp.title} images`, '2 images, with report', tp.when, 'DICOM', 'grey')],
    procedure: [item('Consent form.pdf', 'Signed by the patient', tp.when, 'PDF', 'grey')],
    message: [item('Meal plan.pdf', 'Sent to the patient app', tp.when, 'PDF', 'grey')],
  };
  return files[tp.kind] ?? [];
}

/* ---------------- building a record ---------------- */

const section = (id: string, title: string, kind: SectionKind, items: ListItem[], ago: number, now: number): Section => ({ id, title, kind, items, updatedAt: now - ago });

/** An episode just added on the canvas: its cards start empty. */
export const isNewEoc = (eoc: EOC) => eoc.id.startsWith('e-new-') || eoc.id.startsWith('e-cara-');

export function eocDoc(patient: Patient, eoc: EOC, now = Date.now()): RecordDoc {
  const fresh = isNewEoc(eoc);
  const ago = (ms: number) => (fresh ? 0 : ms);
  const sections = [
    section('details', 'Episode', 'details', [], ago(2 * DAY), now),
    section('team', 'Care team', 'team', [], ago(7 * DAY), now),
    section('summary', 'Summary', 'summary', [], ago(5 * MIN), now),
    section('touchpoints', 'Touchpoints', 'touchpoints', [], ago(2 * DAY), now),
    section('log', 'Activity log', 'log', fresh ? [item('Opened this episode', eoc.id.startsWith('e-cara-') ? 'Drafted by Cara, Care Minion' : 'From the patient canvas', 'Just now')] : eoc.touchpoints.map((t) => item(`Recorded ${t.title}`, `${eoc.title} · by ${t.by.short}`, t.when)), 0, now),
    section('plan', 'Care plan', 'checklist', fresh ? [] : clone(PLAN[eoc.specialty]), ago(3 * DAY), now),
    section('meds', 'Medications', 'list', fresh ? [] : clone(MEDS[eoc.specialty]), ago(14 * DAY), now),
    section('notes', 'Notes', 'list', fresh ? [] : clone(NOTES[eoc.specialty]), ago(DAY), now),
  ];
  const columns = [['details', 'team'], ['summary', 'touchpoints', 'log'], ['plan', 'meds', 'notes']];
  return {
    key: `${patient.id}/${eoc.id}`,
    sections: Object.fromEntries(sections.map((s) => [s.id, s])),
    columns,
    initial: columns.map((c) => [...c]),
    sticky: patient.allergies.length ? `${patient.allergies.join(', ')} allergy` : '',
  };
}

export function tpDoc(patient: Patient, eoc: EOC, tp: Touchpoint, now = Date.now()): RecordDoc {
  const sections = [
    section('details', 'Touchpoint', 'details', [], 2 * DAY, now),
    section('episode', 'Episode of care', 'episode', [], 2 * DAY, now),
    section('findings', tp.kind === 'lab' ? 'Result' : 'Findings', 'findings', [], 3 * HOUR, now),
    section('log', 'Activity log', 'log', [item(`Recorded ${tp.title}`, `by ${tp.by.name}`, tp.when)], 0, now),
    section('actions', 'Follow-ups', 'checklist', followUps(tp), DAY, now),
    section('notes', 'Notes', 'list', [], DAY, now),
    section('files', 'Attachments', 'list', attachments(tp), 3 * DAY, now),
  ];
  const columns = [['details', 'episode'], ['findings', 'log'], ['actions', 'notes', 'files']];
  return {
    key: `${patient.id}/${eoc.id}/${tp.id}`,
    sections: Object.fromEntries(sections.map((s) => [s.id, s])),
    columns,
    initial: columns.map((c) => [...c]),
    sticky: patient.allergies.length ? `${patient.allergies.join(', ')} allergy` : '',
  };
}

/* ---------------- the patient's own record ---------------- */

const plain = (s: string) => s.replace(/==/g, '');
const TP_TONE: Record<Touchpoint['status'], [string, Tone]> = { done: ['Done', 'green'], scheduled: ['Scheduled', 'blue'], review: ['Review', 'red'] };
const INVOICE_TONE = { paid: ['Paid', 'green'], due: ['Due', 'amber'], overdue: ['Overdue', 'red'] } as const;

/** The patient's record page: everything about the person, beyond any one episode. */
export function patientDoc(patient: Patient, now = Date.now()): RecordDoc {
  const p = patient.profile;
  const touchpoints = patient.eocs.flatMap((e) => e.touchpoints.map((t) => ({ e, t })));
  const pick = (kinds: Touchpoint['kind'][]) =>
    touchpoints
      .filter(({ t }) => kinds.includes(t.kind))
      .map(({ e, t }) => ({ ...item(t.title, plain(t.detail), t.when, ...TP_TONE[t.status]), open: { kind: 'tp', eocId: e.id, tpId: t.id } as RecordRef }));
  const active = patient.eocs.filter((e) => e.status === 'active' && !isNewEoc(e));
  const scripts = [
    ...active.flatMap((e) => MEDS[e.specialty].filter((m) => m.tag !== 'Stopped').map((m) => item(m.title, m.detail, m.date, 'Active', 'green'))),
    ...patient.eocs.filter((e) => e.status === 'closed' && !isNewEoc(e)).flatMap((e) => MEDS[e.specialty].map((m) => item(m.title, m.detail, m.date, 'Ended', 'grey'))),
  ];
  const sections = [
    section('person', 'Patient details', 'person', [], 30 * DAY, now),
    section('contact', 'Contact', 'contact', [], 30 * DAY, now),
    section('addresses', 'Addresses', 'list', [item('Home', p.address, '', 'Primary', 'blue'), ...(p.postal ? [item('Postal', p.postal, '', 'Postal', 'grey')] : [])].filter((a) => a.detail), 30 * DAY, now),
    section('contacts', 'Additional contacts', 'list', p.contacts.map((c) => item(c.name, `${c.relation} · ${c.phone}`, c.relation, c.kin ? 'Next of kin' : undefined, 'blue')), 14 * DAY, now),
    section('covers', 'Covers', 'list', p.covers.map((c) => item(c.name, `No. ${c.number}`, `Expires ${c.expires}`, c.active ? 'Active' : 'Expired', c.active ? 'green' : 'grey')), 60 * DAY, now),
    section('billing', 'Summary & billing', 'billing', p.invoices.map((i) => ({ ...item(i.title, money(i.amount), i.date, ...INVOICE_TONE[i.status]), amount: i.amount })), DAY, now),
    section('eocs', 'Episodes of care', 'eocs', [], 5 * MIN, now),
    section('log', 'Activity log', 'log', touchpoints.slice(0, 6).map(({ e, t }) => item(`Recorded ${t.title}`, `${e.title} · by ${t.by.short}`, t.when)), 0, now),
    section('notes', 'Notes', 'list', p.notes.map((n) => item(n.title, `${n.detail} · ${n.by.short}`, n.date, 'Note', 'blue')), DAY, now),
    section('scripts', 'Scripts', 'list', scripts, 7 * DAY, now),
    section('results', 'Results', 'list', pick(['lab', 'imaging']), 3 * HOUR, now),
    section('comms', 'Comms', 'list', [...pick(['call', 'message']), ...(p.phone ? [item('Appointment reminders', `SMS to ${p.phone}`, 'On', 'SMS', 'grey')] : [])], 2 * DAY, now),
  ];
  const columns = [['person', 'contact', 'addresses', 'contacts', 'covers'], ['billing', 'eocs', 'log'], ['notes', 'scripts', 'results', 'comms']];
  return {
    key: `${patient.id}/profile`,
    sections: Object.fromEntries(sections.map((s) => [s.id, s])),
    columns,
    initial: columns.map((c) => [...c]),
    sticky: patient.allergies.length ? `${patient.allergies.join(', ')} allergy` : '',
  };
}

/** Billed and outstanding, from a billing section's invoices. */
export function totals(items: ListItem[]) {
  const sum = (xs: ListItem[]) => xs.reduce((n, i) => n + (i.amount ?? 0), 0);
  return { billed: sum(items), outstanding: sum(items.filter((i) => i.tag !== 'Paid')) };
}

export const eocSubtitle = (e: EOC) => `${SPECIALTY_LABEL[e.specialty]} · ${e.lead.name}`;

export function updatedLabel(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'Updated just now';
  const m = Math.round(s / 60);
  if (m < 60) return `Updated ${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `Updated ${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `Updated ${d} day${d === 1 ? '' : 's'} ago`;
  const w = Math.round(d / 7);
  return `Updated ${w} week${w === 1 ? '' : 's'} ago`;
}

/** Today's date as the cards show it, e.g. "4 Dec". */
export const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Edits to a section: stamp it and add a line to the activity log. */
export function touch(d: RecordDoc, id: string, log?: [string, string]): RecordDoc {
  // A card the record doesn't have: only the log changes.
  const sections = d.sections[id] ? { ...d.sections, [id]: { ...d.sections[id], updatedAt: Date.now() } } : { ...d.sections };
  if (log && sections.log) {
    sections.log = { ...sections.log, updatedAt: Date.now(), items: [{ id: newId(), title: log[0], detail: log[1], date: 'Just now' }, ...sections.log.items] };
  }
  return { ...d, sections };
}
