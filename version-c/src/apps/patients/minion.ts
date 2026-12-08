/**
 * Cara, the Care Minion: reading a request, choosing the episode of care it is
 * about, and drafting the touchpoint. Rules only; the demo has no model.
 */
import { needsYou, PEOPLE, SPECIALTY_LABEL, type EOC, type Patient, type Specialty, type Touchpoint, type TouchpointKind } from './data';

/** A touchpoint Cara has drafted, waiting for you to add it. */
export interface Draft {
  eocId: string;
  tp: Touchpoint;
}

const ACTION = /\b(create|add|book|schedule|arrange|log|order|request|set ?up|make|new|touch ?point|follow[- ]?up|remind|call|phone|ring|message|text|send)\b/i;

/** Asking Cara to make something, rather than asking a question. */
export const wantsTouchpoint = (text: string) => ACTION.test(text) && !/^\s*(what|which|who|why|how|is|are|does|do|did|when)\b/i.test(text);

const KEYWORDS: Record<Specialty, string[]> = {
  acute: ['chest', 'pain', 'troponin', 'admission', 'echo', 'ecg', 'heart attack'],
  endocrinology: ['diabetes', 'diabetic', 'hba1c', 'sugar', 'glucose', 'metformin', 'diet'],
  cardiology: ['blood pressure', 'bp', 'hypertension', 'lisinopril', 'kidney', 'egfr'],
  orthopaedics: ['knee', 'hip', 'physio', 'fracture', 'rehab', 'haemoglobin', 'hemoglobin', 'wound', 'frame'],
  respiratory: ['copd', 'oxygen', 'breath', 'breathing', 'breathless', 'breathlessness', 'asthma', 'cough', 'wheeze', 'inhaler', 'blood gas', 'lung', 'spo2', 'prednisolone'],
};

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !['with', 'from', 'about', 'review', 'repeat', 'result'].includes(w));

/** The episode a request is about: the best keyword match, else the one that needs you, else the first active one. */
export function pickEoc(p: Patient, text: string): EOC | null {
  const t = ` ${text.toLowerCase()} `;
  let best: EOC | null = null;
  let score = 0;
  for (const e of p.eocs) {
    const terms = [...KEYWORDS[e.specialty], ...words(e.title), ...e.touchpoints.flatMap((tp) => words(tp.title))];
    const s = new Set(terms.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t))).size + (e.status === 'active' ? 0.1 : 0);
    if (s > score) {
      score = s;
      best = e;
    }
  }
  if (best && score >= 1) return best;
  return p.eocs.find((e) => e.status === 'active' && needsYou(e) > 0) ?? p.eocs.find((e) => e.status === 'active') ?? p.eocs[0] ?? null;
}

export function pickKind(text: string): TouchpointKind {
  const t = text.toLowerCase();
  if (/\b(call|phone|ring)\b/.test(t)) return 'call';
  if (/\b(message|sms|text|send)\b/.test(t)) return 'message';
  if (/\b(x-?ray|scan|echo|imaging|ultrasound|ct|mri)\b/.test(t)) return 'imaging';
  if (/\b(medication|dose|prescri\w*|script|tablets?)\b/.test(t)) return 'medication';
  if (/\b(test|lab|bloods?(?! pressure)|repeat|hba1c|troponin|kidney function|blood gas|haemoglobin)\b/.test(t)) return 'lab';
  return 'visit';
}

function pickWhen(text: string, kind: TouchpointKind) {
  const t = text.toLowerCase();
  if (/\btoday\b/.test(t)) return 'Today · 16:00';
  if (/\btomorrow\b/.test(t)) return 'Tomorrow · 10:00';
  if (/\bnext week\b/.test(t)) return 'Next week';
  if (/\b(\d+) weeks?\b/.test(t)) return `In ${t.match(/\b(\d+) weeks?\b/)![1]} weeks`;
  return { call: 'Tomorrow · 10:00', message: 'Today · 16:00', lab: 'Tomorrow · 08:00', imaging: 'This week', medication: 'Tomorrow · 09:00', visit: 'Next week', procedure: 'Next week' }[kind];
}

let n = 0;

/** The touchpoint Cara drafts for a request in an episode. */
export function draftTouchpoint(p: Patient, eoc: EOC, text: string): Touchpoint {
  const first = p.name.split(' ')[0];
  const kind = pickKind(text);
  const review = eoc.touchpoints.find((t) => t.status === 'review');
  const lab = [...eoc.touchpoints].reverse().find((t) => t.kind === 'lab');
  const labName = (lab?.title ?? 'blood test').replace(/\s*\(repeat\)/i, '');
  const topic = review ? `${review.title.replace(/\s*\(repeat\)/i, '')}${review.kind === 'lab' ? ' result' : ''}` : eoc.title.toLowerCase();
  const content: Record<TouchpointKind, [string, string]> = {
    call: ['Follow-up call', `Call ${first} about the ==${topic}==`],
    message: ['Message to patient', `Update ${first} on the ==${topic}==`],
    lab: [`Repeat ${labName}`, `Recheck ==${labName}== and compare with the last result`],
    imaging: ['Imaging request', `Imaging for ==${eoc.title.toLowerCase()}==`],
    medication: ['Medication review', `Check the dose and ==side effects== with ${first}`],
    visit: ['Follow-up appointment', `Review the ==${topic}== with ${first}`],
    procedure: ['Procedure', `Booked for ${eoc.title.toLowerCase()}`],
  };
  const [title, detail] = content[kind];
  return { id: `t-cara-${++n}`, kind, title, detail, status: 'scheduled', when: pickWhen(text, kind), by: eoc.lead };
}

/** One line for each episode, as Cara reads it. */
export function eocNote(e: EOC) {
  const waiting = needsYou(e);
  if (waiting) return `${waiting} needs review`;
  if (e.status === 'closed') return 'closed';
  const scheduled = e.touchpoints.filter((t) => t.status === 'scheduled').length;
  return scheduled ? `${scheduled} scheduled` : 'up to date';
}

/** Things to try, from the patient's own episodes. */
export function suggestions(p: Patient): string[] {
  const active = p.eocs.filter((e) => e.status === 'active').sort((a, b) => needsYou(b) - needsYou(a));
  const out: string[] = [];
  if (active[0]) out.push(`Book a follow-up for the ${active[0].title.toLowerCase()}`);
  const review = active.flatMap((e) => e.touchpoints.filter((t) => t.status === 'review'))[1] ?? active.flatMap((e) => e.touchpoints.filter((t) => t.status === 'review'))[0];
  if (review) out.push(`Call ${p.name.split(' ')[0]} about the ${review.title.replace(/\s*\(repeat\)/i, '')} result`);
  const lab = active.slice(1).flatMap((e) => e.touchpoints.filter((t) => t.kind === 'lab' && t.status === 'done'))[0];
  if (lab) out.push(`Order a repeat ${lab.title.replace(/\s*\(repeat\)/i, '')} test`);
  out.push('What needs me today?');
  return out.slice(0, 4);
}

/** The scan id that lights every episode of care at once, while Cara reads them together. */
export const EVERY_EOC = '*eocs';

/** Asking Cara to open a new episode of care, rather than add to one. */
export const wantsEpisode = (text: string) => /\b(episode|eoc|referral|refer)\b/i.test(text) && /\b(open|start|create|new|add|refer|referral)\b/i.test(text);

/** The specialty a request is about, from its words. */
export function pickSpecialty(text: string): Specialty | null {
  const t = ` ${text.toLowerCase()} `;
  let best: Specialty | null = null;
  let score = 0;
  for (const [sp, keys] of Object.entries(KEYWORDS) as [Specialty, string[]][]) {
    const s = keys.filter((k) => new RegExp(`\\b${k}\\b`).test(t)).length + (new RegExp(`\\b${sp.slice(0, 6)}`).test(t) ? 1 : 0);
    if (s > score) {
      score = s;
      best = sp;
    }
  }
  return best;
}

/** Who usually leads an episode in each area. */
const LEAD: Record<Specialty, keyof typeof PEOPLE> = { acute: 'nadia', cardiology: 'nadia', endocrinology: 'arjun', respiratory: 'james', orthopaedics: 'sofia' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The episode Cara drafts for a request, with a first visit booked. */
export function draftEpisode(p: Patient, text: string): EOC {
  const specialty = pickSpecialty(text) ?? 'acute';
  const lead = PEOPLE[LEAD[specialty]];
  // "…for her breathlessness, …" → "Breathlessness"
  const about = text.match(/\bfor (?:her |his |their |the |a |an )?([a-z][a-z0-9 -]{2,40}?)(?:[,.;]| and | with | to |$)/i)?.[1]?.trim();
  const title = about ? cap(about) : `${SPECIALTY_LABEL[specialty]} review`;
  const first = p.name.split(' ')[0];
  const id = `e-cara-${++n}`;
  return {
    id,
    title,
    specialty,
    lead,
    status: 'active',
    summary: `New referral: ==${title.toLowerCase()}==. ${first} to see ${lead.short}.`,
    since: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    touchpoints: [{ id: `${id}-t1`, kind: 'visit', title: 'First review', detail: `First ${SPECIALTY_LABEL[specialty].toLowerCase()} review for ==${title.toLowerCase()}==`, status: 'scheduled', when: pickWhen(text, 'visit'), by: lead }],
  };
}
