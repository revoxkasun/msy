import type { Role } from '../os/roles';
import { useRef, type PointerEvent } from 'react';
import { PatientsApp } from '../apps/patients/PatientsApp';
import { TrashApp } from '../apps/trash/TrashApp';
import type { AppWindow } from '../os/types';

interface Props {
  win: AppWindow;
  ownerName: string;
  /** What the person does: Patients shows what that role needs. */
  role?: Role;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onResize?: (frame: Frame) => void;
  onMaximize?: () => void;
  onClose: () => void;
  onText: (text: string) => void;
}

type Frame = { x: number; y: number; width: number; height: number };
type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
/** Below the Status Bar. */
const TOP = 48;

/** Handles on every edge and corner that resize a window, down to a smallest size. */
function ResizeHandles({ win, min, onResize }: { win: AppWindow; min: { w: number; h: number }; onResize: (f: Frame) => void }) {
  const start = useRef<{ edge: Edge; px: number; py: number; f: Frame } | null>(null);
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    let { x, y, width, height } = s.f;
    const right = x + width;
    const bottom = y + height;
    if (s.edge.includes('e')) width = Math.max(min.w, Math.min(s.f.width + dx, window.innerWidth - x));
    if (s.edge.includes('s')) height = Math.max(min.h, Math.min(s.f.height + dy, window.innerHeight - y));
    if (s.edge.includes('w')) {
      x = Math.max(0, Math.min(s.f.x + dx, right - min.w));
      width = right - x;
    }
    if (s.edge.includes('n')) {
      y = Math.max(TOP, Math.min(s.f.y + dy, bottom - min.h));
      height = bottom - y;
    }
    onResize({ x, y, width, height });
  };
  const end = () => {
    start.current = null;
    document.body.classList.remove('is-resizing');
  };
  return (
    <>
      {EDGES.map((edge) => (
        <span
          key={edge}
          className={`app-window__resize app-window__resize--${edge}`}
          aria-hidden="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            start.current = { edge, px: e.clientX, py: e.clientY, f: { x: win.x, y: win.y, width: win.width, height: win.height } };
            e.currentTarget.setPointerCapture?.(e.pointerId);
            document.body.classList.add('is-resizing');
          }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      ))}
    </>
  );
}

/** Pointer handlers that drag a window by the element they are spread on. */
export function useWindowDrag(win: AppWindow, onMove: (x: number, y: number) => void) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // Full screen windows stay put.
      if (win.maximized || (e.target as HTMLElement).closest('button, a, input, [role="menu"]')) return;
      drag.current = { dx: e.clientX - win.x, dy: e.clientY - win.y };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!drag.current) return;
      onMove(Math.max(0, e.clientX - drag.current.dx), Math.max(48, e.clientY - drag.current.dy));
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
  };
}

export function AppWindowView({ win, ownerName, role, onFocus, onMove, onResize, onMaximize, onClose, onText }: Props) {
  const dragHandlers = useWindowDrag(win, onMove);
  const frame = win.maximized ? { zIndex: 10 + win.z } : { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: 10 + win.z };
  const resizable = onResize && !win.maximized;

  if (win.appId === 'trash') {
    return (
      <section className={`app-window app-window--trash${win.maximized ? ' is-maximized' : ''}`} style={frame} aria-label={`${win.title} window`} data-window-id={win.id} onPointerDown={onFocus}>
        <TrashApp dragHandlers={dragHandlers} onClose={onClose} maximized={!!win.maximized} onMaximize={onMaximize} />
        {resizable && onResize && <ResizeHandles win={win} min={{ w: 820, h: 480 }} onResize={onResize} />}
      </section>
    );
  }

  if (win.appId === 'patients') {
    return (
      <section className={`app-window app-window--patients${win.maximized ? ' is-maximized' : ''}`} style={frame} aria-label={`${win.title} window`} data-window-id={win.id} onPointerDown={onFocus}>
        <PatientsApp dragHandlers={dragHandlers} onClose={onClose} maximized={!!win.maximized} onMaximize={onMaximize} role={role} />
        {resizable && onResize && <ResizeHandles win={win} min={{ w: 760, h: 480 }} onResize={onResize} />}
      </section>
    );
  }

  return (
    <section className={`app-window${win.maximized ? ' is-maximized' : ''}`} style={frame} aria-label={`${win.title} window`} data-window-id={win.id} onPointerDown={onFocus}>
      <div className="app-window__titlebar" {...dragHandlers}>
        <button type="button" className="app-window__close" aria-label={`Close ${win.title}`} onClick={onClose} />
        <h2 className="app-window__title">{win.title}</h2>
      </div>
      {/* Labelled directly (no id): background copies of the desktop must not repeat ids. */}
      <textarea
        aria-label={`${win.title} notes`}
        className="app-window__body"
        value={win.text}
        placeholder={`${ownerName}'s ${win.title.toLowerCase()} notes…`}
        onChange={(e) => onText(e.target.value)}
      />
      {resizable && onResize && <ResizeHandles win={win} min={{ w: 320, h: 200 }} onResize={onResize} />}
    </section>
  );
}
