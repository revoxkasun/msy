/**
 * The patient as tilesets of cards: Inbox, Personal details, Contact details,
 * Insurance, Fees and payments, and EoCs and touchpoints. Tilesets can be hidden,
 * and tiles added from a library, by clicking or dragging them in.
 */
import { useState, type DragEvent, type ReactNode } from 'react';
import type { Access } from './access';
import { Highlighted, KIND_LABEL } from './Canvas';
import { money, needsYou, SPECIALTY_LABEL, type EOC, type Patient, type Touchpoint } from './data';
import { IconAlertCircle, IconArrow, IconChat, IconClose, IconGrid, IconMail, IconMore, IconPhone, IconPlus } from './icons';
import { MenuButton } from './Menu';
import { PatientAvatar } from './PatientAvatar';
import { totals, type RecordDoc, type RecordRef, type Tone } from './records';
import {
  CATALOG,
  currentEoc,
  inboxFor,
  TILE_KINDS,
  tileId,
  TILESETS,
  tilesetAllowed,
  type AddedTile,
  type Entry,
  type Layout,
  type TileData,
  type TileKind,
  type TilesetId,
} from './tiles';

interface Props {
  patient: Patient;
  /** The person's record, as the drawer shows it: covers, invoices, notes. */
  profile: RecordDoc;
  access: Access;
  readOnly: boolean;
  layout: Layout;
  onLayout: (fn: (l: Layout) => Layout) => void;
  data: TileData;
  onData: (fn: (d: TileData) => TileData) => void;
  customising: boolean;
  onCustomising: (on: boolean) => void;
  onOpenRecord: (r: RecordRef) => void;
  onOpenDrawer: (id: string) => void;
  onShowMap: () => void;
  onToast: (message: string) => void;
}

const DRAG_TYPE = 'application/x-pt-tile';
const TP_TONE: Record<Touchpoint['status'], [Tone, string]> = { done: ['green', 'Done'], scheduled: ['blue', 'Scheduled'], review: ['red', 'Review'] };
const PRIORITY: Record<string, [Tone, string]> = { high: ['red', 'High'], medium: ['amber', 'Medium'], low: ['grey', 'Upcoming'] };

function Pill({ tone = 'grey', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pt-pill pt-pill--${tone}`}>{children}</span>;
}

/** A card in a tileset. `onOpen` makes its header a way into the full detail. */
function Tile({ title, wide, onOpen, openLabel, onRemove, children, className = '' }: { title: string; wide?: boolean; onOpen?: () => void; openLabel?: string; onRemove?: () => void; children: ReactNode; className?: string }) {
  return (
    <article className={`pt-tile${wide ? ' pt-tile--wide' : ''} ${className}`} aria-label={title}>
      <header className="pt-tile__head">
        <span className="pt-tile__title">{title}</span>
        {onOpen && (
          <button type="button" className="pt-tile__open" aria-label={openLabel ?? `Open ${title}`} onClick={onOpen}>
            <span className="pt-summary__tilt" aria-hidden="true">
              <IconArrow dir="up" size={13} />
            </span>
          </button>
        )}
        {onRemove && (
          <button type="button" className="pt-tile__remove" aria-label={`Remove ${title}`} onClick={onRemove}>
            <IconClose size={13} />
          </button>
        )}
      </header>
      <div className="pt-tile__body">{children}</div>
    </article>
  );
}

function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'bad' | 'good' }) {
  return (
    <div className={`pt-tile-stat${tone ? ` is-${tone}` : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** Horizontal bars, one series: the value is written at the end of each bar, and a table carries it for screen readers. */
function Bars({ rows, format = String, label }: { rows: { label: string; value: number; note?: string }[]; format?: (n: number) => string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="pt-tile__empty">Nothing to chart yet.</p>;
  return (
    <figure className="pt-bars" aria-label={label}>
      {rows.map((r) => (
        <div key={r.label} className="pt-bars__row" title={`${r.label}: ${format(r.value)}${r.note ? ` · ${r.note}` : ''}`}>
          <span className="pt-bars__label">{r.label}</span>
          <span className="pt-bars__track" aria-hidden="true">
            <span className="pt-bars__bar" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </span>
          <span className="pt-bars__value">
            {format(r.value)}
            {r.note && <span className="pt-bars__note"> · {r.note}</span>}
          </span>
        </div>
      ))}
    </figure>
  );
}

/* ---------------- added tiles ---------------- */

function TrackerTile({ tile, entries, money: isMoney, readOnly, onAdd, onDelete, onRemove }: { tile: AddedTile; entries: Entry[]; money: boolean; readOnly: boolean; onAdd: (e: Entry) => void; onDelete: (id: string) => void; onRemove?: () => void }) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const total = entries.reduce((s, e) => s + (e.amount ?? 0), 0);
  return (
    <Tile title={tile.title} onRemove={onRemove} className="pt-tile--added">
      {isMoney && entries.length > 0 && <p className="pt-tile__total">{money(total)} logged</p>}
      {entries.length === 0 && <p className="pt-tile__empty">Nothing logged yet.</p>}
      <ul className="pt-tile__list">
        {entries.map((e) => (
          <li key={e.id} className="pt-tile__item">
            <span className="pt-tile__item-main">
              <span>{e.label}</span>
              <span className="pt-tile__sub">{e.date}</span>
            </span>
            {e.amount !== undefined && <span className="pt-tile__num">{money(e.amount)}</span>}
            {!readOnly && (
              <button type="button" className="pt-tile__x" aria-label={`Delete ${e.label}`} onClick={() => onDelete(e.id)}>
                <IconClose size={12} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <form
          className="pt-tile__form"
          onSubmit={(ev) => {
            ev.preventDefault();
            const n = Number(amount.replace(/[^\d.]/g, ''));
            if (!label.trim() || (isMoney && !n)) return;
            onAdd({ id: tileId(), label: label.trim(), amount: isMoney ? n : undefined, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) });
            setLabel('');
            setAmount('');
          }}
        >
          <input className="pt-input" aria-label={`New entry in ${tile.title}`} placeholder={isMoney ? 'e.g. Card payment' : 'Add an entry'} value={label} onChange={(e) => setLabel(e.target.value)} />
          {isMoney && <input className="pt-input pt-tile__amount" aria-label="Amount" inputMode="decimal" placeholder="$" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          <button type="submit" className="pt-button pt-button--small pt-button--primary" disabled={!label.trim() || (isMoney && !amount.trim())}>
            Log
          </button>
        </form>
      )}
    </Tile>
  );
}

/* ---------------- the view ---------------- */

export function TilesView({ patient, profile, access, readOnly, layout, onLayout, data, onData, customising, onCustomising, onOpenRecord, onOpenDrawer, onShowMap, onToast }: Props) {
  const pr = patient.profile;
  const first = patient.name.split(' ')[0];
  const [allEocs, setAllEocs] = useState(false);
  const [dropOn, setDropOn] = useState<TilesetId | null>(null);

  const visible = TILESETS.filter((t) => tilesetAllowed(t.id, access));
  const shown = visible.filter((t) => !layout.hidden.includes(t.id));
  const hiddenCount = visible.length - shown.length;

  const hide = (id: TilesetId) => onLayout((l) => ({ ...l, hidden: [...new Set([...l.hidden, id])] }));
  const show = (id: TilesetId) => onLayout((l) => ({ ...l, hidden: l.hidden.filter((x) => x !== id) }));
  const add = (tileset: TilesetId, kind: TileKind) => {
    const title = CATALOG[tileset][kind];
    const set = TILESETS.find((t) => t.id === tileset)!.title;
    if (!title) {
      onToast(`${TILE_KINDS.find((k) => k.kind === kind)!.title}s can’t go in ${set}`);
      return;
    }
    onLayout((l) => ({ ...l, added: [...l.added, { id: tileId(), kind, tileset, title }] }));
    onToast(`${title} added to ${set}`);
  };
  const removeTile = (id: string) => onLayout((l) => ({ ...l, added: l.added.filter((t) => t.id !== id) }));

  // Payments logged here come off what's outstanding.
  const billing = profile.sections.billing?.items ?? [];
  const { billed, outstanding } = totals(billing);
  const paymentTiles = layout.added.filter((t) => t.tileset === 'fees' && t.kind === 'tracker').map((t) => t.id);
  const logged = paymentTiles.flatMap((id) => data.entries[id] ?? []).reduce((s, e) => s + (e.amount ?? 0), 0);
  const owing = Math.max(0, outstanding - logged);

  const covers = profile.sections.covers?.items ?? [];
  const notes = profile.sections.notes?.items ?? [];
  const contacts = profile.sections.contacts?.items ?? [];
  const kin = pr.contacts.find((c) => c.kin) ?? pr.contacts[0];
  const inbox = inboxFor(patient, profile, access);
  const current = currentEoc(patient);

  /* ----- added tiles, per tileset ----- */

  const addedTile = (t: AddedTile) => {
    const remove = customising || !readOnly ? () => removeTile(t.id) : undefined;
    if (t.kind === 'tracker')
      return (
        <TrackerTile
          key={t.id}
          tile={t}
          entries={data.entries[t.id] ?? []}
          money={t.tileset === 'fees' || t.tileset === 'insurance'}
          readOnly={readOnly}
          onRemove={remove}
          onAdd={(e) => onData((d) => ({ ...d, entries: { ...d.entries, [t.id]: [e, ...(d.entries[t.id] ?? [])] } }))}
          onDelete={(id) => onData((d) => ({ ...d, entries: { ...d.entries, [t.id]: (d.entries[t.id] ?? []).filter((e) => e.id !== id) } }))}
        />
      );
    if (t.kind === 'note')
      return (
        <Tile key={t.id} title={t.title} onRemove={remove} className="pt-tile--added pt-tile--note">
          <textarea
            className="pt-tile__note"
            aria-label={`${t.title} text`}
            placeholder="Write something for the team…"
            readOnly={readOnly}
            value={data.notes[t.id] ?? ''}
            onChange={(e) => onData((d) => ({ ...d, notes: { ...d.notes, [t.id]: e.target.value } }))}
          />
        </Tile>
      );
    if (t.kind === 'chart') {
      const rows =
        t.tileset === 'fees'
          ? billing.map((i) => ({ label: i.title, value: i.amount ?? 0, note: i.tag }))
          : Object.entries(
              patient.eocs.flatMap((e) => e.touchpoints).reduce<Record<string, number>>((m, tp) => ({ ...m, [KIND_LABEL[tp.kind]]: (m[KIND_LABEL[tp.kind]] ?? 0) + 1 }), {}),
            )
              .map(([label, value]) => ({ label, value }))
              .sort((a, b) => b.value - a.value);
      return (
        <Tile key={t.id} title={t.title} wide onRemove={remove} className="pt-tile--added">
          <Bars rows={rows} label={t.title} format={t.tileset === 'fees' ? money : String} />
        </Tile>
      );
    }
    // Report.
    const stats: [ReactNode, string, ('bad' | 'good')?][] =
      t.tileset === 'fees'
        ? [
            [money(billed), 'Billed'],
            [money(billed - owing), 'Paid', 'good'],
            [money(owing), 'Outstanding', owing ? 'bad' : undefined],
            [`${billed ? Math.round(((billed - owing) / billed) * 100) : 100}%`, 'Paid so far'],
          ]
        : t.tileset === 'insurance'
          ? [
              [covers.filter((c) => c.tag === 'Active').length, 'Active covers', 'good'],
              [covers.filter((c) => c.tag !== 'Active').length, 'Expired'],
              [(data.entries[layout.added.find((x) => x.tileset === 'insurance' && x.kind === 'tracker')?.id ?? ''] ?? []).length, 'Claims logged'],
            ]
          : [
              [patient.eocs.filter((e) => e.status === 'active').length, 'Open episodes'],
              [patient.eocs.reduce((s, e) => s + e.touchpoints.length, 0), 'Touchpoints'],
              [patient.eocs.reduce((s, e) => s + needsYou(e), 0), 'Need review', 'bad'],
              [patient.eocs.reduce((s, e) => s + e.touchpoints.filter((x) => x.status === 'scheduled').length, 0), 'Scheduled'],
            ];
    return (
      <Tile key={t.id} title={t.title} wide onRemove={remove} className="pt-tile--added">
        <div className="pt-tile-stats">
          {stats.map(([v, l, tone]) => (
            <Stat key={l} value={v} label={l} tone={tone} />
          ))}
        </div>
      </Tile>
    );
  };

  /* ----- built-in tiles ----- */

  const eocTile = (e: EOC, wide: boolean) => (
    <Tile key={e.id} title={e.id === current?.id && !allEocs ? 'Current episode' : e.title} wide={wide} onOpen={() => onOpenRecord({ kind: 'eoc', eocId: e.id })} openLabel={`Open ${e.title}`} className="pt-tile--eoc">
      <div className="pt-tile-eoc__head">
        <strong>{e.title}</strong>
        <Pill tone={e.status === 'active' ? 'blue' : 'green'}>{e.status === 'active' ? 'Active' : 'Closed'}</Pill>
        {needsYou(e) > 0 && (
          <Pill tone="red">
            {needsYou(e)} need{needsYou(e) === 1 ? 's' : ''} you
          </Pill>
        )}
      </div>
      <p className="pt-tile__sub">
        {SPECIALTY_LABEL[e.specialty]} · {e.lead.name} · since {e.since}
      </p>
      {wide && (
        <p className="pt-tile-eoc__summary">
          <Highlighted text={e.summary} />
        </p>
      )}
      <ol className="pt-tile-tps" aria-label={`${e.title} touchpoints`}>
        {(wide ? e.touchpoints : e.touchpoints.slice(0, 3)).map((t) => (
          <li key={t.id}>
            <button type="button" className="pt-tile-tp" onClick={() => onOpenRecord({ kind: 'tp', eocId: e.id, tpId: t.id })}>
              <span className="pt-tile-tp__main">
                <span className="pt-tile-tp__title">{t.title}</span>
                <span className="pt-tile__sub">
                  {KIND_LABEL[t.kind]} · {t.when} · {t.by.short}
                </span>
              </span>
              <Pill tone={TP_TONE[t.status][0]}>{TP_TONE[t.status][1]}</Pill>
            </button>
          </li>
        ))}
        {!wide && e.touchpoints.length > 3 && <li className="pt-tile__sub">+{e.touchpoints.length - 3} more</li>}
        {e.touchpoints.length === 0 && <li className="pt-tile__empty">No touchpoints yet.</li>}
      </ol>
    </Tile>
  );

  const builtIn = (id: TilesetId): ReactNode => {
    switch (id) {
      case 'inbox':
        return (
          <Tile title={`${inbox.length} pending`} wide>
            {inbox.length === 0 && <p className="pt-tile__empty">Nothing pending for {first}.</p>}
            <ul className="pt-inbox">
              {inbox.slice(0, 8).map((i) => (
                <li key={i.id}>
                  <button type="button" className={`pt-inbox__item is-${i.priority}`} onClick={() => ('record' in i.open ? onOpenRecord(i.open.record) : onOpenDrawer(i.open.drawer))}>
                    {i.priority === 'high' && (
                      <span className="pt-inbox__icon" aria-hidden="true">
                        <IconAlertCircle size={15} />
                      </span>
                    )}
                    <span className="pt-inbox__main">
                      <span className="pt-inbox__title">{i.title}</span>
                      <span className="pt-tile__sub">{i.detail}</span>
                    </span>
                    <Pill tone={PRIORITY[i.priority][0]}>{PRIORITY[i.priority][1]}</Pill>
                  </button>
                </li>
              ))}
            </ul>
            {inbox.length > 8 && <p className="pt-tile__sub">+{inbox.length - 8} more</p>}
          </Tile>
        );
      case 'personal':
        return (
          <>
            <Tile title="Identity" onOpen={() => onOpenDrawer('contact')} openLabel="Open patient details">
              <div className="pt-tile-id">
                <PatientAvatar patient={patient} size="md" />
                <span>
                  <strong>{patient.name}</strong>
                  <span className="pt-tile__sub">
                    {patient.age} years · {patient.sex}
                  </span>
                </span>
              </div>
              <dl className="pt-kv">
                <dt>Born</dt>
                <dd>{pr.dob || '—'}</dd>
                <dt>MRN</dt>
                <dd>{patient.mrn}</dd>
              </dl>
            </Tile>
            <Tile title="Language and needs" onOpen={() => onOpenDrawer('contact')} openLabel="Open language and needs">
              <dl className="pt-kv">
                <dt>Language</dt>
                <dd>{pr.language || '—'}</dd>
                <dt>Interpreter</dt>
                <dd>{pr.interpreter ? <Pill tone="amber">{pr.interpreter}</Pill> : 'Not needed'}</dd>
              </dl>
              {pr.needs && <p className="pt-contact__needs">{pr.needs}</p>}
            </Tile>
            <Tile title="Care">
              <dl className="pt-kv">
                <dt>Status</dt>
                <dd>{{ admitted: 'Admitted', outpatient: 'Outpatient', discharged: 'Discharged' }[patient.status]}</dd>
                <dt>Where</dt>
                <dd>{patient.location}</dd>
                <dt>GP</dt>
                <dd>{pr.gp || '—'}</dd>
              </dl>
            </Tile>
          </>
        );
      case 'contact':
        return (
          <>
            <Tile title="Phone and email" onOpen={() => onOpenDrawer('contact')} openLabel="Open contact details">
              <div className="pt-tile-reach">
                <span className="pt-tile-reach__main">
                  <strong>{pr.phone || 'No phone'}</strong>
                  <span className="pt-tile__sub">Mobile</span>
                </span>
                {pr.phone && (
                  <>
                    <a className="pt-contact__act" href={`tel:${pr.phone.replace(/\s/g, '')}`} aria-label={`Call ${first}`}>
                      <IconPhone size={15} />
                    </a>
                    <a className="pt-contact__act" href={`sms:${pr.phone.replace(/\s/g, '')}`} aria-label={`Message ${first}`}>
                      <IconChat size={15} />
                    </a>
                  </>
                )}
              </div>
              <div className="pt-tile-reach">
                <span className="pt-tile-reach__main">
                  <strong className="pt-tile__wrap">{pr.email || 'No email'}</strong>
                  <span className="pt-tile__sub">Email</span>
                </span>
                {pr.email && (
                  <a className="pt-contact__act" href={`mailto:${pr.email}`} aria-label={`Email ${first}`}>
                    <IconMail size={16} />
                  </a>
                )}
              </div>
            </Tile>
            <Tile title="Next of kin" onOpen={() => onOpenDrawer('contacts')} openLabel="Open contacts and addresses">
              {kin ? (
                <div className="pt-tile-reach">
                  <span className="pt-tile-reach__main">
                    <strong>{kin.name}</strong>
                    <span className="pt-tile__sub">
                      {kin.relation} · {kin.phone}
                    </span>
                  </span>
                  <a className="pt-contact__act" href={`tel:${kin.phone.replace(/\s/g, '')}`} aria-label={`Call ${kin.name}`}>
                    <IconPhone size={15} />
                  </a>
                </div>
              ) : (
                <p className="pt-tile__empty">No next of kin recorded.</p>
              )}
              {contacts.length > 1 && <p className="pt-tile__sub">{contacts.length - 1} more contact{contacts.length > 2 ? 's' : ''}</p>}
            </Tile>
            <Tile title="Address and preferences">
              <dl className="pt-kv">
                <dt>Home</dt>
                <dd>{pr.address || '—'}</dd>
                <dt>Prefers</dt>
                <dd>{[pr.preferred, pr.bestTime].filter(Boolean).join(' · ') || 'No preference'}</dd>
                <dt>Reminders</dt>
                <dd>{pr.reminders ? <Pill tone="green">SMS on</Pill> : <Pill>Off</Pill>}</dd>
              </dl>
            </Tile>
          </>
        );
      case 'insurance':
        return covers.length ? (
          covers.map((c) => (
            <Tile key={c.id} title={c.title} onOpen={() => onOpenDrawer('covers')} openLabel={`Open ${c.title}`}>
              <p className="pt-tile__big">{c.detail.replace(/^No\. /, '')}</p>
              <p className="pt-tile__sub">{c.date}</p>
              <Pill tone={c.tag === 'Active' ? 'green' : 'grey'}>{c.tag}</Pill>
            </Tile>
          ))
        ) : (
          <Tile title="Covers">
            <p className="pt-tile__empty">No cover on file.</p>
          </Tile>
        );
      case 'fees':
        return (
          <>
            <Tile title="Outstanding" onOpen={() => onOpenDrawer('billing')} openLabel="Open billing">
              <p className={`pt-tile__hero${owing ? ' is-bad' : ''}`}>{money(owing)}</p>
              <p className="pt-tile__sub">
                of {money(billed)} billed{logged ? ` · ${money(logged)} paid here` : ''}
              </p>
            </Tile>
            <Tile title="Invoices" wide onOpen={() => onOpenDrawer('billing')} openLabel="Open invoices">
              <ul className="pt-tile__list">
                {billing.map((i) => (
                  <li key={i.id} className="pt-tile__item">
                    <span className="pt-tile__item-main">
                      <span>{i.title}</span>
                      <span className="pt-tile__sub">{i.date}</span>
                    </span>
                    <span className="pt-tile__num">{money(i.amount ?? 0)}</span>
                    <Pill tone={i.tone}>{i.tag}</Pill>
                  </li>
                ))}
              </ul>
            </Tile>
          </>
        );
      case 'eocs':
        return (
          <>
            {patient.eocs.length === 0 && (
              <Tile title="Episodes of care">
                <p className="pt-tile__empty">No episodes of care yet.</p>
              </Tile>
            )}
            {allEocs ? patient.eocs.map((e) => eocTile(e, false)) : current && eocTile(current, true)}
            {access.clinical && (
              <Tile title="Allergies">
                {patient.allergies.length ? (
                  <div className="pt-tile-pills">
                    {patient.allergies.map((a) => (
                      <Pill key={a} tone="red">
                        {a}
                      </Pill>
                    ))}
                  </div>
                ) : (
                  <p className="pt-tile__empty">None known.</p>
                )}
              </Tile>
            )}
            <Tile title="Doctor notes" onOpen={() => onOpenDrawer('notes')} openLabel="Open notes">
              {notes.length === 0 && <p className="pt-tile__empty">No notes yet.</p>}
              <ul className="pt-tile__list">
                {notes.slice(0, 4).map((n) => (
                  <li key={n.id} className="pt-tile__item">
                    <span className="pt-tile__item-main">
                      <span>{n.title}</span>
                      <span className="pt-tile__sub">{n.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Tile>
          </>
        );
    }
  };

  const setActions = (id: TilesetId): ReactNode => {
    const kinds = TILE_KINDS.filter((k) => CATALOG[id][k.kind]);
    return (
      <span className="pt-tileset__actions">
        {id === 'eocs' && patient.eocs.length > 1 && (
          <button type="button" className="pt-button pt-button--small" aria-pressed={allEocs} onClick={() => setAllEocs(!allEocs)}>
            {allEocs ? 'Show current only' : `Show all ${patient.eocs.length} episodes`}
          </button>
        )}
        {id === 'eocs' && (
          <button type="button" className="pt-button pt-button--small" onClick={onShowMap}>
            <IconGrid size={14} /> Map
          </button>
        )}
        {kinds.length > 0 && (
          <MenuButton
            label={`Add a tile to ${TILESETS.find((t) => t.id === id)!.title}`}
            align="right"
            className="pt-button pt-button--small"
            items={kinds.map((k) => ({ label: `${CATALOG[id][k.kind]} · ${k.title}`, hint: k.hint, onSelect: () => add(id, k.kind) }))}
          >
            <IconPlus size={14} /> Add tile
          </MenuButton>
        )}
        <MenuButton label={`${TILESETS.find((t) => t.id === id)!.title} options`} align="right" className="pt-icon-btn" items={[{ label: 'Hide this tileset', onSelect: () => hide(id) }, { label: 'Customise tiles…', onSelect: () => onCustomising(true) }]}>
          <IconMore size={16} />
        </MenuButton>
      </span>
    );
  };

  const dropProps = (id: TilesetId) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      setDropOn(id);
    },
    onDragLeave: (e: DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropOn((d) => (d === id ? null : d));
    },
    onDrop: (e: DragEvent) => {
      const kind = e.dataTransfer.getData(DRAG_TYPE) as TileKind;
      setDropOn(null);
      if (!kind) return;
      e.preventDefault();
      add(id, kind);
    },
  });

  return (
    <div className={`pt-tiles${customising ? ' is-customising' : ''}`} role="region" aria-label={`${patient.name} tiles`}>
      {customising && (
        <div className="pt-tiles__tray" role="region" aria-label="Customise tiles">
          <div className="pt-tiles__tray-col">
            <span className="pt-tiles__tray-title">Tilesets</span>
            <div className="pt-tiles__toggles">
              {visible.map((t) => {
                const on = !layout.hidden.includes(t.id);
                return (
                  <label key={t.id} className={`pt-tiles__toggle${on ? ' is-on' : ''}`}>
                    <input type="checkbox" className="pt-check" checked={on} onChange={() => (on ? hide(t.id) : show(t.id))} />
                    {t.title}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="pt-tiles__tray-col">
            <span className="pt-tiles__tray-title">Drag a tile into a tileset</span>
            <div className="pt-tiles__library" role="list" aria-label="Tile library">
              {TILE_KINDS.map((k) => (
                <span
                  key={k.kind}
                  className={`pt-tiles__chip pt-tiles__chip--${k.kind}`}
                  draggable
                  role="listitem"
                  aria-label={`${k.title} tile: ${k.hint}`}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, k.kind);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onDragEnd={() => setDropOn(null)}
                >
                  <b>{k.title}</b>
                  <span>{k.hint}</span>
                </span>
              ))}
            </div>
          </div>
          <button type="button" className="pt-button pt-button--small pt-button--primary pt-tiles__done" onClick={() => onCustomising(false)}>
            Done
          </button>
        </div>
      )}

      {shown.map((t) => (
        <section key={t.id} className={`pt-tileset pt-tileset--${t.id}${dropOn === t.id ? ' is-drop' : ''}`} aria-label={t.title} {...dropProps(t.id)}>
          <header className="pt-tileset__head">
            <span className="pt-tileset__titles">
              <h3 className="pt-tileset__title">{t.title}</h3>
              <span className="pt-tileset__hint">{t.hint}</span>
            </span>
            {setActions(t.id)}
          </header>
          <div className="pt-tileset__grid">
            {builtIn(t.id)}
            {layout.added.filter((a) => a.tileset === t.id).map(addedTile)}
            {customising && <div className="pt-tileset__drop">Drop a tile here</div>}
          </div>
        </section>
      ))}

      {hiddenCount > 0 && !customising && (
        <p className="pt-tiles__hidden">
          {hiddenCount} tileset{hiddenCount === 1 ? '' : 's'} hidden ·{' '}
          <button type="button" className="pt-attach__browse" onClick={() => onCustomising(true)}>
            Customise
          </button>
        </p>
      )}
      {shown.length === 0 && <p className="pt-tile__empty">Every tileset is hidden. Customise to show them again.</p>}
    </div>
  );
}
