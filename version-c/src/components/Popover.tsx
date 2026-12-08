import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

interface PopoverProps {
  anchorRef: RefObject<HTMLElement>;
  align: 'left' | 'right';
  width: number;
  /** Called on outside click (which still reaches what was clicked) and on Esc. */
  onClose: (reason: 'outside' | 'escape') => void;
  className?: string;
  label: string;
  id?: string;
  children: ReactNode;
}

/**
 * A Status Bar surface (Quick Settings, Notifications, Action Hub, account
 * menu). Opens below its trigger with the Quick Settings slide/fade timing.
 */
export function StatusBarPopover({ anchorRef, align, width, onClose, className = '', label, id, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number }>({ top: 52 });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const top = r.bottom + 6;
      if (align === 'left') setPos({ top, left: Math.max(8, r.left) });
      else setPos({ top, right: Math.max(8, window.innerWidth - r.right) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchorRef, align]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onCloseRef.current('outside'); // No preventDefault: the click reaches its target.
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current('escape');
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorRef]);

  return (
    <div ref={ref} id={id} className={`sb-popover sb-popover--${align} ${className}`} style={{ ...pos, width }} aria-label={label} role="region">
      {children}
    </div>
  );
}

/** Up/Down/Home/End between menu items; Tab leaves (and closes) the menu. */
export function menuKeyDown(e: React.KeyboardEvent<HTMLElement>, onTabOut: () => void) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]'));
  if (!items.length) return;
  const i = items.indexOf(document.activeElement as HTMLElement);
  let next: number | null = null;
  if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length;
  else if (e.key === 'ArrowUp') next = i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else if (e.key === 'Tab') onTabOut();
  if (next !== null) {
    e.preventDefault();
    items[next].focus();
  }
}
