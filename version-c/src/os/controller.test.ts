import { byRecentUse, seedAccounts } from './accounts';
import { OSController } from './controller';
import { SimulatedPasskeyProvider, type PasskeyProvider, type PasskeyResult } from './passkey';
import { SessionVault } from './vault';

const flush = () => new Promise((r) => setTimeout(r, 0));

/** By default every switch asks for the passkey (recentSwitchMs: 0); the recent-switch tests opt in. */
function setup(count = 4, recentSwitchMs = 0) {
  const accounts = seedAccounts(count, 1_000_000);
  const passkey = new SimulatedPasskeyProvider();
  let offset = 0;
  const os = new OSController({
    accounts,
    activeId: 'daniel',
    passkey,
    loadingMs: 0,
    resumeDelayMs: 0,
    recentSwitchMs,
    now: () => Date.now() + offset,
    settings: { incomingNotifications: false },
  });
  return { os, passkey, advance: (ms: number) => (offset += ms) };
}

async function approve(passkey: SimulatedPasskeyProvider) {
  await flush();
  passkey.pending!.approve();
  for (let i = 0; i < 10; i++) await flush();
}

describe('switching accounts', () => {
  it('A → B → A restores A, and returning to A needs A’s passkey', async () => {
    const { os, passkey } = setup();
    os.openApp('mail');
    os.openApp('messages');
    const [mail] = os.getState().windows;
    os.setWindowText(mail.id, 'Daniel private draft');
    os.moveWindow(mail.id, 300, 222);
    os.resizeWindow(mail.id, { x: 300, y: 222, width: 640, height: 420 });
    expect(os.getState().windows[0]).toMatchObject({ width: 640, height: 420 });
    os.toggleMaximize(mail.id);
    expect(os.getState().windows[0]).toMatchObject({ maximized: true, width: 640 });
    os.toggleMaximize(mail.id);
    expect(os.getState().windows[0]).toMatchObject({ maximized: false, x: 300, y: 222, width: 640, height: 420 });
    const aWindows = os.getState().windows;

    os.openSessionScreen();
    os.selectAccount('hayden', { kind: 'session' });
    await flush();
    expect(passkey.pending?.account.id).toBe('hayden');
    await approve(passkey);

    let s = os.getState();
    expect(s.activeId).toBe('hayden');
    expect(s.view.kind).toBe('desktop');
    expect(s.windows).toEqual([]); // fresh session
    // None of A's content is reachable while B is active.
    expect(JSON.stringify(s)).not.toContain('Daniel private draft');
    expect(os.vault.has('daniel')).toBe(true);

    os.openApp('files');
    os.openSessionScreen();
    os.selectAccount('daniel', { kind: 'session' });
    await flush();
    expect(passkey.pending?.account.id).toBe('daniel'); // A's own passkey
    await approve(passkey);

    s = os.getState();
    expect(s.activeId).toBe('daniel');
    expect(s.windows).toEqual(aWindows);
    expect(os.vault.has('hayden')).toBe(true);
  });

  it('cancel returns to the session screen, leaves A unchanged and refocuses the tile', async () => {
    const { os, passkey } = setup();
    os.openApp('mail');
    const before = os.getState().windows;
    os.openSessionScreen();
    os.selectAccount('hayden', { kind: 'session' });
    await flush();
    passkey.pending!.cancel();
    await flush();
    const s = os.getState();
    expect(s.view).toEqual({ kind: 'session' });
    expect(s.activeId).toBe('daniel');
    expect(s.windows).toBe(before);
    expect(s.focusReturn).toBe('hayden');
    expect(os.vault.has('hayden')).toBe(false);
  });

  it('failure stays on the focused account in the failed state and changes nothing', async () => {
    const { os, passkey } = setup();
    await os.lockScreen();
    os.selectAccount('hayden', { kind: 'lock', mode: 'default' });
    await flush();
    passkey.pending!.fail();
    await flush();
    const s = os.getState();
    expect(s.view).toMatchObject({ kind: 'passkey', accountId: 'hayden', phase: 'failed' });
    expect(s.activeId).toBeNull();
    expect(s.lockedId).toBe('daniel');
    expect(os.vault.has('daniel')).toBe(true);
  });

  it('cancel from the lock screen returns to the lock screen with the session still locked', async () => {
    const { os, passkey } = setup();
    await os.lockScreen();
    os.selectAccount('melisa', { kind: 'lock', mode: 'default' });
    await flush();
    passkey.pending!.cancel();
    await flush();
    expect(os.getState().view).toMatchObject({ kind: 'lock', mode: 'default' });
    expect(os.getState().activeId).toBeNull();
    expect(os.vault.has('daniel')).toBe(true);
  });

  it('the current account is not an action', async () => {
    const { os, passkey } = setup();
    os.openSessionScreen();
    os.selectAccount('daniel', { kind: 'session' });
    await flush();
    expect(passkey.pending).toBeNull();
    expect(os.getState().view).toEqual({ kind: 'session' });
  });

  it('never opens a session without a passkey proof for that account', async () => {
    const accounts = seedAccounts(3, 1_000_000);
    let stolen: PasskeyResult | null = null;
    const otherProvider = new SimulatedPasskeyProvider();
    const forged: PasskeyProvider = {
      async request() {
        // A proof minted for another account must not unlock this one.
        const p = otherProvider.request(accounts[2], new AbortController().signal);
        otherProvider.pending!.approve();
        stolen = await p;
        return stolen;
      },
    };
    const os = new OSController({ accounts, activeId: 'daniel', passkey: forged, loadingMs: 0 });
    os.openSessionScreen();
    os.selectAccount('hayden', { kind: 'session' });
    for (let i = 0; i < 10; i++) await flush();
    expect(os.getState().activeId).toBe('daniel');
    expect(os.getState().view).toMatchObject({ kind: 'passkey', phase: 'failed' });
  });

  it('the vault refuses to open without a proof for the account', async () => {
    const vault = new SessionVault();
    await vault.seal('daniel', { windows: [] });
    const p = new SimulatedPasskeyProvider();
    const req = p.request(seedAccounts(2)[1], new AbortController().signal);
    p.pending!.approve();
    const result = await req;
    if (result.status !== 'success') throw new Error('expected success');
    await expect(vault.open('daniel', result.proof)).rejects.toThrow();
  });

  it('"All accounts" locks the session and opens the account grid', async () => {
    const { os } = setup();
    await os.showAllAccounts();
    expect(os.getState().view).toMatchObject({ kind: 'lock', mode: 'all' });
    expect(os.getState().activeId).toBeNull();
    expect(os.vault.has('daniel')).toBe(true);
  });

  it('switching from the lock screen restores the locked user’s own session only with their passkey', async () => {
    const { os, passkey } = setup();
    os.openApp('workspace');
    await os.lockScreen();
    os.selectAccount('daniel', { kind: 'lock', mode: 'default' });
    await approve(passkey);
    expect(os.getState().activeId).toBe('daniel');
    expect(os.getState().windows.map((w) => w.appId)).toEqual(['workspace']);
  });

  it('lists the most recently used account first after switching', async () => {
    const { os, passkey } = setup(6);
    os.selectAccount('benjamin', { kind: 'session' });
    await approve(passkey);
    // Benjamin is active; Daniel was used until just now; then the rest by last use.
    expect(byRecentUse(os.getState().accounts).map((a) => a.id).slice(0, 4)).toEqual(['benjamin', 'daniel', 'hayden', 'melisa']);

    os.selectAccount('ethan', { kind: 'status-bar' });
    await approve(passkey);
    expect(byRecentUse(os.getState().accounts).map((a) => a.id)).toEqual(['ethan', 'benjamin', 'daniel', 'hayden', 'melisa', 'shermila']);
  });

  it('marks the previous person as signed in and shows the toast', async () => {
    const { os, passkey } = setup();
    os.selectAccount('hayden', { kind: 'session' });
    await approve(passkey);
    expect(os.getState().keptIds).toEqual(['daniel']);
    expect(os.getState().toast?.message).toBe("Signed in as Hayden Clarke. Daniel Ross's session is locked.");

    os.selectAccount('daniel', { kind: 'status-bar' });
    await approve(passkey);
    expect(os.getState().keptIds).toEqual(['hayden']);
    expect(os.getState().toast?.message).toBe("Welcome back, Daniel Ross. Hayden Clarke's session is locked.");
  });

  it('unlocking your own session says welcome back only', async () => {
    const { os, passkey } = setup();
    await os.lockScreen();
    os.selectAccount('daniel', { kind: 'lock', mode: 'default' });
    await approve(passkey);
    expect(os.getState().toast?.message).toBe('Welcome back, Daniel Ross.');
  });

  it('cancel from the Status Bar reopens the account menu with focus on the row', async () => {
    const { os, passkey } = setup();
    os.toggleSurface('account-menu');
    os.selectAccount('melisa', { kind: 'status-bar' });
    expect(os.getState().surface).toBeNull(); // the menu closes when a switch starts
    await flush();
    passkey.pending!.cancel();
    await flush();
    expect(os.getState()).toMatchObject({ view: { kind: 'desktop' }, surface: 'account-menu', focusReturn: 'melisa', activeId: 'daniel' });
  });

  it('only one Status Bar surface is open at a time', () => {
    const { os } = setup();
    os.toggleSurface('quick-settings');
    os.toggleSurface('account-menu');
    expect(os.getState().surface).toBe('account-menu');
    os.toggleSurface('notifications');
    expect(os.getState().surface).toBe('notifications');
    os.toggleSurface('notifications');
    expect(os.getState().surface).toBeNull();
  });

  it('removes an account from the device, closing any kept session', async () => {
    const { os, passkey } = setup();
    os.selectAccount('hayden', { kind: 'session' });
    await approve(passkey);
    await os.manageAccounts(); // Hayden locked; Daniel and Hayden kept
    expect(os.getState().keptIds).toEqual(['daniel', 'hayden']);
    os.removeAccount('daniel');
    const s = os.getState();
    expect(s.accounts.map((a) => a.id)).not.toContain('daniel');
    expect(s.keptIds).toEqual(['hayden']);
    expect(os.vault.has('daniel')).toBe(false);
    os.removeAccount('hayden'); // the locked person
    expect(os.getState().lockedId).toBeNull();
  });

  it('cannot remove accounts while someone is signed in on screen', () => {
    const { os } = setup();
    os.removeAccount('hayden');
    expect(os.getState().accounts).toHaveLength(4);
  });
});

describe('notifications follow the person', () => {
  const setupN = () => {
    const accounts = seedAccounts(3, 1_000_000);
    const passkey = new SimulatedPasskeyProvider();
    const os = new OSController({ accounts, activeId: 'daniel', passkey, loadingMs: 0, recentSwitchMs: 0, settings: { incomingNotifications: false } });
    return { os, passkey };
  };

  it('starts with the active person’s own notifications', () => {
    const { os } = setupN();
    expect(os.getState().notifications.length).toBeGreaterThan(5);
    expect(os.getState().notifications.some((x) => x.body.includes('Daniel'))).toBe(true);
  });

  it('closing the tray clears the badge for standard notifications only', () => {
    const { os } = setupN();
    const persistent = os.getState().notifications.filter((x) => x.persistent).length;
    expect(os.badge()).toBeGreaterThan(persistent);
    os.toggleSurface('notifications');
    os.toggleSurface('notifications');
    expect(os.badge()).toBe(persistent);
  });

  it('click-to-resolve moves it to the Action Hub and opens the app', () => {
    const { os } = setupN();
    const msg = os.getState().notifications.find((x) => x.appId === 'messages')!;
    os.resolveNotification(msg.id);
    expect(os.getState().notifications.find((x) => x.id === msg.id)).toBeUndefined();
    expect(os.getState().archived[0].id).toBe(msg.id);
    expect(os.getState().windows.map((w) => w.appId)).toContain('messages');
  });

  it('critical and warning alerts cannot be dismissed, only resolved', () => {
    const { os } = setupN();
    const critical = os.getState().notifications.find((x) => x.kind === 'critical')!;
    os.dismissNotifications([critical.id]);
    expect(os.getState().notifications.some((x) => x.id === critical.id)).toBe(true);
    os.actOnNotification(critical.id, 'Secure Account');
    expect(os.getState().notifications.some((x) => x.id === critical.id)).toBe(false);
  });

  it('A’s notifications are sealed while B is active, redacted on the lock screen, and restored for A', async () => {
    const { os, passkey } = setupN();
    const dismissed = os.getState().notifications.find((x) => x.kind === 'message')!;
    os.dismissNotifications([dismissed.id]);
    const before = os.getState().notifications.map((x) => x.id);

    os.selectAccount('hayden', { kind: 'session' });
    await approve(passkey);
    const s = os.getState();
    expect(JSON.stringify(s.notifications)).not.toContain('Daniel');
    expect(JSON.stringify(s.archived)).not.toContain('Daniel');
    // Daniel's lock-screen summary carries no message content.
    expect(JSON.stringify(s.lockPreviews.daniel)).not.toContain('Good morning');

    os.selectAccount('daniel', { kind: 'session' });
    await approve(passkey);
    expect(os.getState().notifications.map((x) => x.id)).toEqual(before);
    expect(os.getState().archived.some((x) => x.id === dismissed.id)).toBe(true);
  });

  it('incoming notifications land on screen and in the tray', () => {
    const { os } = setupN();
    const n = { ...os.getState().notifications[0], id: 'new-1', createdAt: Date.now(), viewed: false };
    os.pushNotification(n);
    expect(os.getState().live).toEqual(['new-1']);
    expect(os.getState().notifications[0].id).toBe('new-1');
    os.hideLive('new-1');
    expect(os.getState().live).toEqual([]);
    expect(os.getState().notifications[0].id).toBe('new-1');
  });
});

describe('switching back within 5 minutes', () => {
  const FIVE_MIN = 5 * 60_000;
  const statusBar = { kind: 'status-bar' } as const;

  async function danielToHayden(os: OSController, passkey: SimulatedPasskeyProvider) {
    os.selectAccount('hayden', statusBar);
    await approve(passkey);
    expect(os.getState().activeId).toBe('hayden');
  }

  it('skips the passkey when switching back within 5 minutes of leaving, and restores the session', async () => {
    const { os, passkey, advance } = setup(4, FIVE_MIN);
    os.openApp('mail');
    const aWindows = os.getState().windows;
    await danielToHayden(os, passkey);
    advance(FIVE_MIN - 1000);
    expect(os.canSwitchWithoutPasskey('daniel')).toBe(true);
    os.selectAccount('daniel', statusBar);
    expect(os.getState().view).toMatchObject({ kind: 'passkey', phase: 'resuming' });
    for (let i = 0; i < 10; i++) await flush();
    expect(passkey.pending).toBeNull();
    expect(os.getState().activeId).toBe('daniel');
    expect(os.getState().windows).toEqual(aWindows);
  });

  it('works both ways, for anyone who signed in with their passkey', async () => {
    const { os, passkey, advance } = setup(4, FIVE_MIN);
    await danielToHayden(os, passkey);
    os.selectAccount('daniel', statusBar);
    for (let i = 0; i < 10; i++) await flush();
    advance(60_000);
    os.selectAccount('hayden', statusBar);
    for (let i = 0; i < 10; i++) await flush();
    expect(passkey.pending).toBeNull();
    expect(os.getState().activeId).toBe('hayden');
  });

  it('asks for the passkey after 5 minutes', async () => {
    const { os, passkey, advance } = setup(4, FIVE_MIN);
    await danielToHayden(os, passkey);
    advance(FIVE_MIN + 1);
    expect(os.canSwitchWithoutPasskey('daniel')).toBe(false);
    os.selectAccount('daniel', statusBar);
    await flush();
    expect(os.getState().view).toMatchObject({ kind: 'passkey', phase: 'prompt' });
    expect(passkey.pending?.account.id).toBe('daniel');
  });

  it('never for someone who has not signed in on this device', async () => {
    const { os, passkey } = setup(4, FIVE_MIN);
    expect(os.canSwitchWithoutPasskey('melisa')).toBe(false);
    os.selectAccount('melisa', statusBar);
    await flush();
    expect(passkey.pending?.account.id).toBe('melisa');
  });

  it('locking the device ends it: Lock screen, All accounts and Log out', async () => {
    for (const lock of ['lockScreen', 'showAllAccounts', 'logOut'] as const) {
      const { os, passkey } = setup(4, FIVE_MIN);
      await danielToHayden(os, passkey);
      await os[lock]();
      // Even after someone signs in again, Daniel needs his passkey.
      os.selectAccount('melisa', { kind: 'lock', mode: 'all' });
      await approve(passkey);
      expect(os.getState().activeId).toBe('melisa');
      expect(os.canSwitchWithoutPasskey('daniel')).toBe(false);
    }
  });

  it('is used once: the pass from a passkey-free switch is replaced by a new one', async () => {
    const { os, passkey } = setup(4, FIVE_MIN);
    await danielToHayden(os, passkey);
    os.selectAccount('daniel', statusBar);
    for (let i = 0; i < 10; i++) await flush();
    // Daniel is active again; his new pass only starts counting when he leaves.
    expect(os.canSwitchWithoutPasskey('daniel')).toBe(false);
    expect(os.canSwitchWithoutPasskey('hayden')).toBe(true);
  });
});
