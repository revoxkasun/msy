import { assets } from '../os/assets';
import type { AppId } from '../os/types';
import { useSyncExternalStore } from 'react';
import { trashStore } from '../apps/trash/data';

interface DockProps {
  openApps: Set<AppId>;
  onOpen: (app: AppId) => void;
}

function AppButton({ app, label, src, open, onOpen, badge }: { app: AppId; label: string; src: string; open: boolean; onOpen: (a: AppId) => void; badge?: number }) {
  return (
    <button type="button" className="dock-app" aria-label={open ? `${label}, open` : label} onClick={() => onOpen(app)}>
      <span className="dock-app__icon">
        <img src={src} alt="" width={54} height={54} draggable={false} />
      </span>
      {badge ? (
        <span className="dock-badge" aria-hidden="true">
          {badge}
        </span>
      ) : null}
      {open && <img className="dock-app__active" src={assets.dock.active} alt="" aria-hidden="true" />}
    </button>
  );
}

export function Dock({ openApps, onOpen }: DockProps) {
  const [f1a, f1b, f3a, f3b, f2, f4] = assets.dock.folder;
  const trashFull = useSyncExternalStore(trashStore.subscribe, trashStore.get).length > 0;
  const trashOpen = openApps.has('trash');
  return (
    <nav className="dock" aria-label="Dock">
      <div className="dock__glass" aria-hidden="true" />
      <div className="dock__darker" aria-hidden="true" />
      <div className="dock__row">
        <div className="dock-maisey">
          <span className="dock-maisey__avatar avatar" aria-hidden="true">
            <span className="avatar__fill" />
            <img className="avatar__img" src={assets.avatar('a156c')} alt="" />
            <span className="dock-maisey__overlay">
              <img src={assets.dock.maiseyOverlay} alt="" />
            </span>
            <span className="avatar__ring" />
          </span>
          <button type="button" className="dock-maisey__prompt">
            Ask Maisey
          </button>
          <span className="dock-maisey__tools">
            <button type="button" className="dock-maisey__tool" aria-label="Voice">
              <img src={assets.dock.mic} alt="" width={24} height={30} />
            </button>
            <img className="dock-maisey__sep" src={assets.dock.line} alt="" aria-hidden="true" />
            <button type="button" className="dock-maisey__tool" aria-label="Point">
              <img src={assets.dock.cursor} alt="" width={34} height={33} />
            </button>
          </span>
        </div>

        <div className="dock__apps">
          <button type="button" className="dock-plain" aria-label="Search">
            <img src={assets.dock.search} alt="" width={44} height={55} />
          </button>
          <AppButton app="workspace" label="Workspace" src={assets.dock.app1} open={openApps.has('workspace')} onOpen={onOpen} />
          <AppButton app="mail" label="Mail" src={assets.dock.app2} open={openApps.has('mail')} onOpen={onOpen} />
          <AppButton app="messages" label="Messages" src={assets.dock.app3} open={openApps.has('messages')} onOpen={onOpen} badge={5} />
          <button type="button" className="dock-app dock-app--files" aria-label={openApps.has('files') ? 'Files, open' : 'Files'} onClick={() => onOpen('files')}>
            <img src={assets.dock.files} alt="" width={54} height={52} />
            {openApps.has('files') && <img className="dock-app__active" src={assets.dock.active} alt="" aria-hidden="true" />}
          </button>
          <AppButton app="patients" label="Patients" src={assets.dock.patients} open={openApps.has('patients')} onOpen={onOpen} />
          <button type="button" className="dock-folder" aria-label="App folder">
            <span className="dock-folder__grid" aria-hidden="true">
              <span className="dock-folder__icon">
                <img src={f1a} alt="" />
                <img src={f1b} alt="" />
              </span>
              <span className="dock-folder__icon">
                <img src={f2} alt="" />
              </span>
              <span className="dock-folder__icon">
                <img src={f3a} alt="" />
                <img src={f3b} alt="" />
              </span>
              <span className="dock-folder__icon">
                <img src={f4} alt="" />
              </span>
            </span>
          </button>
          <img className="dock__divider" src={assets.dock.divider} alt="" aria-hidden="true" />
          <button type="button" className="dock-app dock-app--trash" aria-label={`Trash Bin${trashFull ? '' : ', empty'}${trashOpen ? ', open' : ''}`} onClick={() => onOpen('trash')}>
            <img src={trashFull ? 'assets/trash/dock-trash.png' : 'assets/trash/trash-empty.png'} alt="" width={49} height={55} draggable={false} />
            {trashOpen && <img className="dock-app__active" src={assets.dock.active} alt="" aria-hidden="true" />}
          </button>
          <span className="dock-people">
            <button type="button" className="dock-person" aria-label="Contact, 5 new messages">
              <img src={assets.dock.person1} alt="" width={44} height={44} />
              <span className="dock-badge dock-badge--person" aria-hidden="true">
                5
              </span>
            </button>
            <button type="button" className="dock-person" aria-label="Contact">
              <img src={assets.dock.person2} alt="" width={44} height={44} />
            </button>
          </span>
        </div>
      </div>
    </nav>
  );
}
