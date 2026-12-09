import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Highlighted, KIND_LABEL } from './Canvas';
import { money, SPECIALTY_LABEL, type EOC, type Patient } from './data';
import { IconArrow, IconCheck, IconChevron, IconClose, IconSend } from './icons';
import { draftEpisode, draftTouchpoint, eocNote, EVERY_EOC, pickEoc, suggestions, wantsEpisode, wantsTouchpoint, type Draft } from './minion';
import { totals, type RecordRef } from './records';
import { MinionOrb } from './MinionOrb';
import { planEdit, planPatient, recordSuggestions, recordTitle, type Proposal, type RecordContext } from './recordEdits';

/** A canned answer from what is on the canvas. */
function minionAnswer(p: Patient) {
  const first = p.name.split(' ')[0];
  const waiting = p.eocs.flatMap((e) => e.touchpoints.filter((t) => t.status === 'review').map((t) => `${t.title} (${e.title})`));
  if (!waiting.length) return `I checked ${first}’s episodes of care. Nothing needs you right now.`;
  return `I checked ${first}’s ${p.eocs.length} episodes of care. ${waiting.length === 1 ? 'One result needs' : `${waiting.length} results need`} you: ${waiting.join('; ')}.`;
}

/** A canned answer about the open record. */
function recordAnswer(r: CaraRecord) {
  const { patient, record, doc } = r.ctx;
  const title = recordTitle(r.ctx);
  const todo = Object.values(doc.sections)
    .filter((s) => s.kind === 'checklist')
    .flatMap((s) => s.items.filter((i) => !i.done).map((i) => i.title));
  if (record.kind === 'tp') {
    const eoc = patient.eocs.find((e) => e.id === record.eocId);
    const tp = eoc?.touchpoints.find((t) => t.id === record.tpId);
    const state = tp?.status === 'review' ? 'needs your review' : tp?.status === 'scheduled' ? `is scheduled for ${tp.when}` : 'is done';
    return `${title} ${state}.${todo.length ? ` Open follow-ups: ${todo.join('; ')}.` : ' No open follow-ups.'}`;
  }
  if (r.only?.includes('billing') && doc.sections.billing) {
    const t = totals(doc.sections.billing.items);
    const late = doc.sections.billing.items.filter((i) => i.tag === 'Overdue').map((i) => i.title);
    return `${money(t.billed)} billed, ${money(t.outstanding)} outstanding.${late.length ? ` Overdue: ${late.join('; ')}.` : ''}`;
  }
  if (record.kind === 'eoc') return `${title}: ${todo.length ? `${todo.length} open in the care plan: ${todo.join('; ')}.` : 'nothing open in the care plan.'}`;
  return minionAnswer(patient);
}

interface Step {
  text: string;
  done: boolean;
}

type Message =
  | { id: number; from: 'me'; kind: 'me'; text: string }
  | { id: number; from: 'minion'; kind: 'text'; text: string; done?: boolean }
  | { id: number; from: 'minion'; kind: 'scan'; steps: Step[]; finished: boolean; summary?: string; open?: boolean }
  | { id: number; from: 'minion'; kind: 'draft'; draft: Draft; eocTitle: string; state: 'pending' | 'added' | 'cancelled' }
  | { id: number; from: 'minion'; kind: 'episode'; eoc: EOC; state: 'pending' | 'added' | 'cancelled' }
  | { id: number; from: 'minion'; kind: 'change'; proposal: Proposal; where: string; key: string; state: 'pending' | 'applied' | 'cancelled' };

/** A message before it has an id. */
type NewMessage = Message extends infer M ? (M extends Message ? Omit<M, 'id'> : never) : never;

/** What Cara does on the canvas while she works. */
export interface CaraCanvas {
  /** Glow on the card Cara is reading: 'summary', an episode id, or null. */
  scan: (id: string | null) => void;
  /** Show an episode's touchpoints, or none. */
  select: (eocId: string | null) => void;
  /** The draft card, glowing at the end of the episode's touchpoints. */
  ghost: (d: Draft | null) => void;
  /** Cara is generating: the line she travels animates; it stops when she's done. */
  working: (on: boolean) => void;
  /** Cara's draft episode, glowing at the top of the episodes, or none. */
  ghostEoc: (e: EOC | null) => void;
  /** Add the draft episode as a real one. */
  addEoc: (e: EOC) => void;
  /** Add the draft as a real touchpoint. */
  add: (d: Draft) => void;
  open: (r: RecordRef) => void;
}

/** The record open in its layer, which Cara can change for you. */
export interface CaraRecord {
  key: string;
  /** What she's on, when it's part of a record ("Charlotte’s contact"). */
  title?: string;
  /** The cards on show, when only some are (the drawer). */
  only?: string[];
  ctx: RecordContext;
  readOnly: boolean;
  /** Glow on the card Cara is working on, or none. */
  focus: (section: string | null) => void;
  /** Make the change. */
  apply: (p: Proposal) => void;
}

/** The chat panel's width, and its gap from the window. */
export const PANEL_W = 340;
const PANEL_GAP = 12;
/** Tests run Cara at a quarter of the speed people see. */
const PACE = (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test' ? 0.25 : 1;
/** Time Cara spends on each card she reads: the orb travels to it, then it glows. */
export const SCAN_MS = 1100 * PACE;
/** Time she spends writing the draft. */
const DRAFT_MS = 1900 * PACE;
/** Reading every episode at once: orbs travel every line together, then the cards glow while she reads. */
const READ_ALL_MS = 1900 * PACE;

interface Props {
  /** Closing: the panel slides away before it goes. */
  leaving?: boolean;
  patient: Patient | null;
  /** Shared cards are read-only: Cara won't add to them. */
  readOnly: boolean;
  canvas: CaraCanvas;
  onClose: () => void;
  shell: React.RefObject<HTMLDivElement>;
  /** How much of the window the panel covers, when the screen has no room beside it. */
  onCover: (px: number) => void;
  /** An episode, touchpoint or the person's record, open in its layer. */
  record?: CaraRecord | null;
  /** On the canvas: the person's record, for changes to the patient (mobile, age, deleting an episode). */
  person?: CaraRecord | null;
}

/**
 * Cara slides out from behind the window's right edge, full height. Near the
 * screen edge it stays on screen and sits over the window instead.
 *
 * Ask her to book, call, order or log something and she reads the person
 * summary and each episode of care in turn (they glow on the canvas), picks
 * the episode it belongs to, and drafts the touchpoint there as a glowing
 * card. Add it from the chat, or cancel.
 */
export function MinionPanel({ patient, readOnly, canvas, onClose, shell, onCover, record = null, person = null, leaving = false }: Props) {
  const [left, setLeft] = useState<number | null>(null);
  useLayoutEffect(() => {
    const r = shell.current?.getBoundingClientRect();
    const width = r?.width ?? 0;
    const room = window.innerWidth - (r?.right ?? 0);
    // Beside the window when it fits, else as far right as the screen allows.
    const next = room >= PANEL_W + PANEL_GAP * 2 ? width + PANEL_GAP : Math.max(0, width - (PANEL_W + PANEL_GAP - room));
    if (next !== left) setLeft(next);
    onCover(next < width ? width - next : 0);
  });
  const over = left !== null && left < (shell.current?.getBoundingClientRect().width ?? 0);

  const first = patient?.name.split(' ')[0];
  const onRecord = (r: CaraRecord) =>
    r.readOnly
      ? `I’m looking at ${r.title ?? recordTitle(r.ctx)} with you. It’s shared with you, so I can read it but not change it.`
      : `I’m on ${r.title ?? recordTitle(r.ctx)} with you. Ask me to add, change, tick off or delete anything here. I’ll show you the change before I make it.`;
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      from: 'minion',
      kind: 'text',
      text: record
        ? `Hi, I’m Cara. ${onRecord(record)}`
        : first
        ? `Hi, I’m Cara. I can read ${first}’s episodes of care, open new ones and add touchpoints for you. Try one of these, or ask me in your own words.`
        : 'Hi, I’m Cara, the Care Minion. Open a patient and I’ll help with it.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  // Suggestions already asked drop out of the chips.
  const [asked, setAsked] = useState<string[]>([]);
  const timers = useRef<number[]>([]);
  const nextId = useRef(1);
  const list = useRef<HTMLOListElement>(null);
  const canvasRef = useRef(canvas);
  canvasRef.current = canvas;
  const recordRef = useRef(record);
  recordRef.current = record;
  const personRef = useRef(person);
  personRef.current = person;

  // Leaving mid-flow: stop, and take the glow and the draft off the canvas.
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      canvasRef.current.scan(null);
      canvasRef.current.ghost(null);
      canvasRef.current.ghostEoc(null);
      canvasRef.current.working(false);
      recordRef.current?.focus(null);
    },
    [],
  );

  // Another record opens, or the layer closes: Cara says where she is, and drops any change she was proposing.
  const shownKey = useRef(record?.key ?? null);
  useEffect(() => {
    const key = record?.key ?? null;
    if (key === shownKey.current) return;
    shownKey.current = key;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setBusy(false);
    setMessages((ms) => ms.map((m) => (m.kind === 'change' && m.state === 'pending' ? { ...m, state: 'cancelled' } : m.kind === 'scan' && !m.finished ? { ...m, finished: true, summary: 'Stopped', steps: m.steps.filter((x) => x.done) } : m)));
    if (record) say(onRecord(record));
  }, [record?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = list.current;
    if (el && typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const push = (m: NewMessage) => {
    const id = nextId.current++;
    setMessages((ms) => [...ms, { ...m, id } as Message]);
    return id;
  };
  const patch = (id: number, fn: (m: Message) => Message) => setMessages((ms) => ms.map((m) => (m.id === id ? fn(m) : m)));
  const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const say = (text: string, done?: boolean) => push({ from: 'minion', kind: 'text', text, done });

  const createFlow = (p: Patient, text: string) => {
    const eoc = pickEoc(p, text);
    if (!eoc) return say(`${p.name.split(' ')[0]} has no episodes of care yet, so there is nowhere to add a touchpoint. Open one from a referral first.`);
    const draft: Draft = { eocId: eoc.id, tp: draftTouchpoint(p, eoc, text) };
    setBusy(true);
    canvasRef.current.working(true);
    canvasRef.current.select(null);
    canvasRef.current.ghost(null);
    const scan = push({ from: 'minion', kind: 'scan', steps: [], finished: false });
    const step = (s: string) => patch(scan, (m) => (m.kind === 'scan' ? ({ ...m, steps: [...m.steps.map((x) => ({ ...x, done: true })), { text: s, done: false }] } as Message) : m));

    // The person first, then every episode of care at once: her orbs reach them together.
    const first = p.name.split(' ')[0];
    at(0, () => {
      canvasRef.current.scan('summary');
      step(`Reading ${first}’s summary`);
    });
    at(SCAN_MS, () => {
      canvasRef.current.scan(EVERY_EOC);
      step(`Reading ${p.eocs.length} episode${p.eocs.length === 1 ? '' : 's'} of care`);
      p.eocs.forEach((e) => step(`${e.title}: ${eocNote(e)}`));
    });
    const t = SCAN_MS + READ_ALL_MS;
    at(t, () => {
      canvasRef.current.scan(eoc.id);
      canvasRef.current.select(eoc.id);
      step(`Best fit: ${eoc.title}`);
    });
    at(t + SCAN_MS, () => {
      canvasRef.current.scan(null);
      canvasRef.current.ghost(draft);
      step(`Drafting a ${KIND_LABEL[draft.tp.kind].toLowerCase()}`);
    });
    at(t + SCAN_MS + DRAFT_MS, () => {
      const summary = `Read ${first}’s summary and ${p.eocs.length} episode${p.eocs.length === 1 ? '' : 's'} · best fit ${eoc.title}`;
      patch(scan, (m) => (m.kind === 'scan' ? { ...m, finished: true, summary, steps: m.steps.map((x) => ({ ...x, done: true })) } : m));
      push({ from: 'minion', kind: 'draft', draft, eocTitle: eoc.title, state: 'pending' });
      canvasRef.current.working(false);
      setBusy(false);
    });
  };

  // A new episode: read the person and every episode, see none covers it, then draft one.
  const episodeFlow = (p: Patient, text: string) => {
    const e = draftEpisode(p, text);
    const first = p.name.split(' ')[0];
    setBusy(true);
    canvasRef.current.working(true);
    canvasRef.current.select(null);
    canvasRef.current.ghost(null);
    canvasRef.current.ghostEoc(null);
    const scan = push({ from: 'minion', kind: 'scan', steps: [], finished: false });
    const step = (s: string) => patch(scan, (m) => (m.kind === 'scan' ? ({ ...m, steps: [...m.steps.map((x) => ({ ...x, done: true })), { text: s, done: false }] } as Message) : m));
    at(0, () => {
      canvasRef.current.scan('summary');
      step(`Reading ${first}’s summary`);
    });
    at(SCAN_MS, () => {
      canvasRef.current.scan(EVERY_EOC);
      step(`Checking ${p.eocs.length} episode${p.eocs.length === 1 ? '' : 's'} of care`);
    });
    const t = SCAN_MS + READ_ALL_MS;
    at(t, () => {
      canvasRef.current.scan(null);
      step(`None covers ${e.title.toLowerCase()}`);
    });
    at(t + SCAN_MS * 0.6, () => {
      canvasRef.current.ghostEoc(e);
      step(`Drafting a ${SPECIALTY_LABEL[e.specialty].toLowerCase()} episode, led by ${e.lead.short}`);
    });
    at(t + SCAN_MS * 0.6 + DRAFT_MS, () => {
      const summary = `Read ${first}’s ${p.eocs.length} episodes · drafted ${e.title}`;
      patch(scan, (m) => (m.kind === 'scan' ? { ...m, finished: true, summary, steps: m.steps.map((x) => ({ ...x, done: true })) } : m));
      push({ from: 'minion', kind: 'episode', eoc: e, state: 'pending' });
      canvasRef.current.working(false);
      setBusy(false);
    });
  };

  // On a record: read it, find the card, draft the change. Nothing changes until it's applied.
  const changeFlow = (r: CaraRecord, text: string, planned?: ReturnType<typeof planEdit>, onCanvasToo = false) => {
    const plan = planned !== undefined ? planned : planEdit(text, r.ctx);
    const title = recordTitle(r.ctx);
    if (!plan) {
      return at(400, () => say(recordAnswer(r), true));
    }
    if ('error' in plan) return at(300, () => say(plan.error));
    if (r.readOnly) return at(300, () => say(`${title} is shared with you, so I can’t change it. Ask the owner.`));
    const sec = r.ctx.doc.sections[plan.section];
    setBusy(true);
    const scan = push({ from: 'minion', kind: 'scan', steps: [], finished: false });
    const step = (s: string) => patch(scan, (m) => (m.kind === 'scan' ? ({ ...m, steps: [...m.steps.map((x) => ({ ...x, done: true })), { text: s, done: false }] } as Message) : m));
    at(0, () => step(`Reading ${title}`));
    at(SCAN_MS * 0.8, () => {
      if (onCanvasToo) canvasRef.current.scan(plan.glow ?? 'summary');
      else recordRef.current?.focus(plan.section);
      step(sec ? `Found the ${sec.title} card` : 'Found it');
    });
    at(SCAN_MS * 1.6, () => step(`Drafting: ${plan.label.toLowerCase()}`));
    at(SCAN_MS * 1.6 + DRAFT_MS * 0.6, () => {
      patch(scan, (m) => (m.kind === 'scan' ? { ...m, finished: true, summary: `Read ${title} · ${plan.label.toLowerCase()}`, steps: m.steps.map((x) => ({ ...x, done: true })) } : m));
      push({ from: 'minion', kind: 'change', proposal: plan, where: onCanvasToo ? (plan.edit.op === 'deleteEoc' ? 'Episodes' : first ?? title) : sec?.title ?? title, key: r.key, state: 'pending' });
      setBusy(false);
    });
  };

  const applyChange = (m: Extract<Message, { kind: 'change' }>) => {
    const r = [recordRef.current, personRef.current].find((x) => x?.key === m.key);
    if (!r) return;
    r.apply(m.proposal);
    r.focus(null);
    canvasRef.current.scan(null);
    patch(m.id, (x) => ({ ...x, state: 'applied' }) as Message);
  };
  const cancelChange = (m: Extract<Message, { kind: 'change' }>) => {
    recordRef.current?.focus(null);
    canvasRef.current.scan(null);
    patch(m.id, (x) => ({ ...x, state: 'cancelled' }) as Message);
    say('Okay, I left it as it was.');
  };

  const confirmEpisode = (m: Extract<Message, { kind: 'episode' }>) => {
    canvasRef.current.ghostEoc(null);
    canvasRef.current.addEoc(m.eoc);
    patch(m.id, (x) => ({ ...x, state: 'added' }) as Message);
  };
  const cancelEpisode = (m: Extract<Message, { kind: 'episode' }>) => {
    canvasRef.current.ghostEoc(null);
    patch(m.id, (x) => ({ ...x, state: 'cancelled' }) as Message);
    say('Okay, I didn’t open it.');
  };

  // Stop mid-flow: nothing is added, and the canvas goes back to how it was.
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    canvasRef.current.scan(null);
    canvasRef.current.ghost(null);
    canvasRef.current.ghostEoc(null);
    canvasRef.current.working(false);
    recordRef.current?.focus(null);
    setBusy(false);
    setMessages((ms) => ms.map((m) => (m.kind === 'scan' && !m.finished ? { ...m, finished: true, summary: 'Stopped', steps: m.steps.filter((x) => x.done) } : m)));
    say('Stopped. I didn’t add anything.');
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setInput('');
    setAsked((a) => [...a, text]);
    push({ from: 'me', kind: 'me', text });
    if (!patient) return at(300, () => say('Open a patient and I’ll look at it for you.'));
    if (record) return changeFlow(record, text);
    // On the canvas: the patient's mobile, age, or deleting an episode.
    if (person) {
      const plan = planPatient(text, person.ctx);
      if (plan) return changeFlow(person, text, plan, true);
    }
    if (wantsEpisode(text)) {
      if (readOnly) return at(300, () => say(`${patient.name} is shared with you, so I can’t open an episode. Ask the owner.`));
      return episodeFlow(patient, text);
    }
    if (wantsTouchpoint(text)) {
      if (readOnly) return at(300, () => say(`${patient.name} is shared with you, so I can’t add to it. Ask the owner to add the touchpoint.`));
      return createFlow(patient, text);
    }
    at(400, () => say(minionAnswer(patient), true));
  };

  const confirm = (m: Extract<Message, { kind: 'draft' }>) => {
    canvasRef.current.ghost(null);
    canvasRef.current.add(m.draft);
    patch(m.id, (x) => ({ ...x, state: 'added' }) as Message);
  };
  const cancel = (m: Extract<Message, { kind: 'draft' }>) => {
    canvasRef.current.ghost(null);
    patch(m.id, (x) => ({ ...x, state: 'cancelled' }) as Message);
    say('Okay, I didn’t add it.');
  };

  const pending = messages.some((m) => (m.kind === 'draft' || m.kind === 'episode' || m.kind === 'change') && m.state === 'pending');
  const showChips = patient && !busy && !pending;

  return (
    <div
      className={`pt-minion-panel${over ? ' is-over' : ''}${leaving ? ' is-leaving' : ''}`}
      aria-hidden={leaving || undefined}
      role="dialog"
      aria-label="Care Minion chat"
      style={{ left: left ?? '100%', width: PANEL_W }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header className="pt-minion-panel__header">
        <MinionOrb size={18} busy={busy} className={`pt-minion-panel__orb${busy ? ' is-busy' : ''}`} />
        <strong>Cara</strong>
        <span>{busy ? 'Working…' : 'Care Minion'}</span>
        <button type="button" className="pt-icon-btn" aria-label="Close chat" onClick={onClose}>
          <IconClose size={16} />
        </button>
      </header>
      <ol className="pt-minion-panel__messages" aria-live="polite" ref={list}>
        {messages.map((m) => {
          if (m.kind === 'me')
            return (
              <li key={m.id} className="pt-bubble pt-bubble--me">
                {m.text}
              </li>
            );
          if (m.kind === 'scan')
            return (
              <li key={m.id} className={`pt-cara-steps${m.finished ? ' is-finished' : ''}${m.finished && !m.open ? ' is-collapsed' : ''}`} aria-label="Cara’s steps">
                {m.finished && m.summary && (
                  <button type="button" className="pt-cara-steps__toggle" aria-expanded={!!m.open} onClick={() => patch(m.id, (x) => ({ ...x, open: !(x as { open?: boolean }).open }) as Message)}>
                    <span className="pt-cara-step__mark is-done" aria-hidden="true">
                      <IconCheck size={12} />
                    </span>
                    {m.summary}
                    <span className="pt-cara-steps__chev" aria-hidden="true">
                      <IconChevron size={14} />
                    </span>
                  </button>
                )}
                {(!m.finished || !m.summary || m.open) && m.steps.map((s, i) => (
                  <span key={i} className={`pt-cara-step${s.done ? ' is-done' : ''}`}>
                    <span className="pt-cara-step__mark" aria-hidden="true">
                      {s.done ? <IconCheck size={12} /> : null}
                    </span>
                    {s.text}
                  </span>
                ))}
              </li>
            );
          if (m.kind === 'change') {
            const p = m.proposal;
            return (
              <li key={m.id} className={`pt-cara-draft pt-cara-change is-${m.state}`} aria-label={`Proposed change: ${p.label}`}>
                <span className="pt-cara-draft__label">{m.state === 'applied' ? `Done · ${m.where}` : m.state === 'cancelled' ? 'Cancelled' : `${p.label} · ${m.where}`}</span>
                {p.before !== undefined && <span className="pt-cara-change__before">{p.before}</span>}
                <strong className="pt-cara-draft__title">
                  {p.before !== undefined && <span className="pt-cara-change__arrow" aria-hidden="true">→ </span>}
                  {p.after}
                </strong>
                {m.state === 'pending' && (
                  <span className="pt-cara-draft__actions">
                    <button type="button" className="pt-button pt-button--small" onClick={() => cancelChange(m)}>
                      Cancel
                    </button>
                    <button type="button" className={`pt-button pt-button--small ${p.danger ? 'pt-button--danger' : 'pt-button--primary'}`} onClick={() => applyChange(m)}>
                      {p.danger ? 'Delete' : 'Apply'}
                    </button>
                  </span>
                )}
              </li>
            );
          }
          if (m.kind === 'episode') {
            const e = m.eoc;
            const tp = e.touchpoints[0];
            return (
              <li key={m.id} className={`pt-cara-draft is-${m.state}`} aria-label={`Draft episode: ${e.title}`}>
                <span className="pt-cara-draft__label">{m.state === 'added' ? 'Episode opened' : m.state === 'cancelled' ? 'Cancelled' : 'New episode of care · draft'}</span>
                <strong className="pt-cara-draft__title">{e.title}</strong>
                <span className="pt-cara-draft__detail">
                  <Highlighted text={e.summary} />
                </span>
                <span className="pt-cara-draft__meta">
                  {SPECIALTY_LABEL[e.specialty]} · Lead {e.lead.short}
                  {tp && ` · ${tp.title} ${tp.when.toLowerCase()}`}
                </span>
                {m.state === 'pending' && (
                  <span className="pt-cara-draft__actions">
                    <button type="button" className="pt-button pt-button--small" onClick={() => cancelEpisode(m)}>
                      Cancel
                    </button>
                    <button type="button" className="pt-button pt-button--small pt-button--primary" onClick={() => confirmEpisode(m)}>
                      Open episode
                    </button>
                  </span>
                )}
                {m.state === 'added' && (
                  <span className="pt-cara-draft__actions">
                    <button type="button" className="pt-button pt-button--small" onClick={() => canvasRef.current.open({ kind: 'eoc', eocId: e.id })}>
                      Open
                      <span className="pt-summary__tilt" aria-hidden="true">
                        <IconArrow dir="up" size={13} />
                      </span>
                    </button>
                  </span>
                )}
              </li>
            );
          }
          if (m.kind === 'draft') {
            const tp = m.draft.tp;
            return (
              <li key={m.id} className={`pt-cara-draft is-${m.state}`} aria-label={`Draft touchpoint: ${tp.title}`}>
                <span className="pt-cara-draft__label">{m.state === 'added' ? `Added to ${m.eocTitle}` : m.state === 'cancelled' ? 'Cancelled' : 'New touchpoint · draft'}</span>
                <strong className="pt-cara-draft__title">{tp.title}</strong>
                <span className="pt-cara-draft__detail">
                  <Highlighted text={tp.detail} />
                </span>
                <span className="pt-cara-draft__meta">
                  {KIND_LABEL[tp.kind]} · {tp.when}
                  {m.state !== 'added' && ` · ${m.eocTitle}`}
                </span>
                {m.state === 'pending' && (
                  <span className="pt-cara-draft__actions">
                    <button type="button" className="pt-button pt-button--small" onClick={() => cancel(m)}>
                      Cancel
                    </button>
                    <button type="button" className="pt-button pt-button--small pt-button--primary" onClick={() => confirm(m)}>
                      Add touchpoint
                    </button>
                  </span>
                )}
                {m.state === 'added' && (
                  <span className="pt-cara-draft__actions">
                    <button type="button" className="pt-button pt-button--small" onClick={() => canvasRef.current.open({ kind: 'tp', eocId: m.draft.eocId, tpId: tp.id })}>
                      Open
                      <span className="pt-summary__tilt" aria-hidden="true">
                        <IconArrow dir="up" size={13} />
                      </span>
                    </button>
                  </span>
                )}
              </li>
            );
          }
          return (
            <li key={m.id} className={`pt-bubble pt-bubble--minion${m.done ? ' is-done' : ''}`}>
              {m.done && <span className="pt-bubble__done">Done</span>}
              {m.text}
            </li>
          );
        })}
      </ol>
      {showChips && (
        <div className="pt-cara-chips" role="group" aria-label="Try asking">
          {(record ? (record.readOnly ? ['What needs me here?'] : recordSuggestions(record.ctx, record.only)) : suggestions(patient)).filter((s) => !asked.includes(s)).map((s) => (
            <button key={s} type="button" className="pt-cara-chip" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="pt-minion-panel__input"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input aria-label="Message Cara" placeholder={busy ? 'Cara is working…' : 'Ask Cara…'} value={input} onChange={(e) => setInput(e.target.value)} />
        {busy ? (
          <button type="button" className="pt-send pt-send--stop" aria-label="Stop" onClick={stop}>
            <span className="pt-send__stop" aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" className="pt-send" aria-label="Send" disabled={!input.trim()}>
            <IconSend size={16} />
          </button>
        )}
      </form>
    </div>
  );
}
