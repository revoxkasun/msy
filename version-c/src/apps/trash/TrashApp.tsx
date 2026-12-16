import './trash.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { assets } from '../../os/assets';
import { APP_LABEL, TAGS, formatSize, shortName, trashStore, type Person, type TagId, type TrashApp as AppKey, type TrashItem } from './data';
import { FileBadge, IconArrowUp, IconCaret, IconCheck, IconClose, IconDoubleCheck, IconGrid, IconHash, IconHome, IconList, IconLock, IconSearch } from './icons';

interface Props {
  /** Drag the window by the sidebar header (the window's title bar). */
  dragHandlers: HTMLAttributes<HTMLElement>;
  onClose: () => void;
  maximized?: boolean;
  onMaximize?: () => void;
}

type SortKey = 'trashed' | 'name' | 'updated' | 'size';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'trashed', label: 'Date trashed' },
  { key: 'name', label: 'Name' },
  { key: 'updated', label: 'Last updated' },
  { key: 'size', label: 'File size' },
];

type Confirm = { kind: 'remove'; item: TrashItem } | { kind: 'empty' } | null;
interface Toast {
  id: number;
  message: string;
  undo?: () => void;
}

const APP_ICON: Record<AppKey, string> = {
  nexus: assets.dock.app3,
  reports: assets.dock.app1,
  calendar: assets.dock.app2,
  files: assets.dock.files,
};
/** Shown under Applications; the rest appear under "View all". */
const MAIN_APPS: AppKey[] = ['nexus', 'reports', 'calendar'];
const MORE_APPS: AppKey[] = ['files'];
const TOAST_MS = 5000;

const NOUN: Record<TrashItem['kind'], string> = { chat: 'chat', report: 'report', folder: 'folder', task: 'task', image: 'image', pdf: 'document', doc: 'document' };
const isMe = (p: Person) => p.name === 'You';

/* ---------------- small pieces ---------------- */

export function Avatar({ person, size = 18 }: { person: Person; size?: number }) {
  return <span className="tb-avatar" aria-hidden="true" style={{ width: size, height: size, ['--h' as string]: person.hue }} />;
}

function PersonChip({ person }: { person: Person }) {
  return (
    <span className="tb-chip">
      <Avatar person={person} size={16} />
      {person.name}
    </span>
  );
}

function AppChip({ app }: { app: AppKey }) {
  return (
    <span className="tb-chip tb-chip--app">
      <img src={APP_ICON[app]} alt="" width={16} height={16} />
      {APP_LABEL[app]}
    </span>
  );
}

const badgeKind = (item: TrashItem) => (item.kind === 'pdf' ? 'pdf' : item.kind === 'image' ? 'image' : 'doc');

/** What the item looks like: its file, or a small live copy of the chat, report or task. */
function Preview({ item, large = false }: { item: TrashItem; large?: boolean }) {
  if (item.kind === 'chat') return <MiniChat item={item} large={large} />;
  if (item.kind === 'report') return <MiniReport />;
  if (item.kind === 'task') return <MiniTask />;
  if (item.thumb === 'folder') return <img className="tb-preview__folder" src="assets/trash/folder.png" alt="" />;
  return <img className={`tb-preview__img tb-preview__img--${item.kind}`} src={item.thumb} alt="" draggable={false} />;
}

function MiniChat({ item, large }: { item: TrashItem; large?: boolean }) {
  const msgs = (item.messages ?? []).filter((m) => !m.mine);
  return (
    <div className={`tb-minichat${large ? ' tb-minichat--large' : ''}`} aria-hidden="true">
      {msgs.map((m, i) => (
        <div className="tb-minichat__msg" key={i}>
          <span className="tb-minichat__meta">
            {m.from} · {m.time}
          </span>
          <span className="tb-minichat__row">
            <Avatar person={{ name: m.from, hue: m.hue ?? 200 }} size={large ? 18 : 10} />
            <span className="tb-minichat__bubble">{m.text.split('\n\n').pop()}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function MiniReport() {
  return (
    <div className="tb-minireport" aria-hidden="true">
      <div className="tb-minireport__tabs">
        <span className="is-on">Today</span>
        <span>Week</span>
        <span>Month</span>
      </div>
      <div className="tb-minireport__tiles">
        {[
          ['Total logins', '214'],
          ['Off-hours logins', '18'],
        ].map(([label, n]) => (
          <div className="tb-minireport__tile" key={label}>
            <span className="tb-minireport__label">{label}</span>
            <strong>{n}</strong>
            <span className="tb-minireport__up">
              <IconArrowUp size={8} /> 6.1%
            </span>
            <span className="tb-minireport__fresh">Refreshed 1m ago</span>
          </div>
        ))}
        <div className="tb-minireport__tile tb-minireport__tile--wide">
          <span className="tb-minireport__label">Total logins</span>
          <strong>214</strong>
        </div>
      </div>
    </div>
  );
}

function MiniTask() {
  return (
    <div className="tb-minitask" aria-hidden="true">
      <span className="tb-minitask__head">Needs you · 8</span>
      <div className="tb-minitask__row">
        <span className="tb-avatar" style={{ width: 20, height: 20, ['--h' as string]: 120 }} />
        <div>
          <span className="tb-minitask__from">
            Glazy <em>2h ago</em>
          </span>
          <span className="tb-minitask__text">
            <b>Hayden Clarke</b> shared performance review for your approval
          </span>
          <div className="tb-minitask__card">
            <span className="tb-minitask__doc" />
            <span>
              <em>2h ago</em>
              <b>Q3 Budget Report – Finance Review</b>
            </span>
            <span className="tb-minitask__open">Open</span>
          </div>
          <div className="tb-minitask__actions">
            <span>Reject</span>
            <span className="is-primary">Approve</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Checkbox({ checked }: { checked: boolean }) {
  return <span className={`tb-check${checked ? ' is-on' : ''}`} aria-hidden="true">{checked && <IconCheck size={11} />}</span>;
}

/* ---------------- the app ---------------- */

export function TrashApp({ dragHandlers, onClose, maximized = false, onMaximize }: Props) {
  const items = useSyncExternalStore(trashStore.subscribe, trashStore.get);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<SortKey>('trashed');
  const [sortOpen, setSortOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [by, setBy] = useState<'everyone' | 'you'>('everyone');
  const [apps, setApps] = useState<Set<AppKey>>(new Set());
  const [tags, setTags] = useState<Set<TagId>>(new Set());
  const [moreApps, setMoreApps] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [snapshotId, setSnapshotId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = items.filter(
      (i) =>
        (by === 'everyone' || isMe(i.trashedBy)) &&
        (apps.size === 0 || apps.has(i.app)) &&
        (tags.size === 0 || i.tags.some((t) => tags.has(t))) &&
        (!q || i.name.toLowerCase().includes(q)),
    );
    const cmp: Record<SortKey, (a: TrashItem, b: TrashItem) => number> = {
      trashed: (a, b) => b.trashedAt - a.trashedAt,
      name: (a, b) => a.name.localeCompare(b.name),
      updated: (a, b) => b.updatedAt - a.updatedAt,
      size: (a, b) => b.size - a.size,
    };
    return out.sort(cmp[sort]);
  }, [items, by, apps, tags, query, sort]);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const snapshot = items.find((i) => i.id === snapshotId) ?? null;
  const filtering = by !== 'everyone' || apps.size > 0 || tags.size > 0 || query.trim() !== '';

  // An item that left (restored, removed, filtered out) is no longer selected.
  useEffect(() => {
    if (selectedId && !shown.some((i) => i.id === selectedId)) setSelectedId(null);
  }, [shown, selectedId]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const toggle = <T,>(set: Set<T>, v: T) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    return next;
  };

  const restore = (item: TrashItem) => {
    trashStore.restore(item.id);
    if (snapshotId === item.id) setSnapshotId(null);
    setToast({ id: Date.now(), message: `“${item.name}” restored to ${item.location}.`, undo: () => trashStore.put(item) });
  };
  const doRemove = (item: TrashItem) => {
    trashStore.remove(item.id);
    if (snapshotId === item.id) setSnapshotId(null);
    setToast({ id: Date.now(), message: `“${item.name}” deleted permanently.` });
  };

  const focusItem = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-item-id="${id}"]`)?.focus();

  const onListKey = (e: KeyboardEvent) => {
    if (!shown.length) return;
    const i = shown.findIndex((x) => x.id === selectedId);
    let cols = 1;
    if (view === 'grid' && listRef.current) {
      const tiles = [...listRef.current.querySelectorAll<HTMLElement>('[data-item-id]')];
      cols = Math.max(1, tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length);
    }
    const move: Record<string, number> = view === 'grid' ? { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } : { ArrowDown: 1, ArrowUp: -1 };
    if (e.key in move) {
      e.preventDefault();
      const next = shown[Math.max(0, Math.min(shown.length - 1, i < 0 ? 0 : i + move[e.key]))];
      setSelectedId(next.id);
      focusItem(next.id);
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      setSnapshotId(selected.id);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      setConfirm({ kind: 'remove', item: selected });
    } else if (e.key === 'Escape' && selected) {
      e.stopPropagation();
      setSelectedId(null);
    }
  };

  const itemProps = (item: TrashItem) => ({
    'data-item-id': item.id,
    role: 'option',
    'aria-selected': item.id === selectedId,
    'aria-label': `${item.name}, ${item.kind === 'folder' ? 'folder' : APP_LABEL[item.app]}, trashed by ${isMe(item.trashedBy) ? 'you' : item.trashedBy.name}`,
    tabIndex: item.id === selectedId || (!selectedId && item.id === shown[0]?.id) ? 0 : -1,
    onClick: () => setSelectedId(item.id),
    onDoubleClick: () => {
      setSelectedId(item.id);
      setSnapshotId(item.id);
    },
  });

  const sortLabel = SORTS.find((s) => s.key === sort)!.label;
  const lights = (
    <div className="tb-traffic">
      <button type="button" className="tb-traffic__light tb-traffic__light--close" aria-label="Close Trash Bin" onClick={onClose} />
      <span className="tb-traffic__light tb-traffic__light--min" aria-hidden="true" />
      <button type="button" className="tb-traffic__light tb-traffic__light--max" aria-label={maximized ? 'Exit full screen' : 'Enter full screen'} aria-pressed={maximized} onClick={onMaximize} disabled={!onMaximize} />
    </div>
  );

  return (
    <div className={`tb-app${snapshot ? ' is-inactive' : ''}`}>
      {/* ---------------- sidebar ---------------- */}
      <aside className="tb-sidebar" aria-label="Trash Bin filters">
        <div className="tb-sidebar__glass" aria-hidden="true" />
        <div className="tb-sidebar__drag" {...dragHandlers}>
          {lights}
          <h1 className="tb-sidebar__title">
            Trash
            <br />
            Bin
          </h1>
        </div>
        <div className="tb-sidebar__scroll">
          <section className="tb-group" aria-labelledby="tb-by">
            <h2 className="tb-group__label" id="tb-by">Trashed by</h2>
            {(
              [
                ['everyone', 'Everyone', <IconHome key="h" />],
                ['you', 'You', <IconHash key="y" />],
              ] as const
            ).map(([key, label, icon]) => (
              <button key={key} type="button" className={`tb-nav${by === key ? ' is-active' : ''}`} aria-pressed={by === key} onClick={() => setBy(key)}>
                <span className="tb-nav__icon">{icon}</span>
                {label}
              </button>
            ))}
          </section>
          <section className="tb-group" aria-labelledby="tb-apps">
            <h2 className="tb-group__label" id="tb-apps">Applications</h2>
            {[...MAIN_APPS, ...(moreApps ? MORE_APPS : [])].map((app) => (
              <button key={app} type="button" className="tb-nav tb-nav--check" role="checkbox" aria-checked={apps.has(app)} onClick={() => setApps(toggle(apps, app))}>
                <img className="tb-nav__app" src={APP_ICON[app]} alt="" width={20} height={20} />
                {APP_LABEL[app]}
                <Checkbox checked={apps.has(app)} />
              </button>
            ))}
            <button type="button" className="tb-viewall" aria-expanded={moreApps} onClick={() => setMoreApps(!moreApps)}>
              {moreApps ? 'Show less' : 'View all'}
              <IconCaret size={16} style={{ transform: moreApps ? 'rotate(180deg)' : undefined }} />
            </button>
          </section>
          <section className="tb-group" aria-labelledby="tb-tags">
            <h2 className="tb-group__label" id="tb-tags">Tags</h2>
            {TAGS.map((tag) => (
              <button key={tag.id} type="button" className="tb-nav tb-nav--check" role="checkbox" aria-checked={tags.has(tag.id)} onClick={() => setTags(toggle(tags, tag.id))}>
                <span className="tb-nav__tag" style={{ background: tag.color }} aria-hidden="true" />
                {tag.label}
                <Checkbox checked={tags.has(tag.id)} />
              </button>
            ))}
          </section>
        </div>
        <div className="tb-minion">
          <img className="tb-minion__avatar" src="assets/trash/minion.png" alt="" width={32} height={32} />
          <span className="tb-minion__text">
            <strong>Trash Minion</strong>
            <span>Trash</span>
          </span>
        </div>
      </aside>

      {/* ---------------- items ---------------- */}
      <main className="tb-main" aria-label="Trash Bin">
        <header className="tb-header" {...dragHandlers}>
          <div className="tb-sort">
            <button type="button" className="tb-pill" aria-haspopup="menu" aria-expanded={sortOpen} onClick={() => setSortOpen(!sortOpen)}>
              <span className="tb-pill__muted">Sorted by</span> {sortLabel}
              <IconCaret size={18} />
            </button>
            {sortOpen && (
              <SortMenu
                value={sort}
                onPick={(k) => {
                  setSort(k);
                  setSortOpen(false);
                }}
                onClose={() => setSortOpen(false)}
              />
            )}
          </div>
          <div className="tb-header__tools">
            <button
              type="button"
              className="tb-icon-btn"
              aria-label={view === 'grid' ? 'Show as list' : 'Show as grid'}
              title={view === 'grid' ? 'Show as list' : 'Show as grid'}
              onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
            >
              {view === 'grid' ? <IconGrid /> : <IconList />}
            </button>
            {searchOpen ? (
              <div className="tb-search" role="search">
                <IconSearch size={18} />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label="Search Trash Bin"
                  placeholder="Search Trash Bin"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onBlur={() => !query && setSearchOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setQuery('');
                      setSearchOpen(false);
                    }
                  }}
                />
              </div>
            ) : (
              <button type="button" className="tb-icon-btn" aria-label="Search" title="Search" onClick={() => setSearchOpen(true)}>
                <IconSearch />
              </button>
            )}
            <button type="button" className="tb-pill" disabled={items.length === 0} onClick={() => setConfirm({ kind: 'empty' })}>
              Empty
            </button>
          </div>
        </header>

        {items.length === 0 ? (
          <div className="tb-empty">
            <img src="assets/trash/trash-empty.png" alt="" width={56} height={62} />
            <h2>Your Trash Bin is empty</h2>
            <p>Items you delete appear here until you restore or remove them.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="tb-empty">
            <h2>Nothing matches</h2>
            <p>No trashed items match these filters.</p>
            {filtering && (
              <button
                type="button"
                className="tb-pill"
                onClick={() => {
                  setBy('everyone');
                  setApps(new Set());
                  setTags(new Set());
                  setQuery('');
                  setSearchOpen(false);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : view === 'grid' ? (
          <div
            ref={listRef}
            className="tb-grid"
            role="listbox"
            aria-label="Trashed items"
            onKeyDown={onListKey}
            onClick={(e) => e.target === e.currentTarget && setSelectedId(null)}
          >
            {shown.map((item) => (
              <div key={item.id} className={`tb-tile${item.id === selectedId ? ' is-selected' : ''}`} {...itemProps(item)}>
                <span className={`tb-tile__preview tb-tile__preview--${item.kind}`}>
                  <Preview item={item} />
                  {item.app === 'files' && item.kind !== 'folder' ? (
                    <span className="tb-tile__badge">
                      <FileBadge kind={badgeKind(item)} size={18} />
                    </span>
                  ) : item.app !== 'files' ? (
                    <img className="tb-tile__badge tb-tile__badge--app" src={APP_ICON[item.app]} alt="" width={22} height={22} />
                  ) : null}
                </span>
                <span className="tb-tile__name">
                  {item.tags.length > 0 && (
                    <span className="tb-tags" aria-hidden="true">
                      {item.tags.map((t) => (
                        <span key={t} style={{ background: TAGS.find((x) => x.id === t)!.color }} />
                      ))}
                    </span>
                  )}
                  <span className="tb-tile__label" title={item.name}>
                    {shortName(item.name)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="tb-list-wrap">
            <div className="tb-list__head" aria-hidden="true">
              <span>Document title</span>
              <span>Last updated</span>
              <span>Owner</span>
              <span>File size</span>
            </div>
            <div ref={listRef} className="tb-list" role="listbox" aria-label="Trashed items" onKeyDown={onListKey}>
              {shown.map((item) => (
                <div key={item.id} className={`tb-row${item.id === selectedId ? ' is-selected' : ''}`} {...itemProps(item)}>
                  <span className="tb-row__title">
                    {item.app === 'files' ? <FileBadge kind={badgeKind(item)} size={18} /> : <img src={APP_ICON[item.app]} alt="" width={18} height={18} />}
                    <span className="tb-row__name">{item.name}</span>
                    {item.tags.map((t) => (
                      <span key={t} className="tb-row__tag" style={{ background: TAGS.find((x) => x.id === t)!.color }} aria-hidden="true" />
                    ))}
                  </span>
                  <span>{item.updatedLabel}</span>
                  <span className="tb-row__owner">
                    <Avatar person={item.owner} size={20} />
                    {isMe(item.owner) ? 'Me' : item.owner.name.split(' ')[0]}
                  </span>
                  <span>{formatSize(item.size)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {toast && (
          <div className="tb-toast" role="status" key={toast.id}>
            {toast.message}
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo!();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </main>

      {/* ---------------- details (one click) ---------------- */}
      {selected && (
        <Details
          key={selected.id}
          item={selected}
          onClose={() => {
            setSelectedId(null);
          }}
          onOpen={() => setSnapshotId(selected.id)}
          onRestore={() => restore(selected)}
          onRemove={() => setConfirm({ kind: 'remove', item: selected })}
        />
      )}

      {/* ---------------- read-only snapshot (double click) ---------------- */}
      {snapshot && (
        <Snapshot
          item={snapshot}
          onClose={() => {
            setSnapshotId(null);
            focusItem(snapshot.id);
          }}
          onRestore={() => restore(snapshot)}
          onRemove={() => setConfirm({ kind: 'remove', item: snapshot })}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === 'empty' ? 'Empty Trash Bin?' : `Delete “${confirm.item.name}” permanently?`}
          body={
            confirm.kind === 'empty'
              ? `${items.length} ${items.length === 1 ? 'item' : 'items'} will be deleted permanently, including items other people trashed. This can’t be undone.`
              : 'It will be deleted for everyone it’s shared with. This can’t be undone.'
          }
          action={confirm.kind === 'empty' ? 'Empty Trash Bin' : 'Delete'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm.kind === 'empty') {
              trashStore.empty();
              setSnapshotId(null);
              setToast({ id: Date.now(), message: 'Trash Bin emptied.' });
            } else doRemove(confirm.item);
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

function SortMenu({ value, onPick, onClose }: { value: SortKey; onPick: (k: SortKey) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const away = (e: PointerEvent) => !ref.current?.parentElement?.contains(e.target as Node) && onClose();
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="tb-menu"
      role="menu"
      aria-label="Sort by"
      onKeyDown={(e) => {
        const btns = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
        const i = btns.indexOf(document.activeElement as HTMLElement);
        if (e.key === 'ArrowDown') btns[(i + 1) % btns.length]?.focus();
        else if (e.key === 'ArrowUp') btns[(i - 1 + btns.length) % btns.length]?.focus();
        else if (e.key === 'Escape' || e.key === 'Tab') {
          e.stopPropagation();
          onClose();
        } else return;
        e.preventDefault();
      }}
    >
      {SORTS.map((s) => (
        <button key={s.key} type="button" role="menuitemradio" aria-checked={s.key === value} className="tb-menu__item" onClick={() => onPick(s.key)}>
          <span className="tb-menu__check">{s.key === value && <IconCheck size={13} />}</span>
          {s.label}
        </button>
      ))}
    </div>
  );
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="tb-section">
      {title && <h3 className="tb-section__title">{title}</h3>}
      {children}
    </section>
  );
}

function Details({ item, onClose, onOpen, onRestore, onRemove }: { item: TrashItem; onClose: () => void; onOpen: () => void; onRestore: () => void; onRemove: () => void }) {
  const peopleTitle = item.kind === 'chat' ? 'Members' : item.kind === 'task' ? 'Assigned to' : 'Shared with';
  const fileLine = item.summary ?? `${item.kind === 'pdf' ? 'PDF' : item.kind === 'image' ? item.name.split('.').pop()!.toUpperCase() : 'Document'} · ${formatSize(item.size)}`;
  return (
    <aside
      className="tb-details"
      aria-label={`${item.name} details`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="tb-details__header">
        <h2>{item.name}</h2>
        <button type="button" className="tb-icon-btn" aria-label="Close details" onClick={onClose}>
          <IconClose />
        </button>
      </header>
      <div className="tb-details__scroll">
        <Section>
          {item.app !== 'files' && <AppChip app={item.app} />}
          <button type="button" className={`tb-details__preview tb-details__preview--${item.kind}`} aria-label={`Open a read-only preview of ${item.name}`} onDoubleClick={onOpen} onClick={item.kind === 'chat' ? undefined : onOpen}>
            <Preview item={item} large />
          </button>
          {item.kind === 'chat' ? (
            <button type="button" className="tb-pill tb-pill--white" onClick={onOpen}>
              Open preview
            </button>
          ) : (
            <p className="tb-section__meta">{fileLine}</p>
          )}
        </Section>
        <Section title={`${peopleTitle} · ${item.people.length}`}>
          <div className="tb-chips">
            {item.people.map((p) => (
              <PersonChip key={p.name} person={p} />
            ))}
          </div>
        </Section>
        {item.kind === 'chat' ? (
          <Section title="Details">
            <dl className="tb-dl">
              <dt>Trashed</dt>
              <dd>
                {item.trashedLabel} by {isMe(item.trashedBy) ? 'you' : item.trashedBy.name}
              </dd>
              {item.reason && (
                <>
                  <dt>Reason</dt>
                  <dd>“{item.reason}”</dd>
                </>
              )}
              <dt>Original location</dt>
              <dd>{item.location}</dd>
            </dl>
          </Section>
        ) : (
          <>
            <Section title="Moved to Trash Bin">
              <p className="tb-section__text">
                Trashed by <PersonChip person={item.trashedBy} /> on {item.trashedLabel} from {item.location}
              </p>
            </Section>
            {item.reason && (
              <Section title="Reason">
                <p className="tb-section__text">{item.reason}</p>
              </Section>
            )}
          </>
        )}
      </div>
      <footer className="tb-details__footer">
        <button type="button" className="tb-pill tb-pill--danger" onClick={onRemove}>
          Remove
        </button>
        <button type="button" className="tb-pill tb-pill--grey" onClick={onRestore}>
          Restore
        </button>
      </footer>
    </aside>
  );
}

function Snapshot({ item, onClose, onRestore, onRemove }: { item: TrashItem; onClose: () => void; onRestore: () => void; onRemove: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('.tb-snapshot__restore')?.focus();
  }, [item.id]);
  const byYou = isMe(item.trashedBy);
  const day = item.trashedLabel.split(',')[0];
  const body = (
    <div
      ref={ref}
      className="tb-snapshot"
      role="dialog"
      aria-label={`${item.name}, read-only snapshot`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="tb-snapshot__bar">
        <button type="button" className="tb-traffic__light tb-traffic__light--close" aria-label="Close snapshot" onClick={onClose} />
        <span className="tb-snapshot__badge">
          <IconLock size={14} /> Read-only snapshot
        </span>
        <button type="button" className="tb-pill tb-pill--grey tb-snapshot__restore" onClick={onRestore}>
          Restore
        </button>
      </div>
      <div className="tb-snapshot__card">
        <header className="tb-snapshot__head">
          {item.kind === 'chat' ? (
            <span className="tb-snapshot__group" aria-hidden="true">
              {item.people.slice(0, 4).map((p) => (
                <Avatar key={p.name} person={p} size={20} />
              ))}
            </span>
          ) : item.app !== 'files' ? (
            <img src={APP_ICON[item.app]} alt="" width={36} height={36} />
          ) : (
            <FileBadge kind={badgeKind(item)} size={30} />
          )}
          <div>
            <h2>{item.name}</h2>
            <p>
              {item.kind === 'chat'
                ? `${APP_LABEL[item.app]} · ${item.people.length} people · ${item.messageCount} messages`
                : `${APP_LABEL[item.app]} · ${item.summary ?? formatSize(item.size)} · Updated ${item.updatedLabel}`}
            </p>
          </div>
        </header>
        <div className={`tb-snapshot__body tb-snapshot__body--${item.kind}`}>
          {item.kind === 'chat' ? (
            <ol className="tb-chat">
              {item.messages!.map((m, i) =>
                m.mine ? (
                  <li key={i} className="tb-chat__mine">
                    <span className="tb-chat__meta">
                      {m.time} <IconDoubleCheck size={16} />
                    </span>
                    <p className="tb-chat__bubble">{m.text}</p>
                  </li>
                ) : (
                  <li key={i} className="tb-chat__msg">
                    <Avatar person={{ name: m.from, hue: m.hue ?? 200 }} size={32} />
                    <div>
                      <span className="tb-chat__meta">
                        {m.from} · {m.time}
                      </span>
                      <p className="tb-chat__bubble">{m.text}</p>
                    </div>
                  </li>
                ),
              )}
            </ol>
          ) : item.kind === 'folder' ? (
            <ul className="tb-folder">
              {['Consent form.pdf', 'New patient details.pdf', 'Medical history.pdf', 'Medication list.pdf', 'Emergency contacts.pdf', 'Privacy notice.pdf', 'Payment details.pdf', 'Referral.pdf'].map((f) => (
                <li key={f}>
                  <FileBadge kind="pdf" size={18} />
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <Preview item={item} large />
          )}
        </div>
        <p className="tb-snapshot__note">
          {byYou ? 'You' : item.trashedBy.name.split(' ')[0]} moved this {NOUN[item.kind]} to Trash Bin on {day}.{' '}
          <button type="button" onClick={onRemove}>
            Remove
          </button>
        </p>
      </div>
    </div>
  );
  return createPortal(body, document.body);
}

function ConfirmDialog({ title, body, action, onCancel, onConfirm }: { title: string; body: string; action: string; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('.tb-pill--grey')?.focus();
    return () => prev?.focus?.();
  }, []);
  return createPortal(
    <div className="tb-scrim" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        ref={ref}
        className="tb-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tb-dialog-title"
        aria-describedby="tb-dialog-body"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCancel();
          }
          if (e.key === 'Tab') {
            const btns = [...ref.current!.querySelectorAll<HTMLElement>('button')];
            const i = btns.indexOf(document.activeElement as HTMLElement);
            e.preventDefault();
            btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
          }
        }}
      >
        <img src="assets/trash/dock-trash.png" alt="" width={44} height={49} />
        <h2 id="tb-dialog-title">{title}</h2>
        <p id="tb-dialog-body">{body}</p>
        <div className="tb-dialog__actions">
          <button type="button" className="tb-pill tb-pill--grey" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="tb-pill tb-pill--red" onClick={onConfirm}>
            {action}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
