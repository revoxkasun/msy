import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './icons';

/** Events inside a dialog stay there: the canvas behind it doesn't pan, zoom or open its menu. */
const contain = (e: SyntheticEvent) => e.stopPropagation();

/**
 * A dialog over the Patients window. From inside the canvas, `portal` lifts it out to
 * the window itself, so it isn't scaled with the canvas.
 */
export function Modal({ title, onClose, children, portal = false, className = '' }: { title: string; onClose: () => void; children: ReactNode; portal?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  useLayoutEffect(() => {
    if (portal) setHost(anchor.current?.closest('.pt-app') ?? document.body);
  }, [portal]);
  useEffect(() => {
    if (portal && !host) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    (el?.querySelector<HTMLElement>('[autofocus], input, select, textarea') ?? el?.querySelector<HTMLElement>('button, [tabindex]'))?.focus();
    return () => prev?.focus?.();
  }, [portal, host]);
  const dialog = (
    <div
      className="pt-modal-scrim"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onDoubleClick={contain}
      onWheel={contain}
      onClick={contain}
      onContextMenu={contain}
    >
      <div
        ref={ref}
        className={`pt-modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
        }}
      >
        <header className="pt-modal__header">
          <h2 className="pt-modal__title">{title}</h2>
          <button type="button" className="pt-icon-btn" aria-label="Close" onClick={onClose}>
            <IconClose size={18} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
  if (!portal) return dialog;
  return (
    <>
      <span ref={anchor} hidden />
      {host && createPortal(dialog, host)}
    </>
  );
}
