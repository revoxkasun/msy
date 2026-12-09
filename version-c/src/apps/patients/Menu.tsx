import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { EXIT_MS, useExit } from './motion';
import { IconCheck } from './icons';

const ITEM_SELECTOR = '[role^="menuitem"]:not([aria-disabled="true"])';

/** Up/Down/Home/End between the enabled items; Tab leaves (and closes) the menu. */
export function moveFocus(e: React.KeyboardEvent<HTMLElement>, onTabOut: () => void) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
  if (e.key === 'Tab') return onTabOut();
  if (!items.length) return;
  const i = items.indexOf(document.activeElement as HTMLElement);
  let next: number | null = null;
  if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length;
  else if (e.key === 'ArrowUp') next = i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  if (next !== null) {
    e.preventDefault();
    items[next].focus();
  }
}

export type MenuItem =
  | { divider: true }
  | {
      divider?: false;
      label: string;
      icon?: ReactNode;
      onSelect: () => void;
      disabled?: boolean;
      /** A toggle: shows a tick when on. */
      checked?: boolean;
      danger?: boolean;
      hint?: string;
    };

interface MenuButtonProps {
  /** Accessible name of the trigger. */
  label: string;
  items: MenuItem[];
  align?: 'left' | 'right';
  className?: string;
  /** What the trigger shows. */
  children: ReactNode;
  /** Lets a tile keep its hover look while its menu is open. */
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  title?: string;
}

/** A small glass dropdown inside the app window (title, export, range and tile menus). */
export function MenuButton({ label, items, align = 'left', className = '', children, onOpenChange, disabled, title }: MenuButtonProps) {
  const [open, setOpenState] = useState(false);
  // The menu fades out quickly when it closes.
  const [menuShown, menuLeaving] = useExit(open, Math.min(EXIT_MS, 120));
  const wrap = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChangeRef.current?.(v);
  };

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>(ITEM_SELECTOR)?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  return (
    <span className={`pt-menu-wrap ${open ? 'is-open' : ''}`} ref={wrap}>
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-label={label}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {children}
      </button>
      {menuShown && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          className={`pt-menu pt-menu--${align}${menuLeaving ? ' is-leaving' : ''}`}
          aria-hidden={menuLeaving || undefined}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
              return;
            }
            moveFocus(e, () => close(false));
          }}
        >
          {items.map((item, i) =>
            item.divider ? (
              <div key={`d${i}`} className="pt-menu__divider" role="separator" />
            ) : (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={item.checked}
                aria-disabled={item.disabled || undefined}
                className={`pt-menu__item${item.danger ? ' is-danger' : ''}`}
                tabIndex={-1}
                onClick={() => {
                  if (item.disabled) return;
                  close();
                  item.onSelect();
                }}
              >
                {item.icon && <span className="pt-menu__icon">{item.icon}</span>}
                <span className="pt-menu__label">{item.label}</span>
                {item.hint && <span className="pt-menu__hint">{item.hint}</span>}
                {item.checked && <IconCheck className="pt-menu__check" size={16} />}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  );
}
