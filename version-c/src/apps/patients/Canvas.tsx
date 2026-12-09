import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { money, needsYou, patientNeedsYou, PEOPLE, SPECIALTY_LABEL, touchpointCount, type EOC, type Patient, type Person, type Specialty, type Touchpoint, type TouchpointKind } from './data';
import { totals, type RecordDoc } from './records';
import { EVERY_EOC, type Draft } from './minion';
import { FULL_ACCESS, type Access } from './access';
import { moveFocus } from './Menu';
import { PatientAvatar } from './PatientAvatar';
import { MinionOrb } from './MinionOrb';
import {
  IconAlertCircle,
  IconArrow,
  IconBone,
  IconCalendar,
  IconChat,
  IconCheck,
  IconClock,
  IconCross,
  IconDrop,
  IconFit,
  IconFlask,
  IconHeart,
  IconLungs,
  IconMinus,
  IconNote,
  IconPhone,
  IconPill,
  IconPin,
  IconPlus,
  IconPulse,
  IconScalpel,
  IconScan,
  IconShield,
  IconUsers,
  IconWallet,
} from './icons';

/* ---------------- layout (canvas units) ---------------- */

const PATIENT = { x: 0, w: 320, h: 318 };
/** The person summary: contact, billing, covers, notes and more, each opening the patient's record. */
const SUMMARY = { x: 376, w: 300, h: 404 };
const EOC_COL = { x: 732, w: 304, h: 106 };
const TP_COL = { x: 1092, w: 296, h: 106 };
const GAP = 12;
/** A record's cards, opened on the canvas to the right of the card they belong to. */
const DETAIL = { x: TP_COL.x + TP_COL.w + 64, w: 980 };
/** Where the cards go when they belong to the summary or an episode: right of the episodes. */
const DETAIL_NEAR = EOC_COL.x + EOC_COL.w + 64;

/** What a double-click on the empty canvas can add. */
export type CanvasAdd =
  | { kind: 'tp'; eocId: string; tpKind: TouchpointKind; title: string; when: string }
  | { kind: 'eoc'; title: string; specialty: Specialty; leadId: string }
  | { kind: 'section'; id: string };

/** Touchpoint types offered when adding one by hand, with the title used if none is typed. */
const QUICK_KINDS: { kind: TouchpointKind; label: string; title: string }[] = [
  { kind: 'visit', label: 'Appointment', title: 'Follow-up appointment' },
  { kind: 'call', label: 'Call', title: 'Follow-up call' },
  { kind: 'message', label: 'Message', title: 'Message to patient' },
  { kind: 'lab', label: 'Lab test', title: 'Blood test' },
  { kind: 'imaging', label: 'Imaging', title: 'Imaging request' },
  { kind: 'medication', label: 'Medication', title: 'Medication review' },
];
const QUICK_WHEN = ['Today', 'Tomorrow', 'Next week'];
const SPECIALTIES: Specialty[] = ['acute', 'cardiology', 'endocrinology', 'respiratory', 'orthopaedics'];
/** Who usually leads an episode in each area. */
const DEFAULT_LEAD: Record<Specialty, keyof typeof PEOPLE> = { acute: 'nadia', cardiology: 'nadia', endocrinology: 'arjun', respiratory: 'james', orthopaedics: 'sofia' };

/** Sections of the person's record that take new items. */
const ADD_SECTIONS: { id: string; label: string; Icon: (p: { size?: number }) => JSX.Element }[] = [
  { id: 'notes', label: 'Note', Icon: IconNote },
  { id: 'scripts', label: 'Script', Icon: IconPill },
  { id: 'covers', label: 'Cover', Icon: IconShield },
  { id: 'contacts', label: 'Contact', Icon: IconUsers },
  { id: 'addresses', label: 'Address', Icon: IconPin },
];

/** The menu a double-click opens, where it was clicked. */
function AddMenu({ x, y, eocs, selected, onPick, onClose, access, sections }: { x: number; y: number; eocs: EOC[]; selected: EOC | null; onPick: (a: CanvasAdd) => void; onClose: () => void; access: Access; sections: Record<string, unknown> }) {
  const [page, setPage] = useState<'root' | 'tp' | 'eoc'>('root');
  const ref = useRef<HTMLDivElement>(null);
  // Touchpoint form.
  const [tpKind, setTpKind] = useState<TouchpointKind>('visit');
  const [tpTitle, setTpTitle] = useState('');
  const [when, setWhen] = useState('Tomorrow');
  const [eocId, setEocId] = useState(selected?.id ?? eocs.find((e) => e.status === 'active')?.id ?? eocs[0]?.id ?? '');
  // Episode form.
  const [eocTitle, setEocTitle] = useState('');
  const [specialty, setSpecialty] = useState<Specialty>('acute');
  const [leadId, setLeadId] = useState<string>(DEFAULT_LEAD.acute);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Typing goes straight to a form's first field; the menu itself opens with nothing highlighted.
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus();
  }, [page]);
  const defaultTitle = QUICK_KINDS.find((k) => k.kind === tpKind)!.title;
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [onClose]);
  const item = (key: string, label: string, icon: ReactNode, onSelect: () => void, hint?: string, disabled?: boolean) => (
    <button key={key} type="button" role="menuitem" tabIndex={-1} aria-disabled={disabled || undefined} className="pt-menu__item" onClick={() => !disabled && onSelect()}>
      <span className="pt-menu__icon">{icon}</span>
      <span className="pt-menu__label">{label}</span>
      {hint && <span className="pt-menu__hint">{hint}</span>}
    </button>
  );
  return (
    <div
      ref={ref}
      className="pt-menu pt-add-menu"
      tabIndex={-1}
      role="menu"
      aria-label={page === 'root' ? 'Add to canvas' : page === 'tp' ? 'New touchpoint' : 'New episode of care'}
      style={{ left: x, top: y }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (page !== 'root') setPage('root');
          else onClose();
          return;
        }
        if (page === 'root') moveFocus(e, onClose);
      }}
    >
      {page === 'root' ? (
        <>
          {(access.book || access.openEpisodes) && <div className="pt-menu__heading">Add</div>}
          {access.book && item(
            'tp',
            'Touchpoint',
            <IconCalendar size={16} />,
            () => setPage('tp'),
            selected ? `in ${selected.title}` : eocs.length ? '›' : 'Add an episode first',
            !eocs.length,
          )}
          {access.openEpisodes && item('eoc', 'Episode of care', <IconPulse size={16} />, () => setPage('eoc'), '›')}
          {(access.book || access.openEpisodes) && <div className="pt-menu__divider" role="separator" />}
          <div className="pt-menu__heading">To the record</div>
          {ADD_SECTIONS.filter(({ id }) => sections[id] && (id !== 'scripts' || access.prescribe)).map(({ id, label, Icon }) => item(id, label, <Icon size={16} />, () => onPick({ kind: 'section', id })))}
        </>
      ) : page === 'tp' ? (
        <form
          className="pt-quick"
          onSubmit={(e) => {
            e.preventDefault();
            onPick({ kind: 'tp', eocId, tpKind, title: tpTitle.trim() || defaultTitle, when });
          }}
        >
          <button type="button" className="pt-menu__heading pt-menu__back" onClick={() => setPage('root')}>
            ‹ New touchpoint
          </button>
          <div className="pt-quick__chips" role="radiogroup" aria-label="Type">
            {QUICK_KINDS.map(({ kind, label }) => {
              const Icon = KIND_ICON[kind];
              return (
                <button key={kind} type="button" role="radio" aria-checked={tpKind === kind} className={`pt-quick__chip pt-quick__chip--tile${tpKind === kind ? ' is-on' : ''}`} onClick={() => setTpKind(kind)}>
                  <Icon size={16} />
                  {label}
                </button>
              );
            })}
          </div>
          <input className="pt-quick__input" aria-label="Title" placeholder={defaultTitle} value={tpTitle} onChange={(e) => setTpTitle(e.target.value)} data-autofocus />
          <div className="pt-quick__row">
            <span className="pt-quick__label">When</span>
            <div className="pt-quick__chips pt-quick__chips--inline" role="radiogroup" aria-label="When">
              {QUICK_WHEN.map((w) => (
                <button key={w} type="button" role="radio" aria-checked={when === w} className={`pt-quick__chip${when === w ? ' is-on' : ''}`} onClick={() => setWhen(w)}>
                  {w}
                </button>
              ))}
            </div>
          </div>
          <label className="pt-quick__row">
            <span className="pt-quick__label">Episode</span>
            <select className="pt-quick__select" aria-label="Episode" value={eocId} onChange={(e) => setEocId(e.target.value)}>
              {eocs.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                  {e.status === 'closed' ? ' (closed)' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="pt-quick__actions">
            <button type="button" className="pt-button pt-button--small" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pt-button pt-button--small pt-button--primary">
              Add touchpoint
            </button>
          </div>
        </form>
      ) : (
        <form
          className="pt-quick"
          onSubmit={(e) => {
            e.preventDefault();
            if (!eocTitle.trim()) return;
            onPick({ kind: 'eoc', title: eocTitle.trim(), specialty, leadId });
          }}
        >
          <button type="button" className="pt-menu__heading pt-menu__back" onClick={() => setPage('root')}>
            ‹ New episode of care
          </button>
          <input className="pt-quick__input" aria-label="Episode name" placeholder="e.g. Asthma review" value={eocTitle} onChange={(e) => setEocTitle(e.target.value)} data-autofocus required />
          <div className="pt-quick__chips" role="radiogroup" aria-label="Area">
            {SPECIALTIES.map((sp) => {
              const Icon = SPECIALTY_ICON[sp];
              return (
                <button
                  key={sp}
                  type="button"
                  role="radio"
                  aria-checked={specialty === sp}
                  className={`pt-quick__chip pt-quick__chip--tile${specialty === sp ? ' is-on' : ''}`}
                  onClick={() => {
                    setSpecialty(sp);
                    setLeadId(DEFAULT_LEAD[sp]);
                  }}
                >
                  <Icon size={16} />
                  {SPECIALTY_LABEL[sp]}
                </button>
              );
            })}
          </div>
          <label className="pt-quick__row">
            <span className="pt-quick__label">Lead</span>
            <select className="pt-quick__select" aria-label="Lead" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              {Object.values(PEOPLE).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="pt-quick__actions">
            <button type="button" className="pt-button pt-button--small" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pt-button pt-button--small pt-button--primary" disabled={!eocTitle.trim()}>
              Create episode
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** What a detail frame belongs to: the person summary, an episode, or a touchpoint. */
export type DetailAt = { kind: 'summary' } | { kind: 'eoc'; id: string } | { kind: 'tp'; id: string };
/** Room left of the detail frame when the view focuses it, so its touchpoint stays in sight. */
const FOCUS_LEAD = 96;
/** Where the connector bus runs, between two columns. */
const BUS = 30;

const columnHeight = (n: number, h: number) => (n ? n * h + (n - 1) * GAP : 0);

/** The person summary: one row per card the viewer sees. */
const SUMMARY_ROW = 56;
export const summaryHeight = (rows: number) => SUMMARY.h - (6 - rows) * SUMMARY_ROW;

/** Without clinical detail (no summary or allergies) the patient card is shorter. */
const PATIENT_PLAIN_H = 200;

export function layout(patient: Patient, selected: EOC | null, ghost: Draft | null = null, summaryH = SUMMARY.h, patientH = PATIENT.h) {
  const n = Math.max(1, patient.eocs.length); // An empty card still shows one placeholder.
  const eocH = columnHeight(n, EOC_COL.h);
  const top = Math.max(patientH, summaryH, eocH);
  const patientY = (top - patientH) / 2;
  const summaryY = (top - summaryH) / 2;
  const eocY = (top - eocH) / 2;
  const eocs = patient.eocs.map((e, i) => ({ eoc: e, x: EOC_COL.x, y: eocY + i * (EOC_COL.h + GAP) }));
  const sel = eocs.find((e) => e.eoc === selected) ?? null;
  // Cara's draft sits at the end of its episode's touchpoints.
  const tps = sel ? [...sel.eoc.touchpoints, ...(ghost && ghost.eocId === sel.eoc.id ? [ghost.tp] : [])] : [];
  const tpH = columnHeight(tps.length, TP_COL.h);
  const selCenter = sel ? sel.y + EOC_COL.h / 2 : 0;
  const tpY = Math.max(0, selCenter - tpH / 2);
  const touchpoints = tps.map((t, i) => ({ tp: t, x: TP_COL.x, y: tpY + i * (TP_COL.h + GAP) }));
  const height = Math.max(top, tpY + tpH);
  // Until an episode is chosen, the canvas ends at the episodes.
  const width = touchpoints.length ? TP_COL.x + TP_COL.w : EOC_COL.x + EOC_COL.w;
  return { summaryH, patientH, patientY, summaryY, eocY, eocs, sel, touchpoints, tpY, tpH, height, width };
}

/** A connector: across from the source, along the bus, then into the target, with rounded corners. */
function link(sx: number, sy: number, bx: number, cx: number, cy: number) {
  const d = cy - sy;
  if (Math.abs(d) < 1) return `M${sx},${sy} H${cx}`;
  const r = Math.min(8, Math.abs(d) / 2);
  const s = Math.sign(d);
  return `M${sx},${sy} H${bx - r} Q${bx},${sy} ${bx},${sy + s * r} V${cy - s * r} Q${bx},${cy} ${bx + r},${cy} H${cx}`;
}

/* ---------------- small pieces ---------------- */

/** ==text== is highlighted. */
export function Highlighted({ text }: { text: string }) {
  const parts = text.split(/==(.+?)==/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className="pt-mark">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}

type Tone = 'blue' | 'green' | 'red' | 'grey';

function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`pt-badge pt-badge--${tone}`}>
      {tone === 'blue' && <span className="pt-badge__ring" aria-hidden="true" />}
      {tone === 'green' && <IconCheck size={13} />}
      {tone === 'red' && <IconAlertCircle size={13} />}
      {children}
    </span>
  );
}

const SPECIALTY_ICON: Record<Specialty, (p: { size?: number }) => JSX.Element> = {
  cardiology: IconHeart,
  endocrinology: IconDrop,
  orthopaedics: IconBone,
  respiratory: IconLungs,
  acute: IconCross,
};

export const KIND_LABEL: Record<TouchpointKind, string> = {
  lab: 'Lab result',
  visit: 'Appointment',
  medication: 'Medication',
  call: 'Phone call',
  message: 'Message',
  imaging: 'Imaging',
  procedure: 'Procedure',
};

const KIND_ICON: Record<TouchpointKind, (p: { size?: number }) => JSX.Element> = {
  lab: IconFlask,
  visit: IconCalendar,
  medication: IconPill,
  call: IconPhone,
  message: IconChat,
  imaging: IconScan,
  procedure: IconScalpel,
};

function Mini({ person }: { person: Person }) {
  return <img className="pt-mini" src={person.avatar} alt="" />;
}

/* ---------------- nodes ---------------- */

function PatientNode({ patient, y, h, access, outstanding }: { patient: Patient; y: number; h: number; access: Access; outstanding: number }) {
  const waiting = patientNeedsYou(patient);
  const lead = patient.eocs.find((e) => e.status === 'active')?.lead ?? patient.careTeam[0];
  const status = { admitted: ['blue', 'Admitted'], outpatient: ['grey', 'Outpatient'], discharged: ['green', 'Discharged'] }[patient.status] as [Tone, string];
  return (
    <article className="pt-node pt-node--patient" style={{ left: PATIENT.x, top: y, width: PATIENT.w, height: h }} aria-label={`${patient.name}, patient`}>
      <div className="pt-node__head">
        <PatientAvatar patient={patient} />
        <div className="pt-node__titles">
          <h3 className="pt-node__title pt-node__title--lg">{patient.name}</h3>
          <p className="pt-node__sub">
            {patient.age ? `${patient.age} years · ${patient.sex}` : 'Details not added'}
          </p>
        </div>
        <Badge tone={status[0]}>{status[1]}</Badge>
      </div>
      {access.clinical && (
        <p className="pt-patient-summary">
          <Highlighted text={patient.summary} />
        </p>
      )}
      <dl className="pt-patient-facts">
        <dt>MRN</dt>
        <dd className="pt-patient-facts__mono">{patient.mrn}</dd>
        <dt>Location</dt>
        <dd>{patient.location}</dd>
        {access.clinical && (
          <>
            <dt>Allergies</dt>
            <dd>{patient.allergies.length ? patient.allergies.map((a) => <span key={a} className="pt-allergy">{a}</span>) : 'None known'}</dd>
          </>
        )}
        <dt>Care lead</dt>
        <dd className="pt-patient-facts__person">
          {lead ? (
            <>
              <Mini person={lead} />
              {lead.name}
            </>
          ) : (
            'Not assigned'
          )}
        </dd>
      </dl>
      {!access.episodes ? (
        <footer className="pt-node__footer">
          <span className={`pt-node__meta${outstanding ? ' is-alert' : ''}`}>
            {outstanding ? <IconAlertCircle size={15} /> : <IconCheck size={15} />}
            {outstanding ? `${money(outstanding)} outstanding` : 'All paid'}
          </span>
        </footer>
      ) : (
      <footer className="pt-node__footer">
        <span className={`pt-node__meta${waiting ? ' is-alert' : ''}`}>
          {waiting ? <IconAlertCircle size={15} /> : <IconCheck size={15} />}
          {waiting ? `${waiting} need${waiting === 1 ? 's' : ''} you` : 'Nothing needs you'}
        </span>
        <span className="pt-node__stats">
          <b>{patient.eocs.length}</b> episodes · {touchpointCount(patient)} touchpoints
        </span>
      </footer>
      )}
    </article>
  );
}

/** One line of the person summary. `focus` is the section it opens on the patient's record. */
interface SummaryRow {
  focus: string;
  title: string;
  value: string;
  icon: (p: { size?: number }) => JSX.Element;
  alert?: boolean;
}

function summaryRows(patient: Patient, doc: RecordDoc): SummaryRow[] {
  const items = (id: string) => doc.sections[id]?.items ?? [];
  const p = patient.profile;
  const { billed, outstanding } = totals(items('billing'));
  const covers = items('covers');
  const notes = items('notes');
  const scripts = items('scripts').filter((i) => i.tag === 'Active').length;
  const results = items('results').length;
  const contacts = items('contacts');
  const kin = contacts.find((c) => c.tag === 'Next of kin') ?? contacts[0];
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const rows: SummaryRow[] = [
    { focus: 'contact', title: 'Contact', icon: IconPhone, value: [p.phone, p.email].filter(Boolean).join(' · ') || 'Not added' },
    {
      focus: 'billing',
      title: 'Billing',
      icon: IconWallet,
      value: billed || outstanding ? `${money(billed)} billed · ${outstanding ? `${money(outstanding)} outstanding` : 'all paid'}` : 'No invoices',
      alert: outstanding > 0,
    },
    { focus: 'covers', title: 'Covers', icon: IconShield, value: covers.length ? covers.map((c) => c.title).join(' · ') : 'No cover on file' },
    { focus: 'notes', title: 'Notes', icon: IconNote, value: notes.length ? `${count(notes.length, 'note')} · ${notes[0].title}` : 'No notes yet' },
    { focus: 'scripts', title: 'Scripts & results', icon: IconPill, value: `${count(scripts, 'active script')} · ${count(results, 'result')}` },
    {
      focus: 'contacts',
      title: 'Contacts & addresses',
      icon: IconUsers,
      value: kin ? `${kin.title}, ${kin.detail.split(' · ')[0].toLowerCase()}` : p.address || 'Not added',
    },
  ];
  // Only the cards this viewer sees (the record comes filtered by role).
  return rows.filter((r) => doc.sections[r.focus]);
}

function SummaryNode({ patient, rows, y, h, scanning, open, onOpen, hidden = 0, onCustomise }: { patient: Patient; rows: SummaryRow[]; y: number; h: number; scanning: boolean; open?: boolean; onOpen: (focus?: string) => void; hidden?: number; onCustomise?: () => void }) {
  return (
    <section className={`pt-node pt-node--summary${scanning ? ' is-scanning' : ''}${open ? ' is-open' : ''}`} style={{ left: SUMMARY.x, top: y, width: SUMMARY.w, height: h }} aria-label="Person summary">
      <header className="pt-summary__head">
        <span className="pt-node__titles">
          <span className="pt-node__title">Person summary</span>
          <span className="pt-node__sub">{patient.profile.dob ? `Born ${patient.profile.dob}` : 'Details not added'}</span>
        </span>
        <button type="button" className="pt-summary__all" onClick={() => onOpen()}>
          Full record
          <span className="pt-summary__tilt" aria-hidden="true">
            <IconArrow dir="up" size={13} />
          </span>
        </button>
      </header>
      <ul className="pt-summary__rows">
        {rows.map((r) => (
          <li key={r.focus}>
            <button type="button" className={`pt-summary__row${r.alert ? ' is-alert' : ''}`} aria-label={`${r.title}: ${r.value}. Open`} onClick={() => onOpen(r.focus)}>
              <span className="pt-node__icon" aria-hidden="true">
                <r.icon size={16} />
              </span>
              <span className="pt-summary__text">
                <span className="pt-summary__label">{r.title}</span>
                <span className="pt-summary__value">{r.value}</span>
              </span>
              <span className="pt-summary__go" aria-hidden="true">
                <IconArrow dir="up" size={13} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 && onCustomise && (
        <button type="button" className="pt-summary__hidden" onClick={onCustomise}>
          {hidden} line{hidden === 1 ? '' : 's'} hidden · Customise
        </button>
      )}
    </section>
  );
}

function EOCNode({ eoc, x, y, selected, glow, open, scanning, ghost, onSelect, onOpen }: { eoc: EOC; x: number; y: number; selected: boolean; glow?: boolean; open?: boolean; scanning: boolean; ghost?: boolean; onSelect: () => void; onOpen: () => void }) {
  const waiting = needsYou(eoc);
  const scheduled = eoc.touchpoints.filter((t) => t.status === 'scheduled').length;
  const Icon = SPECIALTY_ICON[eoc.specialty];
  return (
    <>
    <button
      type="button"
      className={`pt-node pt-node--eoc pt-node--${eoc.specialty}${selected ? ' is-selected' : ''}${scanning ? ' is-scanning' : ''}${open ? ' is-open' : ''}${glow ? ' is-new' : ''}${ghost ? ' is-ghost' : ''}`}
      style={{ left: x, top: y, width: EOC_COL.w, height: EOC_COL.h }}
      aria-pressed={selected}
      aria-label={ghost ? `Draft episode by Cara: ${eoc.title}` : `${eoc.title}, ${eoc.status === 'active' ? 'active' : 'closed'} episode of care${waiting ? `, ${waiting} needs you` : ''}. Show touchpoints`}
      onClick={ghost ? undefined : onSelect}
      onDoubleClick={ghost ? undefined : onOpen}
    >
      <span className="pt-node__head">
        <span className="pt-node__icon" aria-hidden="true">
          <Icon size={16} />
        </span>
        <span className="pt-node__titles">
          <span className="pt-node__title">{eoc.title}</span>
          <span className="pt-node__sub">
            {SPECIALTY_LABEL[eoc.specialty]} · {eoc.lead.short}
          </span>
        </span>
        {ghost ? <span className="pt-badge pt-badge--cara">Draft</span> : eoc.status === 'active' ? <Badge tone="blue">Active</Badge> : <Badge tone="green">Closed</Badge>}
      </span>
      <span className="pt-node__desc">
        <Mini person={eoc.lead} />
        <span className="pt-node__desc-text">
          <Highlighted text={eoc.summary} />
        </span>
      </span>
      <span className="pt-node__footer">
        <span className={`pt-node__meta${waiting ? ' is-alert' : ''}`}>
          {waiting ? <IconAlertCircle size={15} /> : scheduled ? <IconClock size={15} /> : <IconCheck size={15} />}
          {waiting ? `${waiting} needs you` : scheduled ? `${scheduled} scheduled` : eoc.touchpoints.length ? `All ${eoc.touchpoints.length} done` : 'No touchpoints yet'}
        </span>
        <span className="pt-node__stats">
          <b>{eoc.touchpoints.length}</b> touchpoints · {eoc.since}
        </span>
      </span>
    </button>
    {/* Opens the episode's cards beside it. Shows on hover, focus and when selected. */}
    <button
      type="button"
      className={`pt-node-open${selected || open ? ' is-visible' : ''}`}
      style={{ left: x + EOC_COL.w - 14, top: y - 12 }}
      aria-label={`Open ${eoc.title}`}
      title="Open"
      onClick={onOpen}
    >
      <IconArrow dir="up" size={14} />
    </button>
    </>
  );
}

function TouchpointNode({ tp, x, y, index, ghost, glow, open, onOpen }: { tp: Touchpoint; x: number; y: number; index: number; ghost?: boolean; glow?: boolean; open?: boolean; onOpen: () => void }) {
  const Icon = KIND_ICON[tp.kind];
  const badge = ghost ? (
    <span className="pt-badge pt-badge--cara">Draft</span>
  ) : (
    { done: <Badge tone="green">Done</Badge>, scheduled: <Badge tone="blue">Scheduled</Badge>, review: <Badge tone="red">Review</Badge> }[tp.status]
  );
  return (
    <button
      type="button"
      className={`pt-node pt-node--tp pt-node--${tp.kind}${tp.status === 'review' ? ' is-review' : ''}${ghost ? ' is-ghost' : ''}${glow ? ' is-new' : ''}${open ? ' is-open' : ''}`}
      style={{ left: x, top: y, width: TP_COL.w, height: TP_COL.h, animationDelay: ghost || glow ? undefined : `${index * 40}ms` }}
      aria-label={ghost ? `Draft by Cara: ${tp.title}` : `${KIND_LABEL[tp.kind]}: ${tp.title}. Open`}
      aria-disabled={ghost || undefined}
      aria-expanded={ghost ? undefined : !!open}
      onClick={ghost ? undefined : onOpen}
    >
      <span className="pt-node__head">
        <span className="pt-node__icon" aria-hidden="true">
          <Icon size={16} />
        </span>
        <span className="pt-node__titles">
          <span className="pt-node__title">{tp.title}</span>
          <span className="pt-node__sub">{KIND_LABEL[tp.kind]}</span>
        </span>
        {badge}
      </span>
      <span className="pt-node__desc">
        <span className="pt-node__desc-text">
          <Highlighted text={tp.detail} />
        </span>
      </span>
      <span className="pt-node__footer">
        <span className="pt-node__stats">
          <b>{tp.when}</b>
        </span>
        <span className="pt-node__by">
          <Mini person={tp.by} />
          {tp.by.short}
        </span>
      </span>
    </button>
  );
}

/* ---------------- canvas ---------------- */

interface View {
  x: number;
  y: number;
  k: number;
}

const MIN_K = 0.4;
const MAX_K = 1.6;
const PAD = 28;

interface CanvasProps {
  patient: Patient;
  /** The patient's own record, for the person summary. */
  profile: RecordDoc;
  /** The episode showing its touchpoints, or null for none. */
  selectedId: string | null;
  onSelect: (eocId: string | null) => void;
  /** Open an episode, or one of its touchpoints, on its record page. */
  onOpen: (eocId: string, tpId?: string) => void;
  /** Open the patient's own record, at a section. */
  onOpenProfile: (focus?: string) => void;
  busy?: boolean;
  /** Cara: the card she is reading ('summary' or an episode id), her draft, and the touchpoint she just added. */
  scanId?: string | null;
  ghost?: Draft | null;
  /** Cara's draft episode: listed first in the patient's episodes, glowing until you add it. */
  ghostEocId?: string | null;
  glowId?: string | null;
  /** Cara is generating: an orb travels the line to the card she's on, and that line animates. */
  generating?: boolean;
  /** Width covered on the right by Cara's panel: fit and pan keep clear of it. */
  rightInset?: number;
  /** A record's cards, shown beside the card they belong to; the view focuses them. */
  detail?: { key: string; at: DetailAt; title: string; node: ReactNode } | null;
  /** Back to the overview. */
  onCloseDetail?: () => void;
  /** Add from a double-click on the empty canvas. Unset: nothing can be added (shared cards). */
  onAdd?: (what: CanvasAdd) => void;
  /** What the viewer's role sees and can add. */
  access?: Access;
  /** Person-summary lines this person chose to hide. */
  hiddenLines?: string[];
  /** Opens Customise view, from the summary's "hidden" note. */
  onCustomise?: () => void;
  /** Leave closed episodes off (the open one stays). */
  hideClosed?: boolean;
}

/**
 * The patient canvas: the patient card, then the person summary, then each
 * Episode of Care, and the chosen episode's touchpoints. Drag the empty space
 * to pan; scroll to pan, ⌘/Ctrl + scroll or the controls to zoom.
 */
export function PatientCanvas({ patient: full, profile, selectedId, onSelect, onOpen, onOpenProfile, busy, scanId = null, ghost = null, ghostEocId = null, glowId = null, generating = false, rightInset = 0, detail = null, onCloseDetail, onAdd, access = FULL_ACCESS, hiddenLines = [], onCustomise, hideClosed = false }: CanvasProps) {
  // Closed episodes can be left off the canvas; the patient card still counts them all.
  const patient = useMemo(
    () => (hideClosed ? { ...full, eocs: full.eocs.filter((e) => e.status !== 'closed' || e.id === selectedId) } : full),
    [full, hideClosed, selectedId],
  );
  const [addAt, setAddAt] = useState<{ x: number; y: number } | null>(null);
  const closeAdd = useCallback(() => setAddAt(null), []);
  // Another patient: the menu goes.
  useEffect(() => setAddAt(null), [patient.id]);
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 988, h: 520 });
  const [view, setView] = useState<View>({ x: PAD, y: PAD, k: 1 });
  /** Moves the view smoothly, for a moment, when the canvas moves on its own. */
  const [glide, setGlide] = useState(false);
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const selected = patient.eocs.find((e) => e.id === selectedId) ?? null;
  const allRows = summaryRows(patient, profile);
  const rows = allRows.filter((r) => !hiddenLines.includes(r.focus));
  const hiddenRows = allRows.length - rows.length;
  // A hidden line gives back its room; the note about it takes a little.
  const L = layout(patient, selected, ghost, summaryHeight(rows.length) + (hiddenRows ? 26 : 0), access.clinical ? PATIENT.h : PATIENT_PLAIN_H);
  // The open detail frame: level with the card it belongs to, to the right of that card's column.
  const at = detail?.at ?? null;
  const detailTp = at?.kind === 'tp' ? L.touchpoints.find((t) => t.tp.id === at.id) ?? null : null;
  const detailEoc = at?.kind === 'eoc' ? L.eocs.find((e) => e.eoc.id === at.id) ?? null : null;
  const frame = (() => {
    if (detailTp) {
      const sx = TP_COL.x + TP_COL.w, sy = detailTp.y + TP_COL.h / 2;
      return { x: DETAIL.x, y: detailTp.y - 24, sx, sy, d: `M${sx},${sy} H${DETAIL.x}` };
    }
    if (detailEoc) {
      const sx = EOC_COL.x + EOC_COL.w, sy = detailEoc.y + EOC_COL.h / 2;
      return { x: DETAIL_NEAR, y: detailEoc.y - 24, sx, sy, d: `M${sx},${sy} H${DETAIL_NEAR}` };
    }
    if (at?.kind === 'summary') {
      // From the summary's header, over the top of the episodes.
      const sx = SUMMARY.x + SUMMARY.w, sy = L.summaryY + 28;
      if (!L.eocs.length) return { x: DETAIL_NEAR, y: sy - 24, sx, sy, d: `M${sx},${sy} H${DETAIL_NEAR}` };
      const top = Math.min(...L.eocs.map((e) => e.y)) - 36;
      const bx = sx + 16, r = 10;
      const d = top < sy - r * 2
        ? `M${sx},${sy} H${bx - r} Q${bx},${sy} ${bx},${sy - r} V${top + r} Q${bx},${top} ${bx + r},${top} H${DETAIL_NEAR}`
        : `M${sx},${sy} H${DETAIL_NEAR}`;
      const y = top < sy - r * 2 ? top : sy;
      return { x: DETAIL_NEAR, y: y - 24, sx, sy, d };
    }
    return null;
  })();
  const frameY = frame?.y ?? 0;
  const [frameH, setFrameH] = useState(640);
  const frameRo = useRef<ResizeObserver | null>(null);
  const frameRef = useCallback((el: HTMLDivElement | null) => {
    frameRo.current?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    frameRo.current = new ResizeObserver(() => setFrameH(el.offsetHeight));
    frameRo.current.observe(el);
  }, []);
  const W = frame ? Math.max(L.width, frame.x + DETAIL.w) : L.width;
  const H = frame ? Math.max(L.height, frameY + frameH) : L.height;
  /** The part of the viewport not under Cara's panel. */
  const room = Math.max(320, size.w - rightInset);

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    const k = Math.max(MIN_K, Math.min(1, (room - PAD * 2) / W, (size.h - PAD * 2) / H));
    setView({ k, x: Math.max(PAD, (room - W * k) / 2), y: Math.max(PAD, (size.h - H * k) / 2) });
  }, [room, size.h, W, H]);

  // Fit when another patient opens, the window changes size, or Cara's panel covers part of it.
  useEffect(fit, [patient.id, room, size.h]); // eslint-disable-line react-hooks/exhaustive-deps

  // An episode opened its touchpoints: bring them into view.
  useEffect(() => {
    if (!L.touchpoints.length) return;
    setView((v) => {
      const right = v.x + (TP_COL.x + TP_COL.w) * v.k;
      const top = v.y + L.tpY * v.k;
      const bottom = top + L.tpH * v.k;
      let { x, y } = v;
      if (right > room - PAD) x -= right - (room - PAD);
      // Keep clear of the zoom controls at the bottom.
      const floor = size.h - PAD - 48;
      if (bottom > floor) y -= Math.min(bottom - floor, top - PAD);
      else if (top < PAD) y += PAD - top;
      return x === v.x && y === v.y ? v : { ...v, x, y };
    });
    setGlide(true);
    const t = window.setTimeout(() => setGlide(false), 400);
    return () => window.clearTimeout(t);
  }, [selectedId, !!ghost]); // eslint-disable-line react-hooks/exhaustive-deps

  // A touchpoint opened: glide to its detail cards. Closed: glide back to the overview.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const key = frame ? detail!.key : null;
    if (key === shown.current) return;
    const was = shown.current;
    shown.current = key;
    if (key) {
      const k = Math.max(MIN_K, Math.min(1, (room - PAD * 2) / (DETAIL.w + FOCUS_LEAD)));
      setView({ k, x: PAD - (frame!.x - FOCUS_LEAD) * k, y: PAD - frameY * k });
    } else if (was) {
      // Fit to the overview without the frame.
      const k = Math.max(MIN_K, Math.min(1, (room - PAD * 2) / L.width, (size.h - PAD * 2) / L.height));
      setView({ k, x: Math.max(PAD, (room - L.width * k) / 2), y: Math.max(PAD, (size.h - L.height * k) / 2) });
    } else return;
    setGlide(true);
    const t = window.setTimeout(() => setGlide(false), 400);
    return () => window.clearTimeout(t);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor));
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }, []);

  // Wheel: pan, or zoom with ⌘/Ctrl (also trackpad pinch). Not passive, so the page does not scroll.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const summaryLink = link(PATIENT.x + PATIENT.w, L.patientY + L.patientH / 2, PATIENT.x + PATIENT.w + BUS, SUMMARY.x, L.summaryY + L.summaryH / 2);
  const eocLinks = L.eocs.map((e) => link(SUMMARY.x + SUMMARY.w, L.summaryY + L.summaryH / 2, SUMMARY.x + SUMMARY.w + BUS, e.x, e.y + EOC_COL.h / 2));
  const tpLinks = L.sel ? L.touchpoints.map((t) => link(EOC_COL.x + EOC_COL.w, L.sel!.y + EOC_COL.h / 2, EOC_COL.x + EOC_COL.w + BUS, t.x, t.y + TP_COL.h / 2)) : [];

  const center = { x: room / 2, y: size.h / 2 };

  // Cara's orb: along the line to the card she is reading, or to her draft.
  const scanEoc = L.eocs.findIndex((e) => e.eoc.id === scanId);
  const ghostAt = ghost ? L.touchpoints.findIndex((t) => t.tp.id === ghost.tp.id) : -1;
  const ghostEocAt = ghostEocId ? L.eocs.findIndex((e) => e.eoc.id === ghostEocId) : -1;
  const thread = !generating ? null : ghostAt >= 0 ? { kind: 'tp', i: ghostAt } : ghostEocAt >= 0 ? { kind: 'eoc', i: ghostEocAt } : scanId === 'summary' ? { kind: 'summary', i: 0 } : scanEoc >= 0 ? { kind: 'eoc', i: scanEoc } : null;
  const orbPath = !thread ? null : thread.kind === 'tp' ? tpLinks[thread.i] : thread.kind === 'summary' ? summaryLink : eocLinks[thread.i];
  // Reading every episode at once: an orb travels each line to them, together.
  const readAll = generating && !ghost && scanId === EVERY_EOC;
  const orbPaths = readAll ? eocLinks : orbPath ? [orbPath] : [];
  // Dot grid, as in FigJam: dots stay the same size on screen, and their spacing stays
  // between 16 and 32px. Zooming out, every other dot drops away; zooming in, new dots fade in between.
  let grid = 16 * view.k;
  while (grid < 16) grid *= 2;
  while (grid >= 32) grid /= 2;
  const fine = (grid - 16) / 16;
  const dot = (a: number) => `radial-gradient(circle, rgba(0, 0, 0, ${a.toFixed(3)}) 1px, transparent 1.25px)`;
  const gridStyle = {
    backgroundImage: `${dot(0.09)}, ${dot(0.09 * fine)}`,
    backgroundSize: `${grid}px ${grid}px, ${grid / 2}px ${grid / 2}px`,
    backgroundPosition: `${view.x - grid / 2}px ${view.y - grid / 2}px, ${view.x - grid / 4}px ${view.y - grid / 4}px`,
  };

  return (
    <div
      ref={viewport}
      className={`pt-canvas${busy ? ' is-busy' : ''}`}
      role="region"
      aria-label={`${patient.name} canvas`}
      style={gridStyle}
      onDoubleClick={(e) => {
        // Double-click the empty canvas: a menu to add a touchpoint, an episode or to a record section.
        if (!onAdd || (e.target as HTMLElement).closest('.pt-node, .pt-node-open, .pt-zoom, .pt-detail, .pt-canvas-back, .pt-add-menu')) return;
        const r = viewport.current!.getBoundingClientRect();
        // Keep it inside the canvas.
        setAddAt({ x: Math.max(8, Math.min(e.clientX - r.left, room - 316)), y: Math.max(8, Math.min(e.clientY - r.top, size.h - 400)) });
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.pt-node, .pt-node-open, .pt-zoom, .pt-detail, .pt-canvas-back, .pt-add-menu')) return;
        setGlide(false);
        pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        e.currentTarget.classList.add('is-panning');
      }}
      onPointerMove={(e) => {
        const p = pan.current;
        if (p) setView((v) => ({ ...v, x: p.vx + e.clientX - p.x, y: p.vy + e.clientY - p.y }));
      }}
      onPointerUp={(e) => {
        pan.current = null;
        e.currentTarget.classList.remove('is-panning');
      }}
      onPointerCancel={(e) => {
        pan.current = null;
        e.currentTarget.classList.remove('is-panning');
      }}
    >
      <div className={`pt-world${glide ? ' is-glide' : ''}${frame ? ' has-detail' : ''}`} style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <svg className="pt-links" width={W} height={H} aria-hidden="true">
          <defs>
            {/* Cara's colours, along the canvas: her thread lines use them. */}
            <linearGradient id="pt-cara-thread" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="420" y2="0" spreadMethod="reflect">
              <stop offset="0" stopColor="#b45fff" />
              <stop offset="0.35" stopColor="#5f8bff" />
              <stop offset="0.65" stopColor="#5fd3a5" />
              <stop offset="1" stopColor="#ff5f7a" />
            </linearGradient>
          </defs>
          {frame && (
            <>
              <path key={`d${detail!.key}`} d={frame.d} className="pt-link is-active pt-link--enter pt-link--detail" />
              <circle className="pt-handle" cx={frame.sx} cy={frame.sy} r={4} />
            </>
          )}
          <path d={summaryLink} className={`pt-link is-active${thread?.kind === 'summary' ? ' pt-link--thread' : ''}`} />
          {eocLinks.map((d, i) => (
            <path key={`e${i}`} d={d} className={`pt-link${L.eocs[i].eoc === selected ? ' is-active' : ''}${(thread?.kind === 'eoc' && thread.i === i) || readAll ? ' pt-link--thread' : ''}${L.eocs[i].eoc.id === ghostEocId ? ' pt-link--cara' : ''}`} />
          ))}
          {tpLinks.map((d, i) => {
            const id = L.touchpoints[i].tp.id;
            const isGhost = ghost?.tp.id === id;
            return <path key={`t${selected!.id}${id}`} d={d} className={`pt-link is-active pt-link--enter${isGhost ? ' pt-link--cara' : ''}${thread?.kind === 'tp' && thread.i === i ? ' pt-link--thread' : ''}${glowId === id ? ' pt-link--new' : ''}`} />;
          })}
          {/* Handles where links leave a card. */}
          <circle className="pt-handle" cx={PATIENT.x + PATIENT.w} cy={L.patientY + L.patientH / 2} r={4} />
          {L.eocs.length > 0 && <circle className="pt-handle" cx={SUMMARY.x + SUMMARY.w} cy={L.summaryY + L.summaryH / 2} r={4} />}
          {L.sel && tpLinks.length > 0 && <circle className="pt-handle" cx={EOC_COL.x + EOC_COL.w} cy={L.sel.y + EOC_COL.h / 2} r={4} />}
        </svg>

        {/* The thread draws along the line as the orb travels it. */}
        {orbPaths.length > 0 && (
          <svg className="pt-links pt-links--thread" width={W} height={H} aria-hidden="true">
            {orbPaths.map((d) => (
              <g key={d}>
                <path d={d} pathLength={1} className="pt-thread" />
                <path d={d} className="pt-thread-flow" />
              </g>
            ))}
          </svg>
        )}
        {orbPaths.map((d) => (
          <MinionOrb key={d} size={14} busy className="pt-cara-orb" style={{ offsetPath: `path('${d}')` }} />
        ))}

        <PatientNode patient={full} y={L.patientY} h={L.patientH} access={access} outstanding={totals(profile.sections.billing?.items ?? []).outstanding} />
        <SummaryNode patient={patient} rows={rows} y={L.summaryY} h={L.summaryH} scanning={scanId === 'summary'} open={at?.kind === 'summary'} onOpen={onOpenProfile} hidden={hiddenRows} onCustomise={onCustomise} />

        {L.eocs.map(({ eoc, x, y }) => (
          <EOCNode key={eoc.id} eoc={eoc} x={x} y={y} selected={eoc === selected} glow={glowId === eoc.id} open={detailEoc?.eoc === eoc} scanning={scanId === eoc.id || scanId === EVERY_EOC} ghost={eoc.id === ghostEocId} onSelect={() => onSelect(eoc === selected ? null : eoc.id)} onOpen={() => onOpen(eoc.id)} />
        ))}
        {patient.eocs.length === 0 && access.episodes && (
          <div className="pt-node pt-node--placeholder" style={{ left: EOC_COL.x, top: L.eocY, width: EOC_COL.w, height: EOC_COL.h }}>
            <strong>No episodes of care yet</strong>
            <span>Ask Cara to open one, or add it from a referral.</span>
          </div>
        )}

        <div className="pt-tp-col" key={selected?.id ?? 'none'}>
          {L.touchpoints.map(({ tp, x, y }, i) => (
            <TouchpointNode key={tp.id} tp={tp} x={x} y={y} index={i} ghost={ghost?.tp.id === tp.id} glow={glowId === tp.id} open={detailTp?.tp.id === tp.id} onOpen={() => onOpen(selected!.id, tp.id)} />
          ))}
        </div>

        {frame && (
          <div ref={frameRef} key={detail!.key} className="pt-detail" style={{ left: frame.x, top: frameY, width: DETAIL.w }} role="group" aria-label={`${detail!.title} details`}>
            {detail!.node}
          </div>
        )}
      </div>

      {addAt && onAdd && (
        <AddMenu
          key={`${addAt.x},${addAt.y}`}
          x={addAt.x}
          y={addAt.y}
          eocs={patient.eocs}
          selected={selected}
          access={access}
          sections={profile.sections}
          onClose={closeAdd}
          onPick={(a) => {
            setAddAt(null);
            onAdd(a);
          }}
        />
      )}
      {onAdd && !frame && !addAt && <p className="pt-canvas-hint">Double-click the canvas to add</p>}

      {frame && (
        <button type="button" className="pt-canvas-back" onClick={onCloseDetail}>
          <span className="pt-crumb__back" aria-hidden="true">
            <IconArrow dir="up" size={14} />
          </span>
          Back to overview
        </button>
      )}

      <div className="pt-zoom" role="group" aria-label="Zoom" style={rightInset ? { right: rightInset + 14 } : undefined}>
        <button type="button" className="pt-zoom__btn" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.2, center.x, center.y)} disabled={view.k <= MIN_K + 1e-3}>
          <IconMinus size={16} />
        </button>
        <button type="button" className="pt-zoom__value" aria-label={`Zoom ${Math.round(view.k * 100)}%. Reset to 100%`} onClick={() => zoomAt(1 / view.k, center.x, center.y)}>
          {Math.round(view.k * 100)}%
        </button>
        <button type="button" className="pt-zoom__btn" aria-label="Zoom in" onClick={() => zoomAt(1.2, center.x, center.y)} disabled={view.k >= MAX_K - 1e-3}>
          <IconPlus size={16} />
        </button>
        <span className="pt-zoom__sep" aria-hidden="true" />
        <button type="button" className="pt-zoom__btn" aria-label="Fit to screen" onClick={fit}>
          <IconFit size={16} />
        </button>
      </div>
    </div>
  );
}
