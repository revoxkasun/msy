import { forwardRef, useEffect, useRef, useState } from 'react';
import { assets } from '../os/assets';
import { useOS } from '../os/context';
import { AccountMenu, AccountNameTrigger } from './AccountSwitcher';
import { RoleMenu, RoleTrigger } from './RoleSwitcher';
import { ActionHubPanel, QuickSettingsPanel } from './StatusPanels';
import { formatDayMonth, formatTime, useNow } from './useNow';

export const StatusBar = forwardRef<HTMLButtonElement, { onPower: () => void; accountId?: string; background?: boolean }>(function StatusBar({ onPower, accountId, background = false }, powerRef) {
  const [state, os] = useOS();
  const now = useNow();
  const settingsRef = useRef<HTMLButtonElement>(null);
  const hubRef = useRef<HTMLButtonElement>(null);
  const alertsRef = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLButtonElement>(null);
  const roleRef = useRef<HTMLButtonElement>(null);

  const account = os.account(accountId ?? state.activeId);
  // A background copy (switch animation) shows no menus or panels.
  const surface = background ? null : state.surface;
  const menuOpen = surface === 'account-menu';

  // Bell badge: unviewed standard + unresolved priority notifications. Rings when one arrives.
  const badge = os.badge();
  const [ringing, setRinging] = useState(false);
  const lastLive = useRef(state.live.length);
  useEffect(() => {
    if (state.live.length > lastLive.current) {
      setRinging(true);
      const t = setTimeout(() => setRinging(false), 1000);
      lastLive.current = state.live.length;
      return () => clearTimeout(t);
    }
    lastLive.current = state.live.length;
  }, [state.live.length]);

  return (
    <header className="status-bar">
      <img className="status-bar__bg" src={assets.statusBar.bg} alt="" aria-hidden="true" />

      {account && (
        <div className="status-bar__left">
          <AccountNameTrigger ref={accountRef} account={account} open={menuOpen} onClick={() => os.toggleSurface('account-menu')} />
          <RoleTrigger ref={roleRef} role={account.role} open={surface === 'role-menu'} onClick={() => os.toggleSurface('role-menu')} />
        </div>
      )}

      <div className="status-bar__icons">
        <p className="status-bar__date">
          {formatDayMonth(now)}&nbsp;&nbsp;{formatTime(now)}
        </p>
        <span className="status-bar__slot status-bar__slot--settings">
          <button
            ref={settingsRef}
            type="button"
            className={`status-icon status-icon--settings${surface === 'quick-settings' ? ' is-open' : ''}`}
            aria-label="Quick Settings"
            aria-expanded={surface === 'quick-settings'}
            onClick={() => os.toggleSurface('quick-settings')}
          >
            <img src={assets.statusBar.settings} alt="" width={24} height={24} />
          </button>
        </span>
        <span className="status-bar__slot status-bar__slot--power">
          <button ref={powerRef} type="button" className="status-icon status-icon--power" aria-label="Power" aria-haspopup="dialog" onClick={onPower}>
            <img src={assets.statusBar.power} alt="" width={20} height={20} />
          </button>
        </span>
        <span className="status-bar__slot status-bar__slot--metrics">
          <button
            ref={hubRef}
            type="button"
            className={`notif-pill notif-pill--hub${surface === 'action-hub' ? ' is-open' : ''}`}
            aria-label="Action Hub, 5 items"
            aria-expanded={surface === 'action-hub'}
            onClick={() => os.toggleSurface('action-hub')}
          >
            <span className="notif-pill__count notif-pill__count--hub">
              <img src={assets.statusBar.actionHubTags} alt="" width={24} height={10} />
              <span>5</span>
            </span>
            <span className="notif-pill__icon notif-pill__icon--hub">
              <img src={assets.statusBar.graph} alt="" width={22} height={22} />
            </span>
          </button>
        </span>
        <span className="status-bar__slot status-bar__slot--alerts">
          <button
            ref={alertsRef}
            type="button"
            data-bell
            className={`notif-pill${badge ? '' : ' notif-pill--empty'}${surface === 'notifications' ? ' is-open' : ''}`}
            aria-label={badge ? `Notifications, ${badge} new` : 'Notifications'}
            aria-expanded={surface === 'notifications'}
            aria-controls={surface === 'notifications' ? 'notification-tray' : undefined}
            onClick={() => os.toggleSurface('notifications')}
          >
            {badge > 0 && <span className="notif-pill__count">{badge > 99 ? '99+' : badge}</span>}
            <span className={`notif-pill__icon${ringing ? ' is-ringing' : ''}`}>
              <img src={assets.statusBar.bell} alt="" width={22} height={22} />
            </span>
          </button>
        </span>
      </div>

      {surface === 'quick-settings' && <QuickSettingsPanel state={state} os={os} anchorRef={settingsRef} />}
      {surface === 'action-hub' && <ActionHubPanel state={state} os={os} anchorRef={hubRef} />}
      {menuOpen && account && <AccountMenu state={state} os={os} anchorRef={accountRef} />}
      {surface === 'role-menu' && account && <RoleMenu role={account.role} os={os} anchorRef={roleRef} />}
    </header>
  );
});
