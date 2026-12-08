import { forwardRef, useEffect, useRef } from 'react';
import type { OSController } from '../os/controller';
import { DEFAULT_ROLE, roleInfo, ROLES, type Role } from '../os/roles';
import { menuKeyDown, StatusBarPopover } from './Popover';

export const ROLE_MENU_ID = 'role-menu';

/** The person's role, beside their name: it decides what their apps show. */
export const RoleTrigger = forwardRef<HTMLButtonElement, { role?: Role; open: boolean; onClick: () => void }>(function RoleTrigger({ role, open, onClick }, ref) {
  const label = roleInfo(role).label;
  return (
    <button
      ref={ref}
      type="button"
      className={`role-trigger${open ? ' is-open' : ''}`}
      aria-label={`Viewing as ${label}. Change role`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? ROLE_MENU_ID : undefined}
      onClick={onClick}
    >
      {label}
      <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8l4 4 4-4" />
      </svg>
    </button>
  );
});

/** View as: Practice manager, Doctor, Nurse, Secretary or Accountant. */
export function RoleMenu({ role = DEFAULT_ROLE, os, anchorRef }: { role?: Role; os: OSController; anchorRef: React.RefObject<HTMLButtonElement> }) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, []);
  const close = (returnFocus: boolean) => {
    os.closeSurface();
    if (returnFocus) anchorRef.current?.focus();
  };
  return (
    <StatusBarPopover anchorRef={anchorRef} align="left" width={280} label="View as" className="role-menu" onClose={(reason) => close(reason === 'escape')}>
      <div ref={menuRef} id={ROLE_MENU_ID} role="menu" aria-label="View as" onKeyDown={(e) => menuKeyDown(e, () => close(false))}>
        <p className="role-menu__label section-label" aria-hidden="true">
          View as
        </p>
        {ROLES.map((r) => {
          const on = role === r.id;
          return (
            <button
              key={r.id}
              type="button"
              role="menuitemradio"
              aria-checked={on}
              tabIndex={-1}
              className={`account-role${on ? ' is-on' : ''}`}
              onClick={() => {
                if (!on) os.setRole(r.id);
                close(true);
              }}
            >
              <span className="account-role__text">
                <span className="account-role__label">{r.label}</span>
                <span className="account-role__blurb">{r.blurb}</span>
              </span>
              <span className="account-role__check" aria-hidden="true">
                {on && (
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 10.5l3.2 3.2L15 7" />
                  </svg>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </StatusBarPopover>
  );
}
