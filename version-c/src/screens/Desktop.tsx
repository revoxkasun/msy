import { useEffect, useRef, useState } from 'react';
import { Fog, Wallpaper } from '../components/Backdrop';
import { AppWindowView } from '../components/AppWindowView';
import { Dock } from '../components/Dock';
import { StatusBar } from '../components/StatusBar';
import { LiveNotifications } from '../components/notifications/LiveNotifications';
import { NotificationTrayHost } from '../components/notifications/NotificationTray';
import { useOS } from '../os/context';
import type { AppWindow } from '../os/types';

interface DesktopProps {
  /** Just signed in: cross-fade from the blurred Login state to the wallpaper. */
  entering?: boolean;
  returningFromSession?: boolean;
  /** Rendered under the Fog while a passkey is requested: not interactive. */
  background?: boolean;
  /** Background only: show this person's desktop instead of the active one (switch animation). */
  accountId?: string;
  windows?: AppWindow[];
}

const CROSS_FADE_MS = 600;

export function Desktop({ entering: enteringProp = false, returningFromSession = false, background = false, accountId, windows }: DesktopProps) {
  const [state, os] = useOS();
  // Held locally: later re-renders (the toast, typing) must not cut the cross-fade short.
  const [entering, setEntering] = useState(enteringProp);
  useEffect(() => {
    if (!entering) return;
    const id = setTimeout(() => setEntering(false), CROSS_FADE_MS);
    return () => clearTimeout(id);
  }, [entering]);
  const powerRef = useRef<HTMLButtonElement>(null);
  const owner = os.account(accountId ?? state.activeId);
  const shownWindows = windows ?? state.windows;

  useEffect(() => {
    if (returningFromSession && !background) powerRef.current?.focus();
  }, [returningFromSession, background]);

  // Scripted notifications for user testing, once the person is on their desktop.
  useEffect(() => {
    if (!background) os.startDemoArrivals();
  }, [background, os, state.activeId]);

  if (!owner) return null;
  const openApps = new Set(shownWindows.map((w) => w.appId));
  const fullScreen = shownWindows.some((w) => w.maximized);

  const content = (
    <>
      <Wallpaper account={owner} />
      <div className={`${entering ? 'desktop__layer desktop__layer--enter' : 'desktop__layer'}${fullScreen ? ' is-fullscreen' : ''}`}>
        <StatusBar ref={powerRef} accountId={owner.id} background={background} onPower={() => os.openSessionScreen()} />
        <div className="desktop__windows">
          {shownWindows.map((w) => (
            <AppWindowView
              key={w.id}
              win={w}
              ownerName={owner.firstName}
              role={owner.role}
              onFocus={() => os.focusWindow(w.id)}
              onMove={(x, y) => os.moveWindow(w.id, x, y)}
              onResize={(f) => os.resizeWindow(w.id, f)}
              onMaximize={() => os.toggleMaximize(w.id)}
              onClose={() => os.closeWindow(w.id)}
              onText={(t) => os.setWindowText(w.id, t)}
            />
          ))}
        </div>
        {/* In full screen the Dock hides; it comes back when the pointer reaches the bottom edge. */}
        {fullScreen && <div className="dock-reveal" aria-hidden="true" />}
        <Dock openApps={openApps} onOpen={(app) => os.openApp(app)} />
        {!background && <LiveNotifications />}
        {!background && <NotificationTrayHost />}
      </div>
      {entering && <Fog className="fog--leaving" />}
    </>
  );

  if (background) {
    return (
      <div className="screen desktop" aria-hidden="true" {...{ inert: '' }}>
        {content}
      </div>
    );
  }

  return (
    <main className="screen desktop" aria-label={`${owner.firstName}'s desktop`}>
      {content}
    </main>
  );
}
