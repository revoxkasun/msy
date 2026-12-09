import './patients.css';
import { useEffect, useMemo, useRef, useState, type HTMLAttributes } from 'react';
import { useNow } from '../../components/useNow';
import { PatientCanvas, type CanvasAdd } from './Canvas';
import { Modal } from './Modal';
import { PatientAvatar } from './PatientAvatar';
import { MinionOrb } from './MinionOrb';
import { accessFor, forAccess } from './access';
import type { Role } from '../../os/roles';
import { isMine, seedPatients, SPECIALTY_LABEL, type EOC, type Patient, type Touchpoint, emptyProfile, PEOPLE } from './data';
import { eocDoc, newId, patientDoc, recordKey, today, tpDoc, type RecordDoc, type RecordRef } from './records';
import { RecordView } from './RecordView';
import { TilesView } from './TilesView';
import { emptyTileData, loadLayout, saveLayout, type Layout, type TileData } from './tiles';
import { MinionPanel, type CaraCanvas, type CaraRecord } from './Minion';
import { applyEdit } from './recordEdits';
import type { Draft } from './minion';
import {
  IconCaret,
  IconClose,
  IconExport,
  IconLink,
  IconPerson,
  IconPin,
  IconPlus,
  IconSearch,
  IconUnpin,
} from './icons';
import { MenuButton } from './Menu';

export type ExportFormat = 'PDF' | 'PNG' | 'CSV' | 'HTML' | 'Markdown' | 'Print';

interface Props {
  /** Drag the window by the sidebar header (the window's title bar). */
  dragHandlers: HTMLAttributes<HTMLElement>;
  onClose: () => void;
  /** The green light: full screen and back. */
  maximized?: boolean;
  onMaximize?: () => void;
  /** What the person does: the canvas, record and Cara show what that role needs. */
  role?: Role;
  /** Tiles (the default) or the map of episodes and touchpoints. */
  initialView?: 'tiles' | 'map';
}

/** Time a refresh takes in the demo. */
const REFRESH_MS = 900;
/** Time an export takes in the demo. */
const EXPORT_MS = 1600;
const AUTO_REFRESH_MS = 60_000;


interface ToastState {
  id: number;
  message: string;
  busy?: boolean;
  onCancel?: () => void;
}

type Dialog = { kind: 'info' } | { kind: 'share' } | null;

/* ------------------------------------------------------------------ */

function Spinner() {
  return <span className="pt-spinner" aria-hidden="true" />;
}

/* ------------------------------------------------------------------ */

/** Matches a search: name, MRN or location. */
function matches(p: Patient, q: string) {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const digits = query.replace(/\s/g, '');
  return (
    [p.name, p.location].some((v) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(query.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) ||
    (/^\d+$/.test(digits) && p.mrn.replace(/\s/g, '').includes(digits))
  );
}

/** Every patient, pinned first, filtered by the search. */
function PatientList({
  patients,
  query,
  selectedId,
  onSelect,
  onTogglePin,
}: {
  patients: Patient[];
  query: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onTogglePin: (id: string) => void;
}) {
  // Pinned first, then the rest in the order they were added.
  const shown = patients.filter((p) => matches(p, query)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.createdAt - b.createdAt);
  return (
    <section className="pt-nav__section" aria-label="All patients">
      {/* No heading; only a count while searching. */}
      {query.trim() && <h2 className="pt-nav__heading">{shown.length} found</h2>}
      {shown.length === 0 && <p className="pt-nav__empty">No patients match “{query.trim()}”.</p>}
      <ul className="pt-nav__list">
        {shown.map((p) => (
          <li key={p.id} className={`pt-nav__item${p.id === selectedId ? ' is-active' : ''}`}>
            <button type="button" className="pt-nav__link" aria-current={p.id === selectedId ? 'page' : undefined} onClick={() => onSelect(p.id)}>
              <span className="pt-nav__icon">
                <PatientAvatar patient={p} size="dot" />
              </span>
              <span className="pt-nav__name">{p.name}</span>
            </button>
            {p.pinned && (
              <button type="button" className="pt-nav__pin" aria-label={`Unpin ${p.name}`} title="Unpin" onClick={() => onTogglePin(p.id)}>
                <IconPin size={16} className="pt-nav__pin-on" />
                <IconUnpin size={16} className="pt-nav__pin-off" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function InfoDialog({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const [tab, setTab] = useState<'details' | 'people' | 'content'>('details');
  const owner = patient.owner === 'me' ? 'You' : patient.owner.name;
  return (
    <Modal title={`${patient.name} · Info`} onClose={onClose}>
      <div className="pt-segmented pt-segmented--small" role="tablist" aria-label="Info sections">
        {(['details', 'people', 'content'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`pt-segmented__tab${tab === t ? ' is-active' : ''}`} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="pt-modal__body" role="tabpanel">
        {tab === 'details' && (
          <dl className="pt-facts">
            <dt>Location</dt>
            <dd>{patient.location}</dd>
            <dt>Owner</dt>
            <dd>{owner}</dd>
            <dt>Age</dt>
            <dd>
              {patient.age} · {patient.sex}
            </dd>
            <dt>MRN</dt>
            <dd>{patient.mrn}</dd>
          </dl>
        )}
        {tab === 'people' && (
          <ul className="pt-people">
            {patient.careTeam.map((p) => (
              <li key={p.id}>
                <img className="pt-avatar" src={p.avatar} alt="" />
                <span>
                  <strong>{p.name}</strong>
                  <span>{p.role}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === 'content' && (
          <ul className="pt-content-list">
            {patient.eocs.map((e) => (
              <li key={e.id}>
                <span>{e.title}</span>
                <span>
                  {SPECIALTY_LABEL[e.specialty]} · {e.touchpoints.length} touchpoints
                </span>
              </li>
            ))}
            {!patient.eocs.length && <li>No episodes of care yet</li>}
          </ul>
        )}
      </div>
    </Modal>
  );
}

function ShareDialog({ patient, onClose, onCopy }: { patient: Patient; onClose: () => void; onCopy: () => void }) {
  return (
    <Modal title={`Share ${patient.name}`} onClose={onClose}>
      <div className="pt-modal__body">
        <p className="pt-modal__lead">People on the care team can see this card. Only you can change it.</p>
        <ul className="pt-people">
          {patient.careTeam.map((p) => (
            <li key={p.id}>
              <img className="pt-avatar" src={p.avatar} alt="" />
              <span>
                <strong>{p.name}</strong>
                <span>{p.role}</span>
              </span>
              <span className="pt-people__access">Can view</span>
            </li>
          ))}
        </ul>
      </div>
      <footer className="pt-modal__footer">
        <button type="button" className="pt-button" onClick={onCopy}>
          <IconLink size={18} />
          Copy link
        </button>
        <button type="button" className="pt-button pt-button--primary" onClick={onClose}>
          Done
        </button>
      </footer>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ */

/** A person-summary line opens just its cards, in a drawer at the right of the canvas. */
const DRAWERS: Record<string, { title: string; ids: string[] }> = {
  contact: { title: 'Details & contact', ids: ['person', 'contact'] },
  billing: { title: 'Billing', ids: ['billing'] },
  covers: { title: 'Covers', ids: ['covers'] },
  notes: { title: 'Notes', ids: ['notes'] },
  scripts: { title: 'Scripts & results', ids: ['scripts', 'results'] },
  contacts: { title: 'Contacts & addresses', ids: ['contacts', 'addresses'] },
};
const drawerFor = (section: string) => Object.keys(DRAWERS).find((k) => DRAWERS[k].ids.includes(section)) ?? null;

export function PatientsApp({ dragHandlers, onClose, maximized = false, onMaximize, role, initialView = 'tiles' }: Props) {
  const access = useMemo(() => accessFor(role), [role]);
  // Tiles is the main layout; the map shows every episode and touchpoint at once.
  const [view, setView] = useState<'tiles' | 'map'>(initialView);
  const [layout, setLayout] = useState<Layout>(() => loadLayout(access.role));
  useEffect(() => setLayout(loadLayout(access.role)), [access.role]);
  const changeLayout = (fn: (l: Layout) => Layout) =>
    setLayout((l) => {
      const next = fn(l);
      saveLayout(access.role, next);
      return next;
    });
  const [tileData, setTileData] = useState<Record<string, TileData>>({});
  const [customising, setCustomising] = useState(false);
  const now = useNow(15_000).getTime();
  const [patients, setPatients] = useState<Patient[]>(seedPatients);
  const [selectedId, setSelectedId] = useState<string | null>('amara');
  /** The episode showing its touchpoints on each patient's canvas ('' or unset: none, the person comes first). */
  const [openEoc, setOpenEoc] = useState<Record<string, string>>({});
  /** A record open on the canvas, its cards beside the card it belongs to. */
  const [inline, setInline] = useState<RecordRef | null>(null);
  /** Record pages keep their layout and edits while the app is open. */
  const [docs, setDocs] = useState<Record<string, RecordDoc>>({});
  const [renaming, setRenaming] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [minionOpen, setMinionOpen] = useState(false);
  // Cara is there only for roles that work with episodes.
  const caraOpenFor = (on: boolean) => on && access.cara;
  /** Cara on the canvas: the card she is reading, her draft, and the touchpoint she just added. */
  const [caraScan, setCaraScan] = useState<string | null>(null);
  const [caraGhost, setCaraGhost] = useState<Draft | null>(null);
  const [caraGhostEoc, setCaraGhostEoc] = useState<EOC | null>(null);
  const [caraGlow, setCaraGlow] = useState<string | null>(null);
  // On an open record: the card Cara is working on, and the one she just changed.
  const [caraFocus, setCaraFocus] = useState<string | null>(null);
  // The person-summary drawer: which line is open, or none.
  const [drawer, setDrawer] = useState<string | null>(null);
  const [caraChanged, setCaraChanged] = useState<{ id: string; n: number } | null>(null);
  const [caraWorking, setCaraWorking] = useState(false);
  /** How much of the window Cara's panel covers on a small screen. */
  const [panelCover, setPanelCover] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [, setRefresh] = useState<Record<string, number>>({});
  const [refreshing, setRefreshing] = useState<Record<string, true>>({});
  const timers = useRef<number[]>([]);
  const shell = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  };

  const patient = patients.find((p) => p.id === selectedId) ?? null;
  const [query, setQuery] = useState('');

  const update = (id: string, patch: Partial<Patient> | ((p: Patient) => Partial<Patient>)) =>
    setPatients((list) => list.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)));

  /* ---------- toasts ---------- */

  const showToast = (message: string, extra: Partial<ToastState> = {}) => {
    const id = nextId.current++;
    setToast({ id, message, ...extra });
    if (!extra.busy) later(() => setToast((t) => (t?.id === id ? null : t)), 2800);
    return id;
  };

  const runExport = (format: ExportFormat, what: string) => {
    if (format === 'Print') {
      showToast(`Preparing ${what} to print…`, { busy: true });
      later(() => showToast(`${what} sent to the printer`), EXPORT_MS);
      return;
    }
    const article = format === 'HTML' ? 'an' : 'a';
    let cancelled = false;
    const done = later(() => {
      if (!cancelled) showToast(`${format} exported to your device`);
    }, EXPORT_MS);
    showToast(`Generating ${article} ${format}…`, {
      busy: true,
      onCancel: () => {
        cancelled = true;
        clearTimeout(done);
        showToast('Export cancelled');
      },
    });
  };

  /* ---------- refresh ---------- */

  const refreshCard = (p: Patient) => {
    const key = p.id;
    if (refreshing[key]) return;
    setRefreshing((r) => ({ ...r, [key]: true }));
    later(() => {
      setRefreshing(({ [key]: _, ...rest }) => rest);
      setRefresh((r) => ({ ...r, [key]: Date.now() }));
    }, REFRESH_MS);
  };

  // Auto refresh: the whole card, once a minute, while it is open.
  const auto = patient && autoRefresh[patient.id];
  useEffect(() => {
    if (!auto || !patient) return;
    const t = setInterval(() => refreshCard(patient), AUTO_REFRESH_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, patient?.id]);

  /* ---------- card actions ---------- */

  const select = (id: string) => {
    setSelectedId(id);
    setRenaming(false);
    setInline(null);
  };

  const togglePin = (id: string) => {
    const p = patients.find((x) => x.id === id)!;
    update(id, { pinned: !p.pinned });
    showToast(p.pinned ? `${p.name} unpinned` : `${p.name} pinned`);
  };

  const newCard = () => {
    const id = `new-${nextId.current++}`;
    const card: Patient = {
      id,
      name: 'New patient',
      age: 0,
      sex: 'Female',
      mrn: 'Not assigned',
      location: 'Not admitted',
      status: 'outpatient',
      allergies: [],
      summary: 'No notes yet.',
      tags: [],
      pinned: false,
      owner: 'me',
      careTeam: [],
      eocs: [],
      profile: emptyProfile(),
      createdAt: Date.now(),
    };
    setPatients((list) => [...list, card]);
    select(id);
    setRenaming(true);
  };

  const duplicate = (p: Patient) => {
    const id = `${p.id}-copy-${nextId.current++}`;
    setPatients((list) => [...list, { ...p, id, name: `${p.name} (copy)`, owner: 'me', pinned: false, createdAt: Date.now() }]);
    select(id);
    showToast(`Duplicated ${p.name}`);
  };

  const trash = (p: Patient) => {
    const rest = patients.filter((x) => x.id !== p.id);
    setPatients(rest);
    setSelectedId(rest.find(isMine)?.id ?? rest[0]?.id ?? null);
    setInline(null);
    showToast(`${p.name} moved to Trash`);
  };

  const owned = patient ? isMine(patient) : false;

  const titleItems = patient
    ? [
        { label: 'Info', onSelect: () => setDialog({ kind: 'info' }) },
        { label: 'Rename', onSelect: () => setRenaming(true), disabled: !owned },
        { label: patient.pinned ? 'Unpin' : 'Pin', onSelect: () => togglePin(patient.id) },
        { label: 'Share', onSelect: () => setDialog({ kind: 'share' }), disabled: !owned },
        { divider: true as const },
        { label: 'Auto refresh', checked: !!autoRefresh[patient.id], onSelect: () => setAutoRefresh((a) => ({ ...a, [patient.id]: !a[patient.id] })) },
        { label: 'Export as PDF', onSelect: () => runExport('PDF', patient.name) },
        { label: 'Duplicate', onSelect: () => duplicate(patient) },
        { divider: true as const },
        { label: 'Move to Trash', onSelect: () => trash(patient), danger: true, disabled: !owned },
      ]
    : [];

  const exportItems = (['PDF', 'HTML', 'Markdown', 'CSV', 'Print'] as const).map((f) => ({
    label: f === 'Print' ? 'Print' : `Export as ${f}`,
    onSelect: () => patient && runExport(f, patient.name),
  }));

  /** The episode showing its touchpoints. None at first: the canvas starts with the person. */
  const eocId = patient ? openEoc[patient.id] || null : null;
  /* ---------- record pages ---------- */

  const updateEoc = (pid: string, eid: string, patch: Partial<EOC>) => update(pid, (p) => ({ eocs: p.eocs.map((e) => (e.id === eid ? { ...e, ...patch } : e)) }));
  const updateTp = (pid: string, eid: string, tid: string, patch: Partial<Touchpoint>) =>
    update(pid, (p) => ({ eocs: p.eocs.map((e) => (e.id === eid ? { ...e, touchpoints: e.touchpoints.map((t) => (t.id === tid ? { ...t, ...patch } : t)) } : e)) }));

  /** Every record opens on the canvas: a touchpoint's cards beside its touchpoints, an episode's and the person's beside the episodes. */
  const openRecord = (r: RecordRef | null) => {
    if (r && patient) setOpenEoc((o) => ({ ...o, [patient.id]: r.kind === 'tp' ? r.eocId : '' }));
    setInline(r);
  };
  /** Added from a double-click on the canvas: it opens there, ready to fill in. */
  const addFromCanvas = (a: CanvasAdd) => {
    if (!patient) return;
    if (a.kind === 'section') return openRecord({ kind: 'patient', focus: a.id, add: Date.now() });
    // Touchpoints and episodes land on the canvas, with a glow; click them for their cards.
    const glow = (id: string) => {
      setCaraGlow(id);
      later(() => setCaraGlow((g) => (g === id ? null : g)), 2600);
    };
    setInline(null);
    if (a.kind === 'tp') {
      const eoc = patient.eocs.find((e) => e.id === a.eocId);
      if (!eoc) return;
      const t: Touchpoint = { id: `t-new-${newId()}`, kind: a.tpKind, title: a.title, detail: `${a.when}, added by you`, status: 'scheduled', when: a.when, by: eoc.lead };
      updateEoc(patient.id, eoc.id, { touchpoints: [...eoc.touchpoints, t] });
      setOpenEoc((o) => ({ ...o, [patient.id]: eoc.id }));
      glow(t.id);
      return showToast(`${a.title} added to ${eoc.title}`);
    }
    const e: EOC = {
      id: `e-new-${newId()}`,
      title: a.title,
      specialty: a.specialty,
      lead: PEOPLE[a.leadId as keyof typeof PEOPLE] ?? PEOPLE.nadia,
      status: 'active',
      summary: `Opened ${today()}`,
      since: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
      touchpoints: [],
    };
    update(patient.id, (p) => ({ eocs: [e, ...p.eocs] }));
    setOpenEoc((o) => ({ ...o, [patient.id]: '' }));
    glow(e.id);
    showToast(`${a.title} created`);
  };

  /** What Cara does on the open patient's canvas. */
  const cara: CaraCanvas = {
    scan: setCaraScan,
    select: (id) => {
      if (!patient) return;
      setOpenEoc((o) => ({ ...o, [patient.id]: id ?? '' }));
      setInline(null);
    },
    ghost: setCaraGhost,
    ghostEoc: setCaraGhostEoc,
    addEoc: (e) => {
      if (!patient) return;
      update(patient.id, (p) => ({ eocs: [e, ...p.eocs] }));
      // The new episode shows its first touchpoint.
      setOpenEoc((o) => ({ ...o, [patient.id]: e.id }));
      setCaraGlow(e.id);
      later(() => setCaraGlow((g) => (g === e.id ? null : g)), 2600);
      showToast(`${e.title} opened`);
    },
    working: (on) => {
      // Cara works on the map, so the person can watch her.
      if (on) setView('map');
      setCaraWorking(on);
    },
    add: (d) => {
      if (!patient) return;
      const eoc = patient.eocs.find((x) => x.id === d.eocId);
      if (!eoc) return;
      updateEoc(patient.id, eoc.id, { touchpoints: [...eoc.touchpoints, d.tp] });
      setOpenEoc((o) => ({ ...o, [patient.id]: eoc.id }));
      setCaraGlow(d.tp.id);
      later(() => setCaraGlow((g) => (g === d.tp.id ? null : g)), 2600);
    },
    open: (r) => openRecord(r),
  };


  /** A record's cards: kept once made, so their layout and edits stay. */
  const docFor = (record: RecordRef | null): RecordDoc | undefined => {
    if (!patient || !record) return undefined;
    const key = recordKey(patient.id, record);
    if (docs[key]) return docs[key];
    if (record.kind === 'patient') return patientDoc(patient);
    const eoc = patient.eocs.find((e) => e.id === record.eocId);
    if (!eoc) return undefined;
    if (record.kind === 'eoc') return eocDoc(patient, eoc);
    const tp = eoc.touchpoints.find((t) => t.id === record.tpId);
    return tp ? tpDoc(patient, eoc, tp) : undefined;
  };
  // An episode or touchpoint stays open only for roles that see episodes.
  const inlineRef = inline && (access.episodes || inline.kind === 'patient') ? inline : null;
  const inlineDoc = docFor(inlineRef);
  useEffect(() => {
    if (inlineDoc && !docs[inlineDoc.key]) setDocs((d) => ({ ...d, [inlineDoc.key]: inlineDoc }));
  }, [inlineDoc, docs]);
  // The drawer shows the person's record, a few cards of it.
  const drawerDoc = docFor(drawer && patient ? { kind: 'patient' } : null);
  useEffect(() => {
    if (drawerDoc && !docs[drawerDoc.key]) setDocs((d) => ({ ...d, [drawerDoc.key]: drawerDoc }));
  }, [drawerDoc, docs]);
  // A record's layer, or another patient, closes it.
  useEffect(() => {
    if (inline) setDrawer(null);
  }, [inline]);
  useEffect(() => setDrawer(null), [patient?.id]);
  // A click anywhere outside the drawer closes it, except in Cara's chat (she works on it) and dialogs or menus over it.
  useEffect(() => {
    if (!drawer) return;
    const away = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest || el.closest('.pt-drawer, .pt-minion-panel, .pt-minion, .pt-modal-scrim, [role="menu"], .pt-toast')) return;
      setDrawer(null);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [drawer]);

  const openDrawer = (focus: string) => {
    setInline(null);
    setDrawer(focus);
    setCaraFocus(null);
    if (access.cara) setMinionOpen(true);
  };

  const inlineTitle = !patient || !inline ? '' : inline.kind === 'patient' ? patient.name : inline.kind === 'eoc' ? patient.eocs.find((e) => e.id === inline.eocId)?.title ?? '' : patient.eocs.find((e) => e.id === inline.eocId)?.touchpoints.find((t) => t.id === inline.tpId)?.title ?? '';

  const layerOpen = !!(patient && inline && inlineDoc && inlineRef);
  // The layer takes focus when it opens, so Esc closes it.
  const layerRef = useRef<HTMLDivElement>(null);
  const layerKey = layerOpen ? inlineDoc!.key : null;
  useEffect(() => {
    if (layerKey) layerRef.current?.focus({ preventScroll: true });
    setCaraFocus(null);
    // Cara comes along: her chat opens beside the record.
    if (layerKey && access.cara) setMinionOpen(true);
  }, [layerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Cara on the open record: she reads it and proposes changes; applied, they land here. */
  const profileDoc = patient ? docs[recordKey(patient.id, { kind: 'patient' })] ?? patientDoc(patient) : undefined;
  const caraFor = (where: 'record' | 'canvas'): CaraRecord | null => {
    if (!patient) return null;
    const layer = where === 'record' && layerOpen && inlineDoc && inlineRef;
    const ref: RecordRef | null = layer ? inlineRef : where === 'canvas' || (drawer && drawerDoc) ? { kind: 'patient' } : null;
    const doc = layer ? inlineDoc : where === 'canvas' ? profileDoc : drawer ? drawerDoc : undefined;
    if (!ref || !doc) return null;
    return {
      // One key for the drawer, whichever card it shows: Cara keeps working when it turns.
      key: layer ? doc.key : where === 'canvas' ? `${doc.key}#canvas` : `${doc.key}#drawer`,
      title: layer || where === 'canvas' ? undefined : `${patient.name.split(' ')[0]}’s ${DRAWERS[drawer!].title.toLowerCase()}`,
      only: layer || where === 'canvas' ? undefined : DRAWERS[drawer!].ids,
      ctx: { patient, record: ref, doc: forAccess(doc, access), prescribe: access.prescribe },
      readOnly: !owned,
      focus: (id) => {
        setCaraFocus(id);
        // Cara works on a card the drawer doesn't show: the drawer turns to it.
        if (id && !layer && where !== 'canvas' && !DRAWERS[drawer!].ids.includes(id)) {
          const next = drawerFor(id);
          if (next) setDrawer(next);
        }
      },
      apply: (prop) => {
        const fx = applyEdit(prop, { patient, record: ref });
        const key = doc.key;
        if (fx.doc) setDocs((d) => ({ ...d, [key]: fx.doc!(d[key] ?? doc) }));
        if (fx.patient) update(patient.id, fx.patient);
        if (ref.kind !== 'patient') {
          if (fx.eoc) updateEoc(patient.id, ref.eocId, fx.eoc);
          if (fx.tp && ref.kind === 'tp') updateTp(patient.id, ref.eocId, ref.tpId, fx.tp);
        }
        if (fx.close) setInline(null);
        if (prop.edit.op === 'deleteEoc' || prop.edit.op === 'deleteTp') showToast(`${prop.before} deleted`);
        else if (where === 'canvas') showToast(`${prop.label} · ${prop.after}`);
        if (!fx.close) setCaraChanged((c) => ({ id: prop.section, n: (c?.n ?? 0) + 1 }));
      },
    };
  };
  const caraRecord = caraFor('record');
  const caraPerson = caraRecord ? null : caraFor('canvas');

  const cardRefreshing = patient ? !!refreshing[patient.id] : false;

  return (
    <div className="pt-shell" ref={shell}>
    <div className="pt-app">
      {/* ---------------- sidebar ---------------- */}
      <aside className="pt-sidebar" aria-label="Patients" aria-hidden={layerOpen || undefined}>
        <div className="pt-sidebar__glass" aria-hidden="true" />
        <div className="pt-sidebar__drag" {...dragHandlers}>
          <div className="pt-traffic">
            <button type="button" className="pt-traffic__light pt-traffic__light--close" aria-label="Close Patients" onClick={onClose} />
            <span className="pt-traffic__light pt-traffic__light--min" aria-hidden="true" />
            <button
              type="button"
              className="pt-traffic__light pt-traffic__light--max"
              aria-label={maximized ? 'Exit full screen' : 'Enter full screen'}
              aria-pressed={maximized}
              title={maximized ? 'Exit full screen' : 'Enter full screen'}
              onClick={onMaximize}
              disabled={!onMaximize}
            />
          </div>
          <div className="pt-sidebar__header">
            <h1 className="pt-sidebar__title">Patients</h1>
            <button type="button" className="pt-add" aria-label="New patient card" title="New patient card" onClick={newCard}>
              <IconPlus size={16} />
            </button>
          </div>
        </div>
        <div className="pt-search" role="search">
          <IconSearch size={16} />
          <input
            type="search"
            className="pt-search__input"
            placeholder="Search patients"
            aria-label="Search patients"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && query && (e.stopPropagation(), setQuery(''))}
          />
          {query && (
            <button type="button" className="pt-search__clear" aria-label="Clear search" onClick={() => setQuery('')}>
              <IconClose size={12} />
            </button>
          )}
        </div>
        <nav className="pt-nav" aria-label="Patient cards">
          <PatientList patients={patients} query={query} selectedId={selectedId} onSelect={select} onTogglePin={togglePin} />
        </nav>
        {access.cara && (
        <button type="button" className={`pt-minion${minionOpen ? ' is-open' : ''}`} aria-expanded={minionOpen} aria-label="Cara, Care Minion. Open chat" onClick={() => setMinionOpen(!minionOpen)}>
          <MinionOrb size={32} className="pt-minion__avatar" />
          <span className="pt-minion__text">
            <strong>Cara</strong>
            <span>Care Minion</span>
          </span>
        </button>
        )}
      </aside>

      {/* ---------------- card ---------------- */}
      <div className="pt-main" aria-hidden={layerOpen || undefined}>
        {!patient ? (
          <div className="pt-empty">
            <div className="pt-empty__art" aria-hidden="true">
              <IconPerson size={40} />
            </div>
            <h2>Add your first patient</h2>
            <p>See a patient, their episodes of care and every touchpoint on one canvas.</p>
            <div className="pt-empty__actions">
              <button type="button" className="pt-button pt-button--primary" onClick={newCard}>
                <IconPlus size={16} />
                New patient card
              </button>
            </div>
          </div>
        ) : (
          <>
            <header className="pt-header" {...dragHandlers}>
              <div className="pt-header__top">
                <div className="pt-header__info">
                  <div className="pt-title-row">
                    {renaming && owned ? (
                      <input
                        className="pt-title-input"
                        aria-label="Patient card name"
                        defaultValue={patient.name}
                        autoFocus
                        onFocus={(e) => e.currentTarget.select()}
                        onBlur={(e) => {
                          const v = e.currentTarget.value.trim();
                          if (v) update(patient.id, { name: v });
                          setRenaming(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                          if (e.key === 'Escape') {
                            e.currentTarget.value = patient.name;
                            e.currentTarget.blur();
                          }
                        }}
                      />
                    ) : (
                      <h2 className="pt-title">{patient.name}</h2>
                    )}
                    <MenuButton label={`${patient.name} menu`} items={titleItems} className="pt-icon-btn pt-icon-btn--caret">
                      <IconCaret size={20} />
                    </MenuButton>
                    <button
                      type="button"
                      className={`pt-icon-btn pt-pin${patient.pinned ? ' is-pinned' : ''}`}
                      aria-label={patient.pinned ? `Unpin ${patient.name}` : `Pin ${patient.name}`}
                      aria-pressed={patient.pinned}
                      onClick={() => togglePin(patient.id)}
                    >
                      <IconPin size={20} />
                    </button>
                  </div>
                  <div className="pt-subtitle">
                    <span className="pt-subtitle__location">{patient.location}</span>
                    {autoRefresh[patient.id] && <span className="pt-chip">Auto refresh</span>}
                  </div>
                </div>
                <div className="pt-header__actions">
                  <div className="pt-viewtoggle" role="group" aria-label="View">
                    <button type="button" className={view === 'tiles' ? 'is-on' : undefined} aria-pressed={view === 'tiles'} onClick={() => setView('tiles')}>
                      Tiles
                    </button>
                    <button type="button" className={view === 'map' ? 'is-on' : undefined} aria-pressed={view === 'map'} onClick={() => setView('map')}>
                      Map
                    </button>
                  </div>
                  <MenuButton label="Export" items={exportItems} align="right" className="pt-round-btn">
                    <IconExport size={18} />
                  </MenuButton>
                </div>
              </div>
            </header>

              {view === 'tiles' ? (
                <TilesView
                  patient={patient}
                  profile={forAccess(docs[recordKey(patient.id, { kind: 'patient' })] ?? patientDoc(patient), access)}
                  access={access}
                  readOnly={!owned}
                  layout={layout}
                  onLayout={changeLayout}
                  data={tileData[patient.id] ?? emptyTileData()}
                  onData={(fn) => setTileData((t) => ({ ...t, [patient.id]: fn(t[patient.id] ?? emptyTileData()) }))}
                  customising={customising}
                  onCustomising={setCustomising}
                  onOpenRecord={openRecord}
                  onOpenDrawer={openDrawer}
                  onShowMap={() => setView('map')}
                  onToast={showToast}
                />
              ) : (
              <PatientCanvas
                patient={!access.episodes ? { ...patient, eocs: [] } : caraOpenFor(minionOpen) && caraGhostEoc ? { ...patient, eocs: [caraGhostEoc, ...patient.eocs] } : patient}
                ghostEocId={caraOpenFor(minionOpen) ? caraGhostEoc?.id ?? null : null}
                access={access}
                profile={forAccess(docs[recordKey(patient.id, { kind: 'patient' })] ?? patientDoc(patient), access)}
                selectedId={eocId}
                onSelect={(id) => {
                  setOpenEoc((o) => ({ ...o, [patient.id]: id ?? '' }));
                  setInline(null);
                }}
                onOpen={(eid, tid) => openRecord(tid ? { kind: 'tp', eocId: eid, tpId: tid } : { kind: 'eoc', eocId: eid })}
                onOpenProfile={(focus) => (focus && DRAWERS[focus] ? openDrawer(focus) : openRecord({ kind: 'patient', focus }))}
                busy={cardRefreshing}
                scanId={caraOpenFor(minionOpen) ? caraScan : null}
                ghost={caraOpenFor(minionOpen) ? caraGhost : null}
                glowId={caraGlow}
                generating={caraOpenFor(minionOpen) && caraWorking}
                rightInset={caraOpenFor(minionOpen) ? panelCover : 0}
                onAdd={owned ? addFromCanvas : undefined}
              />
              )}
              {drawer && drawerDoc && (
                <aside
                  className="pt-drawer"
                  key={drawer}
                  role="complementary"
                  aria-label={`${DRAWERS[drawer].title} drawer`}
                  style={minionOpen && panelCover ? { right: panelCover } : undefined}
                >
                  <RecordView
                    variant="drawer"
                    only={DRAWERS[drawer].ids}
                    drawerTitle={DRAWERS[drawer].title}
                    patient={patient}
                    record={{ kind: 'patient' }}
                    doc={forAccess(drawerDoc, access)}
                    prescribe={access.prescribe}
                    now={now}
                    readOnly={!owned}
                    onDoc={(fn) => setDocs((d) => ({ ...d, [drawerDoc.key]: fn(d[drawerDoc.key] ?? drawerDoc) }))}
                    onUpdateEoc={(eid, patch) => updateEoc(patient.id, eid, patch)}
                    onUpdateTp={(eid, tid, patch) => updateTp(patient.id, eid, tid, patch)}
                    onUpdatePatient={(patch) => update(patient.id, () => patch)}
                    onOpen={openRecord}
                    onBack={() => setDrawer(null)}
                    caraFocus={minionOpen ? caraFocus : null}
                    changed={caraChanged}
                  />
                </aside>
              )}
          </>
        )}
      </div>


      {/* ---------------- an episode, touchpoint or record: a second layer over the window ---------------- */}
      {patient && inline && inlineDoc && inlineRef && (
        <div className="pt-layer" key={inlineDoc.key} style={minionOpen && panelCover ? { right: panelCover } : undefined} role="dialog" aria-label={`${inlineTitle} details`} tabIndex={-1} ref={layerRef}
          onKeyDown={(e) => e.key === 'Escape' && e.target === e.currentTarget && setInline(null)}>
          <RecordView
            variant="layer"
            patient={patient}
            record={inlineRef}
            doc={forAccess(inlineDoc, access)}
            prescribe={access.prescribe}
            now={now}
            readOnly={!owned}
            onDoc={(fn) => setDocs((d) => ({ ...d, [inlineDoc.key]: fn(d[inlineDoc.key] ?? inlineDoc) }))}
            onUpdateEoc={(eid, patch) => updateEoc(patient.id, eid, patch)}
            onUpdateTp={(eid, tid, patch) => updateTp(patient.id, eid, tid, patch)}
            onUpdatePatient={(patch) => update(patient.id, () => patch)}
            onOpen={openRecord}
            onBack={() => setInline(null)}
            barHandlers={dragHandlers}
            caraFocus={minionOpen ? caraFocus : null}
            changed={caraChanged}
            actions={
              access.cara && (
                <button type="button" className={`pt-layer__cara${minionOpen ? ' is-open' : ''}`} aria-expanded={minionOpen} aria-label="Cara, Care Minion. Open chat" title="Cara" onClick={() => setMinionOpen(!minionOpen)}>
                  <MinionOrb size={22} />
                </button>
              )
            }
            chrome={
              <div className="pt-traffic pt-traffic--inline">
                <button type="button" className="pt-traffic__light pt-traffic__light--close" aria-label="Close Patients" onClick={onClose} />
                <span className="pt-traffic__light pt-traffic__light--min" aria-hidden="true" />
                <button
                  type="button"
                  className="pt-traffic__light pt-traffic__light--max"
                  aria-label={maximized ? 'Exit full screen' : 'Enter full screen'}
                  aria-pressed={maximized}
                  onClick={onMaximize}
                  disabled={!onMaximize}
                />
              </div>
            }
          />
        </div>
      )}

      {toast && (
        <div className="pt-toast" role="status" key={toast.id}>
          {toast.busy && <Spinner />}
          <span>{toast.message}</span>
          {toast.onCancel && (
            <button type="button" className="pt-toast__action" onClick={toast.onCancel}>
              Cancel
            </button>
          )}
        </div>
      )}

      {patient && dialog?.kind === 'info' && <InfoDialog patient={patient} onClose={() => setDialog(null)} />}
      {patient && dialog?.kind === 'share' && (
        <ShareDialog
          patient={patient}
          onClose={() => setDialog(null)}
          onCopy={() => {
            setDialog(null);
            showToast('Link copied');
          }}
        />
      )}
    </div>
      {minionOpen && access.cara && (
        <MinionPanel
          key={patient?.id ?? 'none'}
          patient={patient}
          readOnly={!owned}
          canvas={cara}
          shell={shell}
          onCover={setPanelCover}
          onClose={() => setMinionOpen(false)}
          record={caraRecord}
          person={caraPerson}
        />
      )}
    </div>
  );
}
