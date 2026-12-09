import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { Highlighted, KIND_LABEL } from './Canvas';
import { ScriptDialog } from './ScriptDialog';
import { AttachDialog } from './AttachDialog';
import { PatientAvatar } from './PatientAvatar';
import { money, needsYou, SPECIALTY_LABEL, type EOC, type Patient, type Touchpoint } from './data';
import {
  IconArrow,
  IconChevron,
  IconClose,
  IconCopy,
  IconCalendar,
  IconChat,
  IconCheck,
  IconCross,
  IconFlask,
  IconGrid,
  IconHeart,
  IconHistory,
  IconLink,
  IconNote,
  IconPencil,
  IconPhone,
  IconMail,
  IconPill,
  IconPin,
  IconPlus,
  IconPulse,
  IconShield,
  IconUsers,
  IconWallet,
} from './icons';

/** Each section's icon in the board's side rail. */
const SECTION_ICON: Record<string, (p: { size?: number }) => JSX.Element> = {
  contact: IconPhone,
  addresses: IconPin,
  contacts: IconUsers,
  covers: IconShield,
  billing: IconWallet,
  eocs: IconPulse,
  log: IconHistory,
  notes: IconNote,
  scripts: IconPill,
  results: IconFlask,
  comms: IconChat,
  details: IconCross,
  team: IconUsers,
  summary: IconHeart,
  touchpoints: IconCalendar,
  plan: IconCheck,
  meds: IconPill,
  episode: IconPulse,
  findings: IconFlask,
  actions: IconCheck,
  files: IconLink,
};
import { eocSubtitle, newId, today, totals, touch, touchpointValues, updatedLabel, type ListItem, type RecordDoc, type RecordRef, type Section, type Tone } from './records';

interface Props {
  patient: Patient;
  record: RecordRef;
  doc: RecordDoc;
  now: number;
  readOnly: boolean;
  onDoc: (fn: (d: RecordDoc) => RecordDoc) => void;
  onUpdateEoc: (eocId: string, patch: Partial<EOC>) => void;
  onUpdateTp: (eocId: string, tpId: string, patch: Partial<Touchpoint>) => void;
  /** The patient's own details, from their record page. */
  onUpdatePatient: (patch: Partial<Patient>) => void;
  /** Open another record, or null for the patient canvas. */
  onOpen: (r: RecordRef | null) => void;
  /** 'canvas': shown on the patient canvas, beside its touchpoint, with a Back button instead of breadcrumbs. */
  /** 'layer': its own full-window layer over the app, like Reporting's edit mode. */
  /** 'drawer': only some cards, in a drawer at the right of the canvas. */
  variant?: 'page' | 'canvas' | 'layer' | 'drawer';
  /** Drawer variant: the cards it shows, and its title. */
  only?: string[];
  drawerTitle?: string;
  /** Back to the canvas overview (canvas and layer variants). */
  onBack?: () => void;
  /** Layer variant: the window's traffic lights, at the left of its bar. */
  chrome?: ReactNode;
  /** Layer variant: buttons before Done (Cara). */
  actions?: ReactNode;
  /** The card Cara is working on: it glows. */
  caraFocus?: string | null;
  /** A card Cara just changed: shown and flashed. `n` changes each time. */
  changed?: { id: string; n: number } | null;
  /** Layer variant: drag the window by its bar. */
  barHandlers?: HTMLAttributes<HTMLElement>;
  /** Can add scripts and medications (doctors, not nurses or secretaries). */
  prescribe?: boolean;
}

/* ---------------- small pieces ---------------- */

function Pill({ tone = 'grey', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pt-pill pt-pill--${tone}`}>{children}</span>;
}

const TP_STATUS: Record<Touchpoint['status'], [Tone, string]> = { done: ['green', 'Done'], scheduled: ['blue', 'Scheduled'], review: ['red', 'Review'] };

function OpenArrow() {
  return (
    <span className="pt-open-arrow" aria-hidden="true">
      <IconArrow dir="up" size={14} />
    </span>
  );
}

/* ---------------- a section card ---------------- */

interface CardProps {
  section: Section;
  now: number;
  readOnly: boolean;
  /** Edit (fields) or Add (list items). */
  action?: 'edit' | 'add';
  editing: boolean;
  onEdit: () => void;
  dragProps: {
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd: () => void;
  };
  dropHint: 'before' | 'after' | null;
  /** Just opened from the canvas: draw the eye to it. */
  flash?: boolean;
  /** Cara is working on this card. */
  cara?: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  children: ReactNode;
}

function SectionCard({ section, now, readOnly, action, editing, onEdit, dragProps, dropHint, flash, cara, onDragOver, onDrop, children }: CardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (flash || cara) ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [flash, cara]);
  return (
    <section
      ref={ref}
      className={`pt-sec${dropHint ? ` is-drop-${dropHint}` : ''}${editing ? ' is-editing' : ''}${flash ? ' is-flash' : ''}${cara ? ' is-cara' : ''}`}
      aria-label={section.title}
      data-section={section.id}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <header className="pt-sec__header">
        <span
          className="pt-sec__handle"
          draggable
          title="Drag to move"
          aria-hidden="true"
          onDragStart={(e) => {
            if (ref.current) e.dataTransfer.setDragImage(ref.current, 20, 20);
            dragProps.onDragStart(e);
          }}
          onDragEnd={dragProps.onDragEnd}
        >
          <svg width="10" height="16" viewBox="0 0 10 16">
            {[2.5, 7.5].flatMap((x) => [3, 8, 13].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.5" fill="currentColor" />))}
          </svg>
        </span>
        <h3 className="pt-sec__title">{section.title}</h3>
        <span className="pt-sec__actions">
          {action === 'edit' && !readOnly && (
            <button type="button" className="pt-sec__btn" onClick={onEdit} aria-pressed={editing} aria-label={`Edit ${section.title}`}>
              <IconPencil size={14} />
              Edit
            </button>
          )}
          {action === 'add' && !readOnly && (
            <button type="button" className="pt-sec__btn" onClick={onEdit} aria-label={`Add to ${section.title}`}>
              <IconPlus size={14} />
              Add
            </button>
          )}
        </span>
      </header>
      <div className="pt-sec__body">{children}</div>
      <footer className="pt-sec__footer">{section.kind === 'log' ? 'Updated just now' : updatedLabel(section.updatedAt, now)}</footer>
    </section>
  );
}

/* ---------------- forms ---------------- */

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="pt-field">
      <span className="pt-field__label">{label}</span>
      {children}
    </label>
  );
}

function FormButtons({ onCancel, save = 'Save' }: { onCancel: () => void; save?: string }) {
  return (
    <div className="pt-form__buttons">
      <button type="button" className="pt-button pt-button--small" onClick={onCancel}>
        Cancel
      </button>
      <button type="submit" className="pt-button pt-button--small pt-button--primary">
        {save}
      </button>
    </div>
  );
}

/** Click to copy: the value goes to the clipboard, and a tick shows for a moment. */
function Copyable({ value, label, className = '', children }: { value: string; label: string; className?: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!value) return <>{children}</>;
  return (
    <button
      type="button"
      className={`pt-copy ${className}${copied ? ' is-copied' : ''}`}
      aria-label={copied ? `${label} copied` : `Copy ${label}: ${value}`}
      data-tip={copied ? 'Copied' : 'Copy'}
      onClick={() => {
        navigator.clipboard?.writeText(value).catch(() => undefined);
        setCopied(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1400);
      }}
    >
      {children}
      <span className="pt-copy__icon" aria-hidden="true">
        {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
      </span>
    </button>
  );
}

const Wrap = ({ when, wrap, children }: { when: boolean; wrap: (c: ReactNode) => ReactNode; children: ReactNode }) => <>{when ? wrap(children) : children}</>;

/** Rows you can copy, and what each copies: an address, a phone number, a cover number. */
const COPY_ROW: Record<string, (it: ListItem) => string> = {
  addresses: (it) => it.detail,
  contacts: (it) => it.detail.split(' · ').pop() ?? '',
  covers: (it) => it.detail.replace(/^No\.\s*/, ''),
};

/** On the patient's record: items shown per card before "Show more". */
const PREVIEW = 2;
const EOC_PREVIEW = 2;
const TP_PREVIEW = 2;

/** Sections whose Add opens the full prescription form. */
const SCRIPT_SECTIONS = ['scripts', 'meds'];

function AddItemForm({ onAdd, onCancel, sectionTitle }: { onAdd: (title: string, detail: string) => void; onCancel: () => void; sectionTitle: string }) {
  return (
    <form
      className="pt-form pt-row"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const title = String(f.get('title') ?? '').trim();
        if (title) onAdd(title, String(f.get('detail') ?? '').trim());
      }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancel())}
    >
      <input name="title" className="pt-input" aria-label={`New ${sectionTitle.toLowerCase()} title`} placeholder="Title" autoFocus />
      <input name="detail" className="pt-input" aria-label={`New ${sectionTitle.toLowerCase()} detail`} placeholder="Details (optional)" />
      <FormButtons onCancel={onCancel} save="Add" />
    </form>
  );
}

const RELATIONS = ['Wife', 'Husband', 'Partner', 'Daughter', 'Son', 'Mother', 'Father', 'Sister', 'Brother', 'Carer', 'Guardian', 'Friend', 'Other'];

/** A person to call about the patient: who they are to them, their number, and whether they're next of kin. */
function ContactForm({ onAdd, onCancel }: { onAdd: (c: { name: string; relation: string; phone: string; kin: boolean }) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [phone, setPhone] = useState('');
  const [kin, setKin] = useState(false);
  const [tried, setTried] = useState(false);
  const digits = phone.replace(/\D/g, '');
  const phoneOk = digits.length >= 8 && digits.length <= 12;
  const ok = name.trim() && relation && phoneOk;
  return (
    <form
      className="pt-form pt-row pt-contact-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (ok) onAdd({ name: name.trim(), relation, phone: phone.trim(), kin });
      }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancel())}
    >
      <Field label="Name">
        <input className="pt-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Emily Mitchell" autoComplete="off" autoFocus aria-invalid={tried && !name.trim()} />
      </Field>
      <div className="pt-form__row">
        <Field label="Relationship">
          <select className="pt-input" value={relation} onChange={(e) => setRelation(e.target.value)} aria-invalid={tried && !relation}>
            <option value="" disabled>
              Choose…
            </option>
            {RELATIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Phone">
          <input className="pt-input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="04xx xxx xxx" autoComplete="off" aria-invalid={tried && !phoneOk} />
        </Field>
      </div>
      <label className="pt-check-row">
        <input type="checkbox" className="pt-check" checked={kin} onChange={(e) => setKin(e.target.checked)} />
        Next of kin
      </label>
      {tried && !ok && (
        <p className="pt-form__error" role="alert">
          {!name.trim() ? 'Add their name.' : !relation ? 'Choose how they’re related.' : 'Add a phone number with 8 to 12 digits.'}
        </p>
      )}
      <FormButtons onCancel={onCancel} save="Add contact" />
    </form>
  );
}

/* ---------------- the page ---------------- */

export function RecordView({ patient, record, doc, now, readOnly, onDoc, onUpdateEoc, onUpdateTp, onUpdatePatient, onOpen, variant = 'page', onBack, only, drawerTitle, chrome, actions, caraFocus = null, changed = null, barHandlers, prescribe = true }: Props) {
  const onLayer = variant === 'layer';
  const onDrawer = variant === 'drawer';
  const onCanvas = variant === 'canvas' || onLayer || onDrawer;
  const isPatient = record.kind === 'patient';
  // The patient's own page has no episode; its sections never ask for one.
  const eoc = (record.kind === 'patient' ? undefined : patient.eocs.find((e) => e.id === record.eocId)) as EOC;
  const tp = record.kind === 'tp' ? eoc.touchpoints.find((t) => t.id === record.tpId) ?? null : null;
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [hint, setHint] = useState<{ id: string; pos: 'before' | 'after' } | { col: number } | null>(null);
  const focus = record.kind === 'patient' ? record.focus : undefined;
  const add = record.kind === 'patient' ? record.add : undefined;
  const [flash, setFlash] = useState<string | null>(null);

  // Another record: nothing is being edited there.
  useEffect(() => setEditing(null), [doc.key]);

  // Opened at a section: show it, and draw the eye to it for a moment.
  useEffect(() => {
    if (!focus) return;
    if (!doc.columns.flat().includes(focus) && doc.sections[focus]) onDoc((d) => ({ ...d, columns: d.columns.map((c, i) => (i === 0 ? [focus, ...c] : c)) }));
    setFlash(focus);
    // Opened to add something there: its form opens too.
    if (add && !readOnly && doc.sections[focus]) setEditing(focus);
    const t = window.setTimeout(() => setFlash(null), 1600);
    return () => window.clearTimeout(t);
  }, [focus, doc.key, add]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = new Set(doc.columns.flat());

  // Cara works on a card, or just changed it: it comes back if hidden, and draws the eye.
  const caraCard = caraFocus ?? changed?.id ?? null;
  useEffect(() => {
    if (caraCard && doc.sections[caraCard] && !doc.columns.flat().includes(caraCard)) onDoc((d) => ({ ...d, columns: d.columns.map((c, i) => (i === 0 ? [caraCard, ...c] : c)) }));
  }, [caraCard]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!changed) return;
    setFlash(changed.id);
    const t = window.setTimeout(() => setFlash(null), 1600);
    return () => window.clearTimeout(t);
  }, [changed?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const hide = (id: string) => {
    if (editing === id) setEditing(null);
    onDoc((d) => ({ ...d, columns: d.columns.map((c) => c.filter((x) => x !== id)) }));
  };
  const show = (id: string) => onDoc((d) => ({ ...d, columns: d.columns.map((c, i) => (i === 0 ? [id, ...c] : c)) }));
  const tidy = () => onDoc((d) => ({ ...d, columns: d.initial.map((c) => [...c]) }));

  const move = (id: string, col: number, index: number) =>
    onDoc((d) => {
      const columns = d.columns.map((c) => c.filter((x) => x !== id));
      columns[col] = [...columns[col].slice(0, index), id, ...columns[col].slice(index)];
      return { ...d, columns };
    });

  const dropOn = (targetId: string, pos: 'before' | 'after') => {
    if (!drag || drag === targetId) return;
    const col = doc.columns.findIndex((c) => c.includes(targetId));
    const without = doc.columns[col].filter((x) => x !== drag);
    const i = without.indexOf(targetId) + (pos === 'after' ? 1 : 0);
    move(drag, col, i);
  };

  const setItems = (id: string, fn: (items: ListItem[]) => ListItem[], log?: [string, string]) =>
    onDoc((d) => touch({ ...d, sections: { ...d.sections, [id]: { ...d.sections[id], items: fn(d.sections[id].items) } } }, id, log));

  const addTouchpoint = () => {
    const t: Touchpoint = { id: `t-new-${newId()}`, kind: 'visit', title: 'New appointment', detail: 'Add the reason for the visit', status: 'scheduled', when: today(), by: eoc.lead };
    onUpdateEoc(eoc.id, { touchpoints: [...eoc.touchpoints, t] });
    onOpen({ kind: 'tp', eocId: eoc.id, tpId: t.id });
  };

  const requestAdd = (id: string) => {
    if (!visible.has(id)) show(id);
    setEditing(id);
  };

  /* ---------- section bodies ---------- */

  // On the patient's record, long cards show their first few items; the rest are a click away.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const clip = <T,>(id: string, list: T[], limit = PREVIEW): T[] => (!isPatient || onDrawer || expanded.has(id) ? list : list.slice(0, limit));
  const more = (id: string, total: number, noun: string, limit = PREVIEW) =>
    isPatient && !onDrawer && total > limit ? (
      <button
        type="button"
        className="pt-more"
        aria-expanded={expanded.has(id)}
        onClick={() =>
          setExpanded((x) => {
            const next = new Set(x);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })
        }
      >
        {expanded.has(id) ? 'Show less' : `Show ${total - limit} more${noun ? ` ${noun}` : ''}`}
        <span className="pt-more__chev" aria-hidden="true">
          <IconChevron size={14} />
        </span>
      </button>
    ) : null;

  const body = (s: Section): ReactNode => {
    const isEditing = editing === s.id;
    const stop = () => setEditing(null);

    switch (s.kind) {
      case 'details': {
        if (tp) {
          if (isEditing)
            return (
              <form
                className="pt-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  onUpdateTp(eoc.id, tp.id, {
                    title: String(f.get('title')).trim() || tp.title,
                    when: String(f.get('when')).trim() || tp.when,
                    status: f.get('status') as Touchpoint['status'],
                  });
                  onDoc((d) => touch(d, s.id, ['Edited touchpoint', tp.title]));
                  stop();
                }}
              >
                <Field label="Title">
                  <input name="title" className="pt-input" defaultValue={tp.title} autoFocus />
                </Field>
                <Field label="When">
                  <input name="when" className="pt-input" defaultValue={tp.when} />
                </Field>
                <Field label="Status">
                  <select name="status" className="pt-input" defaultValue={tp.status}>
                    <option value="scheduled">Scheduled</option>
                    <option value="review">Needs review</option>
                    <option value="done">Done</option>
                  </select>
                </Field>
                <FormButtons onCancel={stop} />
              </form>
            );
          return (
            <>
              <p className="pt-sec__name">{tp.title}</p>
              <p className="pt-sec__meta">
                {KIND_LABEL[tp.kind]} · {tp.when}
              </p>
              <dl className="pt-kv">
                <dt>Status</dt>
                <dd>
                  <Pill tone={TP_STATUS[tp.status][0]}>{TP_STATUS[tp.status][1]}</Pill>
                </dd>
                <dt>Recorded by</dt>
                <dd>{tp.by.name}</dd>
                <dt>MRN</dt>
                <dd>{patient.mrn}</dd>
              </dl>
            </>
          );
        }
        if (isEditing)
          return (
            <form
              className="pt-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                onUpdateEoc(eoc.id, {
                  title: String(f.get('title')).trim() || eoc.title,
                  since: String(f.get('since')).trim() || eoc.since,
                  status: f.get('status') as EOC['status'],
                  summary: String(f.get('summary')).trim() || eoc.summary,
                });
                onDoc((d) => touch(d, s.id, ['Edited episode of care', eoc.title]));
                stop();
              }}
            >
              <Field label="Title">
                <input name="title" className="pt-input" defaultValue={eoc.title} autoFocus />
              </Field>
              <Field label="Since">
                <input name="since" className="pt-input" defaultValue={eoc.since} />
              </Field>
              <Field label="Status">
                <select name="status" className="pt-input" defaultValue={eoc.status}>
                  <option value="active">Active</option>
                  <option value="closed">Closed</option>
                </select>
              </Field>
              <Field label="Summary (wrap ==text== to highlight)">
                <textarea name="summary" className="pt-input pt-input--area" defaultValue={eoc.summary} rows={3} />
              </Field>
              <FormButtons onCancel={stop} />
            </form>
          );
        return (
          <>
            <p className="pt-sec__name">{eoc.title}</p>
            <p className="pt-sec__meta">{eocSubtitle(eoc)}</p>
            <dl className="pt-kv">
              <dt>Status</dt>
              <dd>{eoc.status === 'active' ? <Pill tone="blue">Active</Pill> : <Pill tone="green">Closed</Pill>}</dd>
              <dt>Since</dt>
              <dd>{eoc.since}</dd>
              <dt>MRN</dt>
              <dd>
                <Copyable value={patient.mrn} label="MRN">{patient.mrn}</Copyable>
              </dd>
            </dl>
            <p className="pt-box">
              <Highlighted text={eoc.summary} />
            </p>
          </>
        );
      }

      case 'summary': {
        const waiting = needsYou(eoc);
        const scheduled = eoc.touchpoints.filter((t) => t.status === 'scheduled').length;
        return (
          <>
            <div className="pt-stats">
              <div className="pt-stat">
                <b>{eoc.touchpoints.length}</b>
                <span>Touchpoints</span>
              </div>
              <div className={`pt-stat${waiting ? ' is-alert' : ''}`}>
                <b>{waiting}</b>
                <span>Need you</span>
              </div>
              <div className="pt-stat">
                <b>{scheduled}</b>
                <span>Scheduled</span>
              </div>
            </div>
            <p className="pt-box">
              Summary: <Highlighted text={patient.summary} />
            </p>
            {isEditing ? (
              <form
                className="pt-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = String(new FormData(e.currentTarget).get('sticky')).trim();
                  onDoc((d) => touch({ ...d, sticky: v }, s.id, ['Edited sticky note', v || 'Removed']));
                  stop();
                }}
              >
                <Field label="Sticky note">
                  <input name="sticky" className="pt-input" defaultValue={doc.sticky} autoFocus />
                </Field>
                <FormButtons onCancel={stop} />
              </form>
            ) : (
              doc.sticky && <p className="pt-sticky">Sticky: {doc.sticky}</p>
            )}
          </>
        );
      }

      case 'findings': {
        const values = tp ? touchpointValues(tp) : [];
        if (isEditing && tp)
          return (
            <form
              className="pt-form"
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(new FormData(e.currentTarget).get('detail')).trim();
                if (v) onUpdateTp(eoc.id, tp.id, { detail: v });
                onDoc((d) => touch(d, s.id, [`Edited ${s.title.toLowerCase()}`, tp.title]));
                stop();
              }}
            >
              <Field label="Findings (wrap ==text== to highlight)">
                <textarea name="detail" className="pt-input pt-input--area" defaultValue={tp.detail} rows={3} autoFocus />
              </Field>
              <FormButtons onCancel={stop} />
            </form>
          );
        return (
          <>
            {values.length > 0 && (
              <div className="pt-stats">
                {values.map(([k, v], i) => (
                  <div key={k} className={`pt-stat${i === 0 && tp?.status === 'review' ? ' is-alert' : ''}`}>
                    <b className="pt-stat__value">{v}</b>
                    <span>{k}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="pt-box">{tp && <Highlighted text={tp.detail} />}</p>
            {doc.sticky && <p className="pt-sticky">Sticky: {doc.sticky}</p>}
          </>
        );
      }

      case 'touchpoints':
        return (
          <>
            <p className="pt-sec__hint">Click a touchpoint to open it.</p>
            <ul className="pt-rows pt-rows--rail">
              {eoc.touchpoints.map((t) => (
                <li key={t.id}>
                  <button type="button" className="pt-row pt-row--link" aria-label={`Open ${t.title}`} onClick={() => onOpen({ kind: 'tp', eocId: eoc.id, tpId: t.id })}>
                    <span className="pt-row__main">
                      <span className="pt-row__title">{t.title}</span>
                      <span className="pt-row__mono">
                        {t.when} · {KIND_LABEL[t.kind]}
                      </span>
                    </span>
                    <Pill tone={TP_STATUS[t.status][0]}>{TP_STATUS[t.status][1]}</Pill>
                    <OpenArrow />
                  </button>
                </li>
              ))}
            </ul>
            {!readOnly && (
              <button type="button" className="pt-dashed" onClick={addTouchpoint}>
                + New touchpoint
              </button>
            )}
          </>
        );

      case 'episode':
        return (
          <button type="button" className="pt-row pt-row--link" aria-label={`Open ${eoc.title}`} onClick={() => onOpen({ kind: 'eoc', eocId: eoc.id })}>
            <span className="pt-row__main">
              <span className="pt-row__title">{eoc.title}</span>
              <span className="pt-row__mono">
                {eoc.touchpoints.length} touchpoints · since {eoc.since}
              </span>
            </span>
            {eoc.status === 'active' ? <Pill tone="blue">Active</Pill> : <Pill tone="green">Closed</Pill>}
            <OpenArrow />
          </button>
        );

      case 'team': {
        const team = [eoc.lead, ...patient.careTeam.filter((p) => p.id !== eoc.lead.id)];
        return (
          <ul className="pt-rows">
            {team.map((p, i) => (
              <li key={p.id} className="pt-row">
                <img className="pt-avatar" src={p.avatar} alt="" />
                <span className="pt-row__main">
                  <span className="pt-row__title">{p.name}</span>
                  <span className="pt-row__detail">{p.role}</span>
                </span>
                {i === 0 ? <Pill tone="blue">Lead</Pill> : null}
              </li>
            ))}
          </ul>
        );
      }

      case 'person': {
        const pr = patient.profile;
        if (isEditing)
          return (
            <form
              className="pt-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const v = (k: string) => String(f.get(k) ?? '').trim();
                onUpdatePatient({ profile: { ...pr, language: v('language'), interpreter: v('interpreter'), needs: v('needs'), gp: v('gp') } });
                onDoc((d) => touch(d, s.id, ['Edited patient details', patient.name]));
                stop();
              }}
            >
              <div className="pt-form__row">
                <Field label="Language">
                  <input name="language" className="pt-input" defaultValue={pr.language} autoFocus />
                </Field>
                <Field label="Interpreter">
                  <input name="interpreter" className="pt-input" defaultValue={pr.interpreter ?? ''} placeholder="Not needed" />
                </Field>
              </div>
              <Field label="Communication needs">
                <input name="needs" className="pt-input" defaultValue={pr.needs ?? ''} placeholder="Hearing, sight, memory…" />
              </Field>
              <Field label="GP">
                <input name="gp" className="pt-input" defaultValue={pr.gp} />
              </Field>
              <FormButtons onCancel={stop} />
            </form>
          );
        return (
          <div className="pt-person">
            <div className="pt-person__head">
              <PatientAvatar patient={patient} size="md" />
              <span className="pt-person__who">
                <span className="pt-sec__name">{patient.name}</span>
                <span className="pt-sec__meta">{[patient.age ? `${patient.age} years` : '', patient.sex].filter(Boolean).join(' · ')}</span>
              </span>
            </div>
            <dl className="pt-kv">
              <dt>Born</dt>
              <dd>{pr.dob || '—'}</dd>
              <dt>MRN</dt>
              <dd>
                <Copyable value={patient.mrn} label="MRN">{patient.mrn}</Copyable>
              </dd>
              <dt>Language</dt>
              <dd>{pr.language || '—'}</dd>
              <dt>Interpreter</dt>
              <dd>{pr.interpreter ? <Pill tone="amber">{pr.interpreter}</Pill> : 'Not needed'}</dd>
              <dt>GP</dt>
              <dd>{pr.gp ? <Copyable value={pr.gp} label="GP">{pr.gp}</Copyable> : '—'}</dd>
            </dl>
            {pr.needs && <p className="pt-contact__needs">{pr.needs}</p>}
          </div>
        );
      }

      case 'contact': {
        const pr = patient.profile;
        const first = patient.name.split(' ')[0];
        const kin = pr.contacts.find((c) => c.kin) ?? pr.contacts[0];
        if (isEditing)
          return (
            <form
              className="pt-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const v = (k: string) => String(f.get(k) ?? '').trim();
                onUpdatePatient({
                  profile: {
                    ...pr,
                    phone: v('phone'),
                    email: v('email'),
                    preferred: (v('preferred') || undefined) as typeof pr.preferred,
                    bestTime: v('bestTime'),
                    address: v('address'),
                    reminders: f.get('reminders') === 'on',
                  },
                });
                onDoc((d) => touch(d, s.id, ['Edited contact details', patient.name]));
                stop();
              }}
            >
              <Field label="Phone">
                <input name="phone" className="pt-input" defaultValue={pr.phone} autoFocus />
              </Field>
              <Field label="Email">
                <input name="email" className="pt-input" defaultValue={pr.email} />
              </Field>
              <div className="pt-form__row">
                <Field label="Prefers">
                  <select name="preferred" className="pt-input" defaultValue={pr.preferred ?? ''}>
                    <option value="">No preference</option>
                    <option>Phone</option>
                    <option>SMS</option>
                    <option>Email</option>
                  </select>
                </Field>
                <Field label="Best time">
                  <input name="bestTime" className="pt-input" defaultValue={pr.bestTime ?? ''} placeholder="e.g. After 4pm" />
                </Field>
              </div>
              <Field label="Home address">
                <input name="address" className="pt-input" defaultValue={pr.address} />
              </Field>
              <label className="pt-check-row">
                <input type="checkbox" name="reminders" className="pt-check" defaultChecked={!!pr.reminders} />
                SMS appointment reminders
              </label>
              <FormButtons onCancel={stop} />
            </form>
          );
        const tel = (n: string) => `tel:${n.replace(/\s/g, '')}`;
        return (
          <div className="pt-contact">
            <div className="pt-contact__group" role="group" aria-label={`Reach ${first}`}>
              <div className="pt-contact__row">
                <span className="pt-contact__icon" aria-hidden="true">
                  <IconPhone size={16} />
                </span>
                <span className="pt-contact__main">
                  {pr.phone ? <Copyable value={pr.phone} label="phone">{pr.phone}</Copyable> : <span className="pt-contact__none">No phone</span>}
                  <span className="pt-contact__sub">Mobile</span>
                </span>
                {pr.phone && (
                  <span className="pt-contact__acts">
                    <a className="pt-contact__act" href={tel(pr.phone)} aria-label={`Call ${first}`} data-tip="Call">
                      <IconPhone size={15} />
                    </a>
                    <a className="pt-contact__act" href={`sms:${pr.phone.replace(/\s/g, '')}`} aria-label={`Message ${first}`} data-tip="SMS">
                      <IconChat size={15} />
                    </a>
                  </span>
                )}
              </div>
              <div className="pt-contact__row">
                <span className="pt-contact__icon" aria-hidden="true">
                  <IconMail size={16} />
                </span>
                <span className="pt-contact__main">
                  {pr.email ? (
                    <Copyable value={pr.email} label="email">
                      <span>
                        {pr.email.split('@')[0]}
                        {pr.email.includes('@') && (
                          <>
                            <wbr />@{pr.email.split('@').slice(1).join('@')}
                          </>
                        )}
                      </span>
                    </Copyable>
                  ) : (
                    <span className="pt-contact__none">No email</span>
                  )}
                  <span className="pt-contact__sub">Email</span>
                </span>
                {pr.email && (
                  <span className="pt-contact__acts">
                    <a className="pt-contact__act" href={`mailto:${pr.email}`} aria-label={`Email ${first}`} data-tip="Email">
                      <IconMail size={16} />
                    </a>
                  </span>
                )}
              </div>
              {(pr.preferred || pr.bestTime) && (
                <p className="pt-contact__pref">
                  {pr.preferred && <b>Prefers {pr.preferred === 'SMS' ? 'SMS' : pr.preferred.toLowerCase()}</b>}
                  {pr.preferred && pr.bestTime && ' · '}
                  {pr.bestTime}
                </p>
              )}
            </div>

            {kin && (
              <div className="pt-contact__group" role="group" aria-label="If there’s no answer">
                <span className="pt-contact__label">If there’s no answer</span>
                <div className="pt-contact__row">
                  <span className="pt-contact__icon" aria-hidden="true">
                    <IconUsers size={16} />
                  </span>
                  <span className="pt-contact__main">
                    <span className="pt-contact__name">{kin.name}</span>
                    <span className="pt-contact__sub">
                      {kin.relation}
                      {kin.kin && ' · Next of kin'} · {kin.phone}
                    </span>
                  </span>
                  <span className="pt-contact__acts">
                    <a className="pt-contact__act" href={tel(kin.phone)} aria-label={`Call ${kin.name}`} data-tip="Call">
                      <IconPhone size={15} />
                    </a>
                  </span>
                </div>
              </div>
            )}

            <div className="pt-contact__group" role="group" aria-label="Address and reminders">
              <dl className="pt-kv">
                <dt>Home</dt>
                <dd>{pr.address ? <Copyable value={pr.address} label="address">{pr.address}</Copyable> : '—'}</dd>
                <dt>Reminders</dt>
                <dd>{pr.reminders ? <Pill tone="green">SMS on</Pill> : <Pill>Off</Pill>}</dd>
              </dl>
            </div>
          </div>
        );
      }

      case 'billing': {
        const { billed, outstanding } = totals(s.items);
        const activeEocs = patient.eocs.filter((e) => e.status === 'active').length;
        const open = patient.eocs.reduce((n, e) => n + e.touchpoints.filter((t) => t.status !== 'done').length, 0);
        const covers = (doc.sections.covers?.items ?? []).filter((c) => c.tag === 'Active').length;
        return (
          <>
            <div className="pt-stats">
              <div className="pt-stat">
                <b>{activeEocs}</b>
                <span>Active episodes</span>
              </div>
              <div className="pt-stat">
                <b>{open}</b>
                <span>Open touchpoints</span>
              </div>
              <div className="pt-stat">
                <b>{covers}</b>
                <span>Active covers</span>
              </div>
            </div>
            <div className="pt-stats pt-stats--two">
              <div className="pt-stat">
                <b className="pt-stat__value">{money(billed)}</b>
                <span>Total billed</span>
              </div>
              <div className={`pt-stat${outstanding ? ' is-alert' : ''}`}>
                <b className="pt-stat__value">{money(outstanding)}</b>
                <span>Outstanding</span>
              </div>
            </div>
            <p className="pt-box">
              Summary: <Highlighted text={patient.summary} />
            </p>
            {isEditing ? (
              <form
                className="pt-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = String(new FormData(e.currentTarget).get('sticky')).trim();
                  onDoc((d) => touch({ ...d, sticky: v }, s.id, ['Edited sticky note', v || 'Removed']));
                  stop();
                }}
              >
                <Field label="Sticky note">
                  <input name="sticky" className="pt-input" defaultValue={doc.sticky} autoFocus />
                </Field>
                <FormButtons onCancel={stop} />
              </form>
            ) : (
              doc.sticky && <p className="pt-sticky">Sticky: {doc.sticky}</p>
            )}
            <p className="pt-sec__sub">Invoices</p>
            <ul className="pt-rows">
              {clip(s.id, s.items).map((it) => (
                <li key={it.id} className="pt-row pt-row--item">
                  <span className="pt-row__main">
                    <span className="pt-row__title">
                      {it.title}
                      {it.tag && <Pill tone={it.tone}>{it.tag}</Pill>}
                    </span>
                    <span className="pt-row__mono">{it.date}</span>
                  </span>
                  <span className="pt-row__amount">{it.detail}</span>
                </li>
              ))}
            </ul>
            {more(s.id, s.items.length, s.items.length - PREVIEW === 1 ? 'invoice' : 'invoices')}
          </>
        );
      }

      case 'eocs':
        return (
          <>
            {!isPatient && <p className="pt-sec__hint">Click an episode or touchpoint to open it.</p>}
            {patient.eocs.length === 0 && <p className="pt-sec__hint">No episodes of care yet.</p>}
            {clip(s.id, patient.eocs, EOC_PREVIEW).map((e) => (
              <div key={e.id} className="pt-eoc-group">
                <button type="button" className="pt-row pt-row--link pt-row--eoc" aria-label={`Open ${e.title}`} onClick={() => onOpen({ kind: 'eoc', eocId: e.id })}>
                  <span className="pt-row__main">
                    <span className="pt-row__title">{e.title}</span>
                    <span className="pt-row__mono">
                      {SPECIALTY_LABEL[e.specialty]} · since {e.since}
                    </span>
                  </span>
                  {e.status === 'active' ? <Pill tone="blue">Active</Pill> : <Pill tone="green">Closed</Pill>}
                  <OpenArrow />
                </button>
                <ul className="pt-rows pt-rows--rail">
                  {(isPatient ? e.touchpoints.slice(0, TP_PREVIEW) : e.touchpoints).map((t) => (
                    <li key={t.id}>
                      <button type="button" className="pt-row pt-row--link" aria-label={`Open ${t.title}`} onClick={() => onOpen({ kind: 'tp', eocId: e.id, tpId: t.id })}>
                        <span className="pt-row__main">
                          <span className="pt-row__title">{t.title}</span>
                          <span className="pt-row__mono">
                            {t.when} · {KIND_LABEL[t.kind]}
                          </span>
                        </span>
                        <Pill tone={TP_STATUS[t.status][0]}>{TP_STATUS[t.status][1]}</Pill>
                      </button>
                    </li>
                  ))}
                  {isPatient && e.touchpoints.length > TP_PREVIEW && (
                    <li>
                      <button type="button" className="pt-more pt-more--inline" onClick={() => onOpen({ kind: 'eoc', eocId: e.id })}>
                        {e.touchpoints.length - TP_PREVIEW} more in {e.title}
                        <OpenArrow />
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            ))}
            {more(s.id, patient.eocs.length, patient.eocs.length - EOC_PREVIEW === 1 ? 'episode' : 'episodes', EOC_PREVIEW)}
          </>
        );

      case 'log':
        return (
          <>
          <ul className="pt-log">
            {clip(s.id, s.items).map((it) => (
              <li key={it.id}>
                <span className="pt-row__main">
                  <span className="pt-row__title">{it.title}</span>
                  <span className="pt-row__detail">{it.detail}</span>
                </span>
                <span className="pt-row__mono">{it.date}</span>
              </li>
            ))}
          </ul>
          {more(s.id, s.items.length, 'entries')}
          </>
        );

      case 'list':
      case 'checklist': {
        const checklist = s.kind === 'checklist';
        return (
          <>
            {isEditing && SCRIPT_SECTIONS.includes(s.id) && (
              <ScriptDialog
                patient={patient}
                eocId={eoc?.id}
                onClose={stop}
                onAdd={(item) => {
                  setItems(s.id, (items) => [{ id: newId(), ...item }, ...items], [`Added to ${s.title.toLowerCase()}`, item.title]);
                  stop();
                }}
              />
            )}
            {isEditing && s.id === 'files' && (
              <AttachDialog
                where={tp?.title ?? eoc?.title ?? patient.name}
                onClose={stop}
                onAdd={(item) => {
                  setItems(s.id, (items) => [{ id: newId(), ...item }, ...items], ['Attached a document', item.title]);
                  stop();
                }}
              />
            )}
            {isEditing && s.id === 'contacts' && (
              <ContactForm
                onCancel={stop}
                onAdd={(c) => {
                  const next: ListItem = { id: newId(), title: c.name, detail: `${c.relation} · ${c.phone}`, date: c.relation, ...(c.kin ? { tag: 'Next of kin', tone: 'blue' as Tone } : {}) };
                  // One next of kin: the new one takes over.
                  setItems(s.id, (items) => [next, ...items.map((x) => (c.kin && x.tag === 'Next of kin' ? { ...x, tag: undefined, tone: undefined } : x))], [c.kin ? 'Added next of kin' : 'Added a contact', c.name]);
                  stop();
                }}
              />
            )}
            {isEditing && !SCRIPT_SECTIONS.includes(s.id) && s.id !== 'files' && s.id !== 'contacts' && (
              <AddItemForm
                sectionTitle={s.title}
                onCancel={stop}
                onAdd={(title, detail) => {
                  setItems(s.id, (items) => [{ id: newId(), title, detail, date: 'Today', ...(checklist ? { done: false } : { tag: 'New', tone: 'blue' as Tone }) }, ...items], [`Added to ${s.title.toLowerCase()}`, title]);
                  stop();
                }}
              />
            )}
            {s.items.length === 0 && !isEditing && <p className="pt-sec__hint">Nothing here yet.</p>}
            <ul className="pt-rows">
              {clip(s.id, s.items).map((it) => (
                <li key={it.id} className={`pt-row pt-row--item${it.done ? ' is-done' : ''}`}>
                  {checklist && (
                    <input
                      type="checkbox"
                      className="pt-check"
                      checked={!!it.done}
                      disabled={readOnly}
                      aria-label={`${it.title}, done`}
                      onChange={() => setItems(s.id, (items) => items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)), [it.done ? 'Reopened' : 'Completed', it.title])}
                    />
                  )}
                  <Wrap when={!!COPY_ROW[s.id]} wrap={(c) => <Copyable value={COPY_ROW[s.id](it)} label={`${it.title} ${s.id === 'contacts' ? 'phone' : s.id === 'covers' ? 'number' : 'address'}`} className="pt-copy--row">{c}</Copyable>}>
                  <span className="pt-row__main">
                    <span className="pt-row__title">
                      {it.title}
                      {it.tag && !(isPatient && (it.tag === 'Note' || it.tag === it.title)) && <Pill tone={it.tone}>{it.tag}</Pill>}
                    </span>
                    {it.detail && <span className="pt-row__detail">{it.detail}</span>}
                    {it.date && <span className="pt-row__mono">{it.date}</span>}
                  </span>
                  </Wrap>
                  {it.open && (
                    <button type="button" className="pt-row__open" aria-label={`Open ${it.title}`} onClick={() => onOpen(it.open!)}>
                      <IconArrow dir="up" size={14} />
                    </button>
                  )}
                  {!readOnly && !it.open && (
                    <button type="button" className="pt-row__delete" aria-label={`Delete ${it.title}`} onClick={() => setItems(s.id, (items) => items.filter((x) => x.id !== it.id), [`Deleted from ${s.title.toLowerCase()}`, it.title])}>
                      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                        <path d="M4 6h12M8 6V4.5h4V6M6 6l.7 10h6.6L14 6M8.5 9v4.5M11.5 9v4.5" />
                      </svg>
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {more(s.id, s.items.length, '')}
          </>
        );
      }
    }
  };

  /** Lists made from episodes (results, comms) change on the episodes themselves. */
  const derived = (s: Section) => s.items.some((i) => i.open);
  const actionFor = (s: Section): 'edit' | 'add' | undefined =>
    s.kind === 'details' || s.kind === 'summary' || s.kind === 'person' || s.kind === 'contact' || s.kind === 'billing' || (s.kind === 'findings' && tp)
      ? 'edit'
      : ((s.kind === 'list' && !derived(s)) || s.kind === 'checklist') && (prescribe || !SCRIPT_SECTIONS.includes(s.id))
        ? 'add'
        : undefined;

  const title = isPatient ? patient.name : tp ? tp.title : eoc.title;
  const statusLabel = { admitted: ['blue', 'Admitted'], outpatient: ['grey', 'Outpatient'], discharged: ['green', 'Discharged'] }[patient.status] as [Tone, string];
  const status = isPatient ? statusLabel : tp ? TP_STATUS[tp.status] : eoc.status === 'active' ? (['blue', 'Active'] as [Tone, string]) : (['green', 'Closed'] as [Tone, string]);

  if (onDrawer) {
    const ids = (only ?? []).filter((id) => doc.sections[id]);
    return (
      <div
        className={`pt-record pt-record--drawer${isPatient ? ' pt-record--simple' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !(e.target as HTMLElement).closest('form')) {
            e.stopPropagation();
            onBack?.();
          }
        }}
      >
        <header className="pt-drawer__header">
          <div className="pt-drawer__titles">
            <h2 className="pt-drawer__title">{drawerTitle ?? doc.sections[ids[0]]?.title}</h2>
            <span className="pt-drawer__sub">
              {patient.name}
              {readOnly && <span className="pt-chip">View only</span>}
            </span>
          </div>
          <button type="button" className="pt-button pt-button--small pt-drawer__full" onClick={() => onOpen({ kind: 'patient' })}>
            Full record
          </button>
          <button type="button" className="pt-icon-btn" aria-label="Close drawer" onClick={onBack}>
            <IconClose size={16} />
          </button>
        </header>
        <div className="pt-drawer__body">
          {ids.map((id) => {
            const s = doc.sections[id];
            return (
              <SectionCard
                key={id}
                section={s}
                now={now}
                readOnly={readOnly}
                action={actionFor(s)}
                editing={editing === id}
                onEdit={() => setEditing(editing === id ? null : id)}
                dragProps={{ onDragStart: (e) => e.preventDefault(), onDragEnd: () => {} }}
                dropHint={null}
                flash={flash === id}
                cara={caraFocus === id}
                onDragOver={() => {}}
                onDrop={() => {}}
              >
                {body(s)}
              </SectionCard>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`pt-record${onLayer ? ' pt-record--layer' : onCanvas ? ' pt-record--canvas' : ''}${isPatient ? ' pt-record--simple' : ''}`}
      onKeyDown={(e) => {
        // Esc goes back to the overview, unless it is closing a form.
        if (onCanvas && e.key === 'Escape' && !(e.target as HTMLElement).closest('form')) onBack?.();
      }}
    >
      {onLayer ? (
        <div className="pt-record__bar pt-layer__bar" {...barHandlers}>
          <div className="pt-layer__left">{chrome}</div>
          <div className="pt-layer__heading">
            <h2 className="pt-record__title">{title}</h2>
            <span className="pt-record__kind">{isPatient ? 'Patient record' : tp ? KIND_LABEL[tp.kind] : 'Episode of care'}</span>
            <Pill tone={status[0]}>{status[1]}</Pill>
            {readOnly && <span className="pt-chip">View only</span>}
          </div>
          <div className="pt-layer__right">
            {tp && <span className="pt-record__where">in {eoc.title}</span>}
            {actions}
            <button type="button" className="pt-button pt-button--small pt-button--primary pt-record__done" onClick={onBack}>
              Done
            </button>
          </div>
        </div>
      ) : onCanvas ? (
        <div className="pt-record__bar">
          <button type="button" className="pt-button pt-button--small pt-record__back" onClick={onBack}>
            <span className="pt-crumb__back" aria-hidden="true">
              <IconArrow dir="up" size={14} />
            </span>
            Back
          </button>
          <h2 className="pt-record__title">{title}</h2>
          <span className="pt-record__kind">{isPatient ? 'Patient record' : tp ? KIND_LABEL[tp.kind] : 'Episode of care'}</span>
          <Pill tone={status[0]}>{status[1]}</Pill>
          {readOnly && <span className="pt-chip">View only</span>}
          {tp && <span className="pt-record__where">in {eoc.title}</span>}
        </div>
      ) : (
      <div className="pt-record__bar">
        <nav className="pt-crumbs" aria-label="Breadcrumb">
          <button type="button" className="pt-crumb" onClick={() => onOpen(null)}>
            <span className="pt-crumb__back" aria-hidden="true">
              <IconArrow dir="up" size={14} />
            </span>
            {isPatient ? 'Canvas' : patient.name}
          </button>
          <span aria-hidden="true">/</span>
          {isPatient ? (
            <span className="pt-crumb is-current" aria-current="page">
              {patient.name}
            </span>
          ) : tp ? (
            <>
              <button type="button" className="pt-crumb" onClick={() => onOpen({ kind: 'eoc', eocId: eoc.id })}>
                {eoc.title}
              </button>
              <span aria-hidden="true">/</span>
              <span className="pt-crumb is-current" aria-current="page">
                {tp.title}
              </span>
            </>
          ) : (
            <span className="pt-crumb is-current" aria-current="page">
              {eoc.title}
            </span>
          )}
        </nav>
        <span className="pt-record__kind">{isPatient ? 'Patient record' : tp ? KIND_LABEL[tp.kind] : 'Episode of care'}</span>
        <Pill tone={status[0]}>{status[1]}</Pill>
        {readOnly && <span className="pt-chip">View only</span>}
        <button type="button" className="pt-button pt-button--small pt-record__done" onClick={() => onOpen(null)}>
          Done
        </button>
      </div>
      )}

      <div className="pt-board" role="region" aria-label={`${title} sections`}>
        {onLayer && (
          <button type="button" className="pt-layer__back" aria-label="Back to overview" title="Back to overview" onClick={onBack}>
            <IconChevron size={16} />
          </button>
        )}
        <div className="pt-toolbar" role="toolbar" aria-label="Layout" aria-orientation="vertical">
          {/* One button per card, always in the same place: shows or hides it. The title shows on hover. */}
          {[...new Set([...doc.initial.flat(), ...Object.keys(doc.sections)])].map((id) => {
            const sec = doc.sections[id];
            if (!sec) return null;
            const Icon = SECTION_ICON[id] ?? IconNote;
            const on = visible.has(id);
            return (
              <button
                key={id}
                type="button"
                className={`pt-toolbar__btn pt-toolbar__btn--sec${on ? ' is-on' : ''}`}
                aria-label={`${sec.title} card`}
                aria-pressed={on}
                data-tip={`${on ? 'Hide' : 'Show'} ${sec.title}`}
                onClick={() => (on ? hide(id) : show(id))}
              >
                <Icon size={16} />
              </button>
            );
          })}
          <span className="pt-toolbar__sep" aria-hidden="true" />
          {doc.sections.notes && !readOnly && (
            <button type="button" className="pt-toolbar__btn" aria-label="Add a note" data-tip="Add a note" onClick={() => requestAdd('notes')}>
              <span className="pt-toolbar__t">T</span>
            </button>
          )}
          <button type="button" className="pt-toolbar__btn" aria-label="Tidy up" data-tip="Tidy up: put every card back" onClick={tidy}>
            <IconGrid size={18} />
          </button>
        </div>

        <div className="pt-board__scroll">
        <div className="pt-board__columns">
          {doc.columns.map((col, ci) => (
            <div
              key={ci}
              className={`pt-board__col${hint && 'col' in hint && hint.col === ci ? ' is-drop' : ''}`}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                if ((e.target as HTMLElement).closest('.pt-sec')) return;
                setHint({ col: ci });
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag && !(e.target as HTMLElement).closest('.pt-sec')) move(drag, ci, doc.columns[ci].filter((x) => x !== drag).length);
                setHint(null);
              }}
            >
              {col.map((id) => {
                const s = doc.sections[id];
                const h = hint && 'id' in hint && hint.id === id ? hint.pos : null;
                return (
                  <SectionCard
                    key={id}
                    section={s}
                    now={now}
                    readOnly={readOnly}
                    action={actionFor(s)}
                    editing={editing === id}
                    onEdit={() => setEditing(editing === id ? null : id)}
                    dragProps={{
                      onDragStart: (e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', id);
                        setDrag(id);
                      },
                      onDragEnd: () => {
                        setDrag(null);
                        setHint(null);
                      },
                    }}
                    dropHint={drag && drag !== id ? h : null}
                    flash={flash === id}
                    cara={caraFocus === id}
                    onDragOver={(e) => {
                      if (!drag) return;
                      e.preventDefault();
                      const r = e.currentTarget.getBoundingClientRect();
                      setHint({ id, pos: e.clientY < r.top + r.height / 2 ? 'before' : 'after' });
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (h) dropOn(id, h);
                      setHint(null);
                    }}
                  >
                    {body(s)}
                  </SectionCard>
                );
              })}
              {col.length === 0 && <div className="pt-board__empty">Drop a card here</div>}
            </div>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}

