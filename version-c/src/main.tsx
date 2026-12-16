import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { seedAccounts } from './os/accounts';
import { OSContext } from './os/context';
import { OSController } from './os/controller';
import type { AppId } from './os/types';
import { createWebAuthnProvider, SimulatedPasskeyProvider, type PasskeyProvider } from './os/passkey';
import './styles.css';

/**
 * Maisey OS — account switching, Version C: the account switcher at the left
 * end of the Status Bar.
 *
 * Optional URL parameters for testing:
 *   ?accounts=4        number of saved accounts (1–10, default 10)
 *   ?unread=1          show unread counts for other accounts
 *   ?incoming=0        no scripted incoming notifications
 *   ?passkey=webauthn  real platform passkey prompt (needs an auth server)
 *   ?recent=5          minutes after leaving in which switching back skips the passkey (0 = always ask)
 *   ?app=trash         open an app on load (workspace, mail, messages, files, patients, trash)
 */
const params = new URLSearchParams(location.search);
const count = Number(params.get('accounts') ?? 10);
const accounts = seedAccounts(Number.isFinite(count) && count >= 1 ? count : 10);

const passkey: PasskeyProvider =
  params.get('passkey') === 'webauthn'
    ? createWebAuthnProvider({
        getChallenge: async () => crypto.getRandomValues(new Uint8Array(32)),
        verifyAssertion: async () => {
          throw new Error('Connect verifyAssertion to the auth server before using real passkeys.');
        },
      })
    : new SimulatedPasskeyProvider();

const recentMinutes = Number(params.get('recent') ?? 5);

const os = new OSController({
  accounts,
  recentSwitchMs: (Number.isFinite(recentMinutes) && recentMinutes >= 0 ? recentMinutes : 5) * 60_000,
  activeId: accounts[0].id,
  passkey,
  settings: {
    showUnreadCounts: params.get('unread') === '1',
    incomingNotifications: params.get('incoming') !== '0',
  },
});

const APPS: AppId[] = ['workspace', 'mail', 'messages', 'files', 'patients', 'trash'];
// ?app=trash, or <html data-start-app="trash"> where the page can't take a query string (a hosted preview).
const startApp = (params.get('app') ?? document.documentElement.dataset.startApp ?? null) as AppId | null;
if (startApp && APPS.includes(startApp)) os.openApp(startApp);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OSContext.Provider value={os}>
      <App passkey={passkey} />
    </OSContext.Provider>
  </StrictMode>,
);
