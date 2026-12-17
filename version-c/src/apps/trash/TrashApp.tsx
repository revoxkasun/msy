import './trash.css';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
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

type Confirm = { kind: 'restore'; items: TrashItem[] } | { kind: 'remove'; items: TrashItem[] } | { kind: 'empty' } | null;
interface Toast {
  id: number;
  message: ReactNode;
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
const TOAST_MS = 6000;

const NOUN: Record<TrashItem['kind'], string> = { chat: 'chat', report: 'report', folder: 'folder', task: 'task', image: 'image', pdf: 'document', doc: 'document' };
const TYPE: Record<TrashItem['kind'], string> = { chat: 'Chat', report: 'Report', folder: 'Folder', task: 'Task', image: 'Image', pdf: 'PDF document', doc: 'Document' };
const isMe = (p: Person) => p.name === 'You';
/** Shared with anyone else: restoring or removing it affects them too. */
const isShared = (i: TrashItem) => i.people.some((p) => !isMe(p));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2 weeks ago", from the most recent time something was trashed. */
export function ago(ms: number, now = Date.now()): string {
  const days = Math.floor((now - ms) / 86_400_000);
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 730) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}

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

interface Marquee {
  /** Where the drag started and where the pointer is, in the item area's scrolled coordinates. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Selected before the drag: kept when ⌘/Ctrl/Shift is held. */
  base: string[];
  moved: boolean;
}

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
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  /** The item keyboard focus sits on, and where a Shift-click range starts. */
  const [focusId, setFocusId] = useState<string | null>(null);
  const [snapshotId, setSnapshotId] = useState<string | null>(null);
  /** A trashed folder opened inside the bin, to look through its files. */
  const [folderId, setFolderId] = useState<string | null>(null);
  const [fileSel, setFileSel] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [marquee, setMarquee] = useState<Marquee | null>(null);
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

  const selectedItems = shown.filter((i) => selected.includes(i.id));
  const single = selectedItems.length === 1 ? selectedItems[0] : null;
  const multi = selectedItems.length > 1;
  const snapshot = items.find((i) => i.id === snapshotId) ?? null;
  // A folder that is restored, removed or filtered out closes.
  const folder = shown.find((i) => i.id === folderId && i.kind === 'folder') ?? null;
  const openFolder = (item: TrashItem) => {
    setSelected([]);
    setFileSel(null);
    setFolderId(item.id);
  };
  const closeFolder = () => {
    const id = folderId;
    setFolderId(null);
    setFileSel(null);
    if (id) {
      selectOne(id);
      requestAnimationFrame(() => focusItem(id));
    }
  };
  // The details panel animates in once, when it first appears, and out when it goes. Choosing another
  // item only swaps what it shows: no motion for something done this often.
  const [lastPanel, setLastPanel] = useState<TrashItem | null>(null);
  useEffect(() => {
    if (single) setLastPanel(single);
  }, [single]);
  const panelItem = single ?? lastPanel;
  const panelLeaving = !single && !!lastPanel;
  const filtering = by !== 'everyone' || apps.size > 0 || tags.size > 0 || query.trim() !== '';
  // Active filters as chips, in sidebar order: applications, then tags.
  const chips: FilterChip[] = [
    ...[...MAIN_APPS, ...MORE_APPS].filter((a) => apps.has(a)).map((a) => ({ key: `app:${a}`, label: APP_LABEL[a], remove: () => setApps((s) => toggle(s, a)) })),
    ...TAGS.filter((t) => tags.has(t.id)).map((t) => ({ key: `tag:${t.id}`, label: t.label, remove: () => setTags((s) => toggle(s, t.id)) })),
  ];
  const clearFilters = () => {
    setBy('everyone');
    setApps(new Set());
    setTags(new Set());
    setQuery('');
    setSearchOpen(false);
    setMoreFiltersOpen(false);
  };
  const totalSize = items.reduce((n, i) => n + i.size, 0);
  const lastTrashed = items.length ? Math.max(...items.map((i) => i.trashedAt)) : 0;

  // Items that left (restored, removed, filtered out) are no longer selected.
  useEffect(() => {
    const ids = shown.map((i) => i.id);
    setSelected((s) => (s.every((id) => ids.includes(id)) ? s : s.filter((id) => ids.includes(id))));
  }, [shown]);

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

  const say = (message: ReactNode, undo?: () => void) => setToast({ id: Date.now(), message, undo });

  const restoreNow = (list: TrashItem[]) => {
    const back = trashStore.restoreMany(list.map((i) => i.id));
    if (snapshotId && list.some((i) => i.id === snapshotId)) setSnapshotId(null);
    setSelected([]);
    say(
      list.length === 1 ? `Restored “${list[0].name}” to ${list[0].location}` : `Restored ${list.length} items to their original locations`,
      () => trashStore.put(...back),
    );
  };
  const removeNow = (list: TrashItem[]) => {
    const gone = trashStore.removeMany(list.map((i) => i.id));
    if (snapshotId && list.some((i) => i.id === snapshotId)) setSnapshotId(null);
    setSelected([]);
    say(
      <>
        Removed {list.length === 1 ? `“${list[0].name}”` : `${list.length} items`} from the <b>Trash Bin</b>
      </>,
      () => trashStore.put(...gone),
    );
  };
  /** One item goes straight back; several ask first (some may be shared). */
  const askRestore = (list: TrashItem[]) => (list.length === 1 ? restoreNow(list) : setConfirm({ kind: 'restore', items: list }));
  const askRemove = (list: TrashItem[]) => {
    setSnapshotId(null);
    setConfirm({ kind: 'remove', items: list });
  };

  const focusItem = useCallback((id: string) => listRef.current?.querySelector<HTMLElement>(`[data-item-id="${id}"]`)?.focus(), []);

  const selectOne = (id: string) => {
    setSelected([id]);
    setFocusId(id);
  };

  const onItemClick = (e: MouseEvent, item: TrashItem) => {
    if (e.shiftKey && focusId) {
      const a = shown.findIndex((i) => i.id === focusId);
      const b = shown.findIndex((i) => i.id === item.id);
      const range = shown.slice(Math.min(a, b), Math.max(a, b) + 1).map((i) => i.id);
      setSelected(e.metaKey || e.ctrlKey ? [...new Set([...selected, ...range])] : range);
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelected(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id]);
      setFocusId(item.id);
      return;
    }
    selectOne(item.id);
  };

  const onListKey = (e: KeyboardEvent) => {
    if (!shown.length || e.target instanceof HTMLInputElement) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setSelected(shown.map((i) => i.id));
      return;
    }
    const i = shown.findIndex((x) => x.id === focusId);
    let cols = 1;
    if (view === 'grid' && listRef.current) {
      const tiles = [...listRef.current.querySelectorAll<HTMLElement>('[data-item-id]')];
      cols = Math.max(1, tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length);
    }
    const move: Record<string, number> = view === 'grid' ? { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } : { ArrowDown: 1, ArrowUp: -1 };
    if (e.key in move) {
      e.preventDefault();
      const next = shown[Math.max(0, Math.min(shown.length - 1, i < 0 ? 0 : i + move[e.key]))];
      if (e.shiftKey) {
        setSelected((s) => (s.includes(next.id) ? s : [...s, next.id]));
        setFocusId(next.id);
      } else selectOne(next.id);
      focusItem(next.id);
    } else if (e.key === 'Enter' && single) {
      e.preventDefault();
      if (single.kind === 'folder') openFolder(single);
      else setSnapshotId(single.id);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItems.length) {
      e.preventDefault();
      askRemove(selectedItems);
    } else if (e.key === 'Escape' && selectedItems.length) {
      e.stopPropagation();
      setSelected([]);
    }
  };

  /* Drag on empty space to draw a selection box. */
  const areaPoint = (e: PointerEvent) => {
    const el = listRef.current!;
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left + el.scrollLeft, y: e.clientY - r.top + el.scrollTop };
  };
  const onAreaPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('[data-item-id]')) return;
    const p = areaPoint(e);
    // No text selection while drawing the box; keep keyboard focus in the item area.
    e.preventDefault();
    (e.currentTarget.querySelector<HTMLElement>('[tabindex="0"]') ?? e.currentTarget).focus({ preventScroll: true });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setMarquee({ x0: p.x, y0: p.y, x1: p.x, y1: p.y, base: e.metaKey || e.ctrlKey || e.shiftKey ? selected : [], moved: false });
  };
  const onAreaPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!marquee) return;
    const p = areaPoint(e);
    const moved = marquee.moved || Math.abs(p.x - marquee.x0) + Math.abs(p.y - marquee.y0) > 4;
    const next = { ...marquee, x1: p.x, y1: p.y, moved };
    setMarquee(next);
    if (!moved) return;
    const el = listRef.current!;
    const box = el.getBoundingClientRect();
    const L = Math.min(next.x0, next.x1) - el.scrollLeft + box.left;
    const R = Math.max(next.x0, next.x1) - el.scrollLeft + box.left;
    const T = Math.min(next.y0, next.y1) - el.scrollTop + box.top;
    const B = Math.max(next.y0, next.y1) - el.scrollTop + box.top;
    const hit = [...el.querySelectorAll<HTMLElement>('[data-item-id]')]
      .filter((t) => {
        const r = t.getBoundingClientRect();
        return r.left < R && r.right > L && r.top < B && r.bottom > T;
      })
      .map((t) => t.dataset.itemId!);
    setSelected([...new Set([...next.base, ...hit])]);
  };
  const onAreaPointerUp = () => {
    if (marquee && !marquee.moved && !marquee.base.length) setSelected([]);
    setMarquee(null);
  };
  const areaProps = {
    ref: listRef,
    role: 'listbox',
    'aria-label': 'Trashed items',
    'aria-multiselectable': true,
    onKeyDown: onListKey,
    onPointerDown: onAreaPointerDown,
    onPointerMove: onAreaPointerMove,
    onPointerUp: onAreaPointerUp,
    onPointerCancel: () => setMarquee(null),
  } as const;
  const marqueeBox = marquee?.moved && (
    <span
      className="tb-marquee"
      aria-hidden="true"
      style={{ left: Math.min(marquee.x0, marquee.x1), top: Math.min(marquee.y0, marquee.y1), width: Math.abs(marquee.x1 - marquee.x0), height: Math.abs(marquee.y1 - marquee.y0) }}
    />
  );

  const itemProps = (item: TrashItem) => ({
    'data-item-id': item.id,
    role: 'option',
    'aria-selected': selected.includes(item.id),
    'aria-label': `${item.name}, ${item.kind === 'folder' ? 'folder' : APP_LABEL[item.app]}, trashed by ${isMe(item.trashedBy) ? 'you' : item.trashedBy.name}`,
    tabIndex: item.id === (focusId && shown.some((i) => i.id === focusId) ? focusId : shown[0]?.id) ? 0 : -1,
    onClick: (e: MouseEvent) => onItemClick(e, item),
    onDoubleClick: () => {
      if (item.kind === 'folder') return openFolder(item);
      selectOne(item.id);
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
    <div
      className={`tb-app${snapshot ? ' is-inactive' : ''}`}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || confirm || snapshot) return;
        if (folder) {
          e.stopPropagation();
          closeFolder();
        } else if (filtering) {
          e.stopPropagation();
          clearFilters();
        }
      }}
    >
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
        {multi ? (
          <header className="tb-header tb-header--selection" {...dragHandlers}>
            <div className="tb-selbar" role="toolbar" aria-label={`${selectedItems.length} selected`}>
              <button type="button" className="tb-icon-btn tb-selbar__clear" aria-label="Clear selection" onClick={() => setSelected([])}>
                <IconClose size={16} />
              </button>
              <span className="tb-selbar__count" aria-live="polite">
                {selectedItems.length} selected
              </span>
              <button type="button" className="tb-pill" onClick={() => askRestore(selectedItems)}>
                Restore
              </button>
              <button type="button" className="tb-pill tb-pill--outline-red" onClick={() => askRemove(selectedItems)}>
                Remove
              </button>
            </div>
          </header>
        ) : (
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
            {chips.length > 0 && <ActiveFilters chips={chips} open={moreFiltersOpen} onOpenChange={setMoreFiltersOpen} onClear={clearFilters} />}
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
        )}

        {folder ? (
          <FolderView folder={folder} selected={fileSel} onSelect={setFileSel} onBack={closeFolder} />
        ) : items.length === 0 ? (
          <div className="tb-empty">
            <img src="assets/trash/trash-empty.png" alt="" width={56} height={62} />
            <h2>Your Trash Bin is empty</h2>
            <p>Items you delete appear here until you restore or remove them.</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="tb-noresults" role="status">
            <img src="assets/trash/no-results.png" alt="" width={160} height={120} />
            <h2>No Items found</h2>
            {filtering && (
              <>
                <p>
                  Press <kbd>Esc</kbd> to clear all filters.
                </p>
                <button type="button" className="tb-noresults__btn" onClick={clearFilters}>
                  Clear all filters
                </button>
              </>
            )}
          </div>
        ) : view === 'grid' ? (
          <div className="tb-grid" {...areaProps}>
            {shown.map((item) => (
              <div key={item.id} className={`tb-tile${selected.includes(item.id) ? ' is-selected' : ''}`} {...itemProps(item)}>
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
            {marqueeBox}
          </div>
        ) : (
          <div className="tb-list-wrap">
            <div className="tb-list__head" aria-hidden="true">
              <span>Document title</span>
              <span>Last updated</span>
              <span>Owner</span>
              <span>File size</span>
            </div>
            <div className="tb-list" {...areaProps}>
              {shown.map((item) => (
                <div key={item.id} className={`tb-row${selected.includes(item.id) ? ' is-selected' : ''}`} {...itemProps(item)}>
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
              {marqueeBox}
            </div>
          </div>
        )}

        {shown.length > 0 && !folder && (
          <footer className="tb-footer">
            <span>Last trashed {ago(lastTrashed)}</span>
            <span>{`${plural(items.length, 'item')} • ${formatSize(totalSize)}`}</span>
          </footer>
        )}

        {toast && (
          <div className="tb-toast" role="status" key={toast.id}>
            <span className="tb-toast__check" aria-hidden="true">
              <IconCheck size={11} />
            </span>
            <span>{toast.message}</span>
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
      {panelItem && (
        <Details
          item={panelItem}
          leaving={panelLeaving}
          onExited={() => setLastPanel(null)}
          onClose={() => setSelected([])}
          onOpen={() => setSnapshotId(panelItem.id)}
          onRestore={() => restoreNow([panelItem])}
          onRemove={() => askRemove([panelItem])}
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
          onRestore={() => restoreNow([snapshot])}
          onRemove={() => askRemove([snapshot])}
        />
      )}

      {confirm?.kind === 'restore' && (
        <RestoreDialog
          items={confirm.items}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            restoreNow(confirm.items);
            setConfirm(null);
          }}
        />
      )}
      {confirm?.kind === 'remove' && (
        <RemoveDialog
          items={confirm.items}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            removeNow(confirm.items);
            setConfirm(null);
          }}
        />
      )}
      {confirm?.kind === 'empty' && (
        <Dialog
          title="Empty Trash Bin?"
          body={`${plural(items.length, 'item')} will be deleted permanently, including items other people trashed.`}
          onCancel={() => setConfirm(null)}
          actions={
            <button
              type="button"
              className="tb-dialog__btn tb-dialog__btn--red"
              onClick={() => {
                const all = [...items];
                trashStore.empty();
                setSnapshotId(null);
                setConfirm(null);
                say('Emptied the Trash Bin', () => trashStore.put(...all));
              }}
            >
              Empty Trash Bin
            </button>
          }
        />
      )}
    </div>
  );
}

function SortMenu({ value, onPick, onClose }: { value: SortKey; onPick: (k: SortKey) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const away = (e: globalThis.PointerEvent) => !ref.current?.parentElement?.contains(e.target as Node) && onClose();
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

type FilterChip = { key: string; label: string; remove: () => void };
/** Chips shown in the header before the rest fold into "N more filters applied". */
const MAX_CHIPS = 3;

function Chip({ chip }: { chip: FilterChip }) {
  return (
    <button type="button" className="tb-chip" aria-label={`Remove filter ${chip.label}`} onClick={chip.remove}>
      {chip.label}
      <IconClose size={12} />
    </button>
  );
}

function ActiveFilters({ chips, open, onOpenChange, onClear }: { chips: FilterChip[]; open: boolean; onOpenChange: (open: boolean) => void; onClear: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const shownChips = chips.slice(0, MAX_CHIPS);
  const rest = chips.slice(MAX_CHIPS);
  const isOpen = open && rest.length > 0;
  useEffect(() => {
    if (!isOpen) return;
    const away = (e: globalThis.PointerEvent) => !ref.current?.contains(e.target as Node) && onOpenChange(false);
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [isOpen, onOpenChange]);
  return (
    <div className="tb-filters" role="group" aria-label="Active filters" onPointerDown={(e) => e.stopPropagation()}>
      {shownChips.map((c) => (
        <Chip key={c.key} chip={c} />
      ))}
      {rest.length > 0 ? (
        <div className="tb-filters__more" ref={ref}>
          <button type="button" className="tb-chip" aria-haspopup="true" aria-expanded={isOpen} onClick={() => onOpenChange(!isOpen)}>
            {rest.length} more {rest.length === 1 ? 'filter' : 'filters'} applied
            <IconCaretSolid />
          </button>
          {isOpen && (
            <div
              className="tb-filters__menu"
              role="group"
              aria-label="More filters"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onOpenChange(false);
                }
              }}
            >
              <div className="tb-filters__menu-chips">
                {rest.map((c) => (
                  <Chip key={c.key} chip={c} />
                ))}
              </div>
              <button type="button" className="tb-filters__clear tb-filters__clear--menu" onClick={onClear}>
                Clear
              </button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="tb-filters__clear" onClick={onClear}>
          Clear
        </button>
      )}
    </div>
  );
}

const IconCaretSolid = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 4.25h7L6 8.25z" fill="currentColor" />
  </svg>
);

/** A trashed folder opened inside the bin (Figma 682:20749): a path back to the bin and the folder's files. */
function FolderView({ folder, selected, onSelect, onBack }: { folder: TrashItem; selected: string | null; onSelect: (name: string | null) => void; onBack: () => void }) {
  const files = folder.files ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  const focusFile = (name: string) => listRef.current?.querySelector<HTMLElement>(`[data-file="${CSS.escape(name)}"]`)?.focus();
  useEffect(() => {
    // Land keyboard focus on the first file, so arrows and Esc work straight away.
    if (files[0]) focusFile(files[0].name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder.id]);
  const current = selected ?? files[0]?.name;
  return (
    <div className="tb-folderview">
      <nav className="tb-path" aria-label="Location">
        <button type="button" className="tb-path__link" onClick={onBack}>
          Trash Bin
        </button>
        <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
          <path d="M3.5 3.5 7 7l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="tb-path__current" aria-current="page">
          {folder.name}
        </span>
      </nav>
      {files.length === 0 ? (
        <div className="tb-empty">
          <h2>This folder is empty</h2>
        </div>
      ) : (
        <div
          ref={listRef}
          className="tb-grid tb-grid--files"
          role="listbox"
          aria-label={`Files in ${folder.name}`}
          onPointerDown={(e) => {
            if (!(e.target as HTMLElement).closest('[data-file]')) onSelect(null);
          }}
          onKeyDown={(e) => {
            const i = files.findIndex((f) => f.name === current);
            const cols = Math.max(1, Math.round((listRef.current?.clientWidth ?? 0) / 167));
            const move: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols };
            if (e.key in move) {
              e.preventDefault();
              const next = files[Math.max(0, Math.min(files.length - 1, i + move[e.key]))];
              onSelect(next.name);
              focusFile(next.name);
            } else if (e.key === 'Backspace' || (e.key === 'ArrowUp' && e.metaKey)) {
              e.preventDefault();
              onBack();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              if (selected) onSelect(null);
              else onBack();
            }
          }}
        >
          {files.map((f) => (
            <div
              key={f.name}
              data-file={f.name}
              className={`tb-tile${selected === f.name ? ' is-selected' : ''}`}
              role="option"
              aria-selected={selected === f.name}
              aria-label={f.name}
              tabIndex={f.name === current ? 0 : -1}
              onClick={() => onSelect(f.name)}
            >
              <span className={`tb-tile__preview tb-tile__preview--${f.kind}`}>
                <img className={`tb-preview__img tb-preview__img--${f.kind}`} src={f.thumb} alt="" draggable={false} />
                <span className="tb-tile__badge">
                  <FileBadge kind={f.kind} size={18} />
                </span>
              </span>
              <span className="tb-tile__name">
                <span className="tb-tile__label" title={f.name}>
                  {shortName(f.name)}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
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

/** Matches the exit animation in trash.css (.tb-details.is-leaving). */
const PANEL_EXIT_MS = 150;

function Details({
  item,
  leaving,
  onExited,
  onClose,
  onOpen,
  onRestore,
  onRemove,
}: {
  item: TrashItem;
  leaving: boolean;
  onExited: () => void;
  onClose: () => void;
  onOpen: () => void;
  onRestore: () => void;
  onRemove: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // A new item starts at the top; the panel itself stays put.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [item.id]);
  // Unmount once the exit has played (a timer, so reduced motion and test environments still finish).
  const exited = useRef(onExited);
  exited.current = onExited;
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => exited.current(), PANEL_EXIT_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  const peopleTitle = item.kind === 'chat' ? 'Members' : item.kind === 'task' ? 'Assigned to' : 'Shared with';
  const others = item.people.filter((p) => !isMe(p)).length;
  return (
    <aside
      className={`tb-details${leaving ? ' is-leaving' : ''}`}
      aria-label={`${item.name} details`}
      aria-hidden={leaving || undefined}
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
      <div className="tb-details__scroll" ref={scrollRef}>
        <Section>
          {item.app !== 'files' && <AppChip app={item.app} />}
          <button type="button" className={`tb-details__preview tb-details__preview--${item.kind}`} aria-label={`Open a read-only preview of ${item.name}`} tabIndex={-1} onClick={onOpen}>
            <Preview item={item} large />
          </button>
          <button type="button" className="tb-pill tb-pill--white" onClick={onOpen}>
            Open preview
          </button>
        </Section>
        <Section title={`${peopleTitle} · ${item.people.length}`}>
          <div className="tb-chips">
            {item.people.map((p) => (
              <PersonChip key={p.name} person={p} />
            ))}
          </div>
          {others > 0 && (
            <p className="tb-section__note">
              Restoring makes it visible to {others === 1 ? 'the other person' : `all ${item.people.length}`} again.
            </p>
          )}
        </Section>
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
            <dd>
              <span className="tb-chip tb-chip--loc">
                {item.app === 'files' ? <FileBadge kind="doc" size={14} /> : <img src={APP_ICON[item.app]} alt="" width={14} height={14} />}
                {item.location}
              </span>
            </dd>
            <dt>Type</dt>
            <dd>{TYPE[item.kind]}</dd>
            <dt>Size</dt>
            <dd>{formatSize(item.size)}</dd>
            {item.summary && (
              <>
                <dt>Contents</dt>
                <dd>{item.summary}</dd>
              </>
            )}
            <dt>Owner</dt>
            <dd>
              <PersonChip person={item.owner} />
            </dd>
            {item.createdLabel && (
              <>
                <dt>Created</dt>
                <dd>{item.createdLabel}</dd>
              </>
            )}
            <dt>{item.kind === 'chat' ? 'Last message' : 'Last updated'}</dt>
            <dd>{item.updatedLabel}</dd>
          </dl>
        </Section>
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
  const sub =
    item.kind === 'chat'
      ? `${APP_LABEL[item.app]} · ${plural(item.people.length, 'person', 'people')} · ${item.messageCount} messages`
      : item.kind === 'folder'
        ? `${APP_LABEL[item.app]} · ${plural(item.people.length, 'person', 'people')} · ${plural(item.files?.length ?? 0, 'item')}`
        : `${APP_LABEL[item.app]} · ${item.summary ?? formatSize(item.size)} · Updated ${item.updatedLabel}`;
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
          ) : item.kind === 'folder' ? (
            <img src="assets/trash/folder.png" alt="" width={36} height={32} />
          ) : item.app !== 'files' ? (
            <img src={APP_ICON[item.app]} alt="" width={36} height={36} />
          ) : (
            <FileBadge kind={badgeKind(item)} size={30} />
          )}
          <div>
            <h2>{item.name}</h2>
            <p>{sub}</p>
          </div>
        </header>
        {item.kind === 'folder' && (
          <nav className="tb-crumbs" aria-label="Location">
            <span>Bin</span>
            <IconCaret size={14} style={{ transform: 'rotate(-90deg)' }} />
            <span aria-current="page">{item.name}</span>
          </nav>
        )}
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
            <ul className="tb-folder" aria-label={`Files in ${item.name}`}>
              {(item.files ?? []).map((f) => (
                <li key={f.name} className="tb-folder__file">
                  <span className={`tb-folder__thumb tb-folder__thumb--${f.kind}`}>
                    <img src={f.thumb} alt="" draggable={false} />
                    <span className="tb-folder__badge">
                      <FileBadge kind={f.kind} size={16} />
                    </span>
                  </span>
                  <span className="tb-folder__name" title={f.name}>
                    {f.name}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Preview item={item} large />
          )}
        </div>
        <p className="tb-snapshot__note">
          {byYou ? 'You' : item.trashedBy.name.split(' ')[0]} moved this {NOUN[item.kind]} to the Trash Bin on {day}.{' '}
          <button type="button" onClick={onRemove}>
            Remove
          </button>
        </p>
      </div>
    </div>
  );
  return createPortal(body, document.body);
}

/** A dialog inside the window: the window dims behind it; the desktop doesn't. */
function Dialog({ title, body, children, actions, onCancel, initial }: { title: string; body: string; children?: ReactNode; actions: ReactNode; onCancel: () => void; initial?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>(initial ?? '.tb-dialog__btn')?.focus();
    return () => prev?.focus?.();
  }, [initial]);
  return (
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
            const els = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')];
            const i = els.indexOf(document.activeElement as HTMLElement);
            e.preventDefault();
            els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
          }
        }}
      >
        <div className="tb-dialog__header">
          <h2 id="tb-dialog-title">{title}</h2>
          <p className="tb-dialog__body" id="tb-dialog-body">
            {body}
          </p>
        </div>
        {children}
        <div className="tb-dialog__actions">
          <button type="button" className="tb-dialog__btn" onClick={onCancel}>
            Cancel
          </button>
          {actions}
        </div>
      </div>
    </div>
  );
}

function RestoreDialog({ items, onCancel, onConfirm }: { items: TrashItem[]; onCancel: () => void; onConfirm: () => void }) {
  const shared = items.filter(isShared).length;
  return (
    <Dialog
      title={`Restore ${plural(items.length, 'item')}?`}
      body={
        shared > 0
          ? `You have ${plural(shared, 'shared item')} in Trash. Restoring ${shared === 1 ? 'it' : 'them'} will make ${shared === 1 ? 'it' : 'them'} visible to collaborators again.`
          : `${items.length === 1 ? 'It goes' : 'They go'} back to ${items.length === 1 ? 'its' : 'their'} original location.`
      }
      onCancel={onCancel}
      initial=".tb-dialog__btn--blue"
      actions={
        <button type="button" className="tb-dialog__btn tb-dialog__btn--blue" onClick={onConfirm}>
          Restore
        </button>
      }
    />
  );
}

/** Removing is permanent for everyone it's shared with, so it asks why first. */
function RemoveDialog({ items, onCancel, onConfirm }: { items: TrashItem[]; onCancel: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState('');
  const shared = items.some(isShared);
  const ok = note.trim().length > 0;
  return (
    <Dialog
      title="Are you sure?"
      body={
        shared
          ? 'Shared files will be removed from your view and collaborators view. To proceed you have to first mention the reason to delete it.'
          : `${items.length === 1 ? `“${items[0].name}” will be` : `${items.length} items will be`} deleted permanently. To proceed you have to first mention the reason to delete it.`
      }
      onCancel={onCancel}
      initial="textarea"
      actions={
        <button type="button" className="tb-dialog__btn tb-dialog__btn--red" disabled={!ok} onClick={() => onConfirm(note.trim())}>
          Remove from Trash
        </button>
      }
    >
      <label className="tb-note">
        <span className="tb-note__label">
          Note<span aria-hidden="true">*</span>
        </span>
        <textarea
          rows={3}
          required
          aria-required="true"
          value={note}
          placeholder="Why are you removing this?"
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && ok) onConfirm(note.trim());
          }}
        />
      </label>
    </Dialog>
  );
}
