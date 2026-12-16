import { ROLES } from './roles';
import {
  badgeCount,
  demoArrivals,
  lockScreenPreview,
  seedNotifications,
  splitExpired,
  type OSNotification,
  type RedactedNotification,
} from './notifications';
import {
  bootSessionPass,
  exchangeRecentPass,
  issueRecentPass,
  recentPassValid,
  redeemProof,
  startRecentPass,
  type PasskeyProvider,
  type RecentPass,
  type SignInProof,
} from './passkey';
import {
  DEFAULT_SETTINGS,
  fullName,
  type Account,
  type AppId,
  type AppWindow,
  type DeviceSettings,
  type LockMode,
  type Origin,
  type Surface,
  type Toast,
  type View,
} from './types';
import { SessionVault } from './vault';

const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.id, r.label])) as Record<import('./roles').Role, string>;

export interface OSState {
  accounts: Account[];
  /** The user whose session is unlocked and on screen. Null when locked. */
  activeId: string | null;
  /** The user shown large on the lock screen (the last one to lock). */
  lockedId: string | null;
  /** Windows of the active session only. Locked sessions live in the vault. */
  windows: AppWindow[];
  view: View;
  /** Account control to focus once the screen we return to has rendered. */
  focusReturn: string | null;
  /** Accounts with a kept (locked) session: shown as "Signed in". */
  keptIds: string[];
  /** The open Status Bar surface, if any. Only one at a time. */
  surface: Surface | null;
  settings: DeviceSettings;
  toast: Toast | null;
  /** The active person's notifications (tray), newest first. */
  notifications: OSNotification[];
  /** Ids currently shown on screen (top right). */
  live: string[];
  /** The active person's Action Hub history (resolved, dismissed, expired). */
  archived: OSNotification[];
  /** Redacted notifications per locked person, for the lock screen only. */
  lockPreviews: Record<string, RedactedNotification[]>;
}

/** Switching back within this time of leaving skips the passkey. */
export const RECENT_SWITCH_MS = 5 * 60_000;

export interface ControllerOptions {
  accounts: Account[];
  activeId: string;
  passkey: PasskeyProvider;
  settings?: Partial<DeviceSettings>;
  vault?: SessionVault;
  /** Minimum time the Login loading state stays on screen. */
  loadingMs?: number;
  /**
   * Switching back to an account within this time of leaving it skips the
   * passkey. Only from a signed-in desktop; locking the device ends it.
   * Default 5 minutes; 0 always asks.
   */
  recentSwitchMs?: number;
  /** Pause before switching back without a passkey, so the desktop can move back first. */
  resumeDelayMs?: number;
  now?: () => number;
}

/** The Patients app opens as a large window (the Reporting sheet: 1208 × 638), centred. */
function patientsWindowFrame() {
  const vw = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 900 : window.innerHeight;
  const width = Math.max(760, Math.min(1208, vw - 120));
  const height = Math.max(480, Math.min(720, vh - 190));
  return { x: Math.max(0, Math.round((vw - width) / 2)), y: 74, width, height };
}

/** The Trash Bin opens as in the design (1211 × 638), centred. */
function trashWindowFrame() {
  const vw = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 900 : window.innerHeight;
  const width = Math.max(820, Math.min(1211, vw - 120));
  const height = Math.max(480, Math.min(638, vh - 190));
  return { x: Math.max(0, Math.round((vw - width) / 2)), y: 62, width, height };
}

const APP_TITLES: Record<AppId, string> = {
  workspace: 'Workspace',
  mail: 'Mail',
  messages: 'Messages',
  files: 'Files',
  patients: 'Patients',
  trash: 'Trash Bin',
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

type Listener = () => void;

export class OSController {
  private state: OSState;
  private listeners = new Set<Listener>();
  private readonly passkey: PasskeyProvider;
  readonly vault: SessionVault;
  private readonly loadingMs: number;
  private readonly recentSwitchMs: number;
  private readonly resumeDelayMs: number;
  /** One per account that signed in with its passkey. Never in UI state. */
  private recentPasses = new Map<string, RecentPass>();
  private readonly now: () => number;
  private passkeyAbort: AbortController | null = null;
  private nextWindowId = 1;
  private nextToastId = 1;

  constructor(options: ControllerOptions) {
    this.passkey = options.passkey;
    this.vault = options.vault ?? new SessionVault();
    this.loadingMs = options.loadingMs ?? 800;
    this.now = options.now ?? Date.now;
    this.recentSwitchMs = options.recentSwitchMs ?? RECENT_SWITCH_MS;
    this.resumeDelayMs = options.resumeDelayMs ?? 420;
    this.state = {
      accounts: options.accounts,
      activeId: options.activeId,
      lockedId: null,
      windows: [],
      view: { kind: 'desktop' },
      focusReturn: null,
      keptIds: [],
      surface: null,
      settings: { ...DEFAULT_SETTINGS, ...options.settings },
      toast: null,
      notifications: [],
      live: [],
      archived: [],
      lockPreviews: {},
    };
    this.startNotifications(options.activeId, null);
    if (options.activeId) this.recentPasses.set(options.activeId, bootSessionPass(options.activeId));
  }

  /** True if switching to this account now would skip the passkey. */
  canSwitchWithoutPasskey(accountId: string): boolean {
    const pass = this.recentPasses.get(accountId);
    return !!this.state.activeId && this.recentSwitchMs > 0 && !!pass && recentPassValid(pass, accountId, this.now());
  }

  /** The device locked: everyone needs their passkey again. */
  private endRecentPasses() {
    this.recentPasses.clear();
  }

  /* ---------------- notifications ---------------- */

  private demoTimers: ReturnType<typeof setTimeout>[] = [];
  private demoPlayed = new Set<string>();

  /** Load a person's notifications: restored from their session, or their own sample set. */
  private startNotifications(accountId: string, snapshot: { notifications?: OSNotification[]; archived?: OSNotification[] } | null) {
    const account = this.account(accountId);
    if (!account) return;
    const index = this.state.accounts.findIndex((a) => a.id === accountId);
    const all = snapshot?.notifications ?? seedNotifications(account, index, this.now());
    const { keep, expired } = splitExpired(all, this.now());
    this.state = { ...this.state, notifications: keep, archived: [...expired, ...(snapshot?.archived ?? [])], live: [] };
  }

  /** Scripted arrivals for user testing; once per person per run. */
  startDemoArrivals() {
    const id = this.state.activeId;
    if (!id || !this.state.settings.incomingNotifications || this.demoPlayed.has(id)) return;
    this.demoPlayed.add(id);
    const account = this.account(id)!;
    const index = this.state.accounts.findIndex((a) => a.id === id);
    for (const arrival of demoArrivals(account, index)) {
      this.demoTimers.push(
        setTimeout(() => {
          if (this.state.activeId !== id) return; // never deliver into someone else's session
          this.pushNotification(arrival.make(this.now()));
        }, arrival.afterMs),
      );
    }
  }

  private stopDemoArrivals() {
    this.demoTimers.forEach(clearTimeout);
    this.demoTimers = [];
  }

  /** A new notification for the active person: into the tray and on screen. */
  pushNotification(n: OSNotification) {
    if (!this.state.activeId) return;
    this.set({ notifications: [n, ...this.state.notifications], live: [...this.state.live, n.id] });
  }

  badge(): number {
    return badgeCount(this.state.notifications);
  }

  /** Leaves the screen; stays in the tray. */
  hideLive(id: string) {
    if (this.state.live.includes(id)) this.set({ live: this.state.live.filter((x) => x !== id) });
  }

  /** Click-to-resolve: leaves the tray for the Action Hub and opens the app. */
  resolveNotification(id: string) {
    const n = this.state.notifications.find((x) => x.id === id);
    if (!n) return;
    this.archive([id]);
    if (n.appId && this.state.view.kind === 'desktop') {
      this.set({ surface: null });
      this.openApp(n.appId);
    }
  }

  /** An inline action (e.g. "Secure Account") resolves the notification. */
  actOnNotification(id: string, label: string) {
    const n = this.state.notifications.find((x) => x.id === id);
    if (!n) return;
    this.archive([id]);
    this.showToast(`${label}: ${n.title}`);
  }

  /** × / "Clear all" / swipe: to the Action Hub. Type D alerts can't be dismissed. */
  dismissNotifications(ids: string[]) {
    const dismissable = ids.filter((id) => {
      const n = this.state.notifications.find((x) => x.id === id);
      return n && n.kind !== 'critical' && n.kind !== 'warning' && n.kind !== 'fixing';
    });
    if (dismissable.length) this.archive(dismissable);
  }

  askMaisey(id: string) {
    const n = this.state.notifications.find((x) => x.id === id);
    if (n) this.showToast(`Maisey is looking at “${n.title}”`);
  }

  clearActionHub() {
    this.set({ archived: [] });
  }

  private archive(ids: string[]) {
    const set = new Set(ids);
    const moved = this.state.notifications.filter((n) => set.has(n.id)).map((n) => ({ ...n, viewed: true }));
    this.set({
      notifications: this.state.notifications.filter((n) => !set.has(n.id)),
      live: this.state.live.filter((id) => !set.has(id)),
      archived: [...moved, ...this.state.archived],
    });
  }

  /** Closing the tray: standard notifications count as seen; persistent ones keep their badge. */
  private markTrayViewed() {
    if (!this.state.notifications.some((n) => !n.viewed)) return;
    this.state = { ...this.state, notifications: this.state.notifications.map((n) => (n.viewed ? n : { ...n, viewed: true })) };
  }

  /* ---------------- store plumbing ---------------- */

  getState = (): OSState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(patch: Partial<OSState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  account(id: string | null): Account | undefined {
    return this.state.accounts.find((a) => a.id === id);
  }

  clearFocusReturn() {
    if (this.state.focusReturn) this.set({ focusReturn: null });
  }

  /* ---------------- settings, Status Bar surfaces, toast ---------------- */

  setShowUnreadCounts(showUnreadCounts: boolean) {
    this.set({ settings: { ...this.state.settings, showUnreadCounts } });
  }

  /** Opens a surface, closing whichever one was open. Same surface again closes it. */
  toggleSurface(surface: Surface) {
    if (this.state.view.kind !== 'desktop') return;
    const next = this.state.surface === surface ? null : surface;
    if (this.state.surface === 'notifications' && next !== 'notifications') this.markTrayViewed();
    this.set({ surface: next });
  }

  closeSurface() {
    if (this.state.surface === 'notifications') this.markTrayViewed();
    if (this.state.surface) this.set({ surface: null });
  }

  dismissToast(id: number) {
    if (this.state.toast?.id === id) this.set({ toast: null });
  }

  /** Change what the person does at the practice; their apps change what they show. */
  setRole(role: import('./roles').Role) {
    const { activeId } = this.state;
    this.set({ accounts: this.state.accounts.map((a) => (a.id === activeId ? { ...a, role } : a)) });
    this.showToast(`Viewing as ${ROLE_LABEL[role]}`);
  }

  private showToast(message: string) {
    this.set({ toast: { id: this.nextToastId++, message } });
  }

  /* ---------------- session action screen ---------------- */

  openSessionScreen() {
    if (this.state.view.kind !== 'desktop' || !this.state.activeId) return;
    this.set({ view: { kind: 'session' }, surface: null });
  }

  dismissSessionScreen() {
    if (this.state.view.kind !== 'session') return;
    this.set({ view: { kind: 'desktop' } });
  }

  /** "Lock screen": lock the current session and show the default lock screen. */
  async lockScreen() {
    await this.lockActive();
    this.endRecentPasses();
    this.set({ view: { kind: 'lock', mode: 'default', page: 0 } });
  }

  /** "All accounts": lock the current session and open the account grid. */
  async showAllAccounts() {
    await this.lockActive();
    this.endRecentPasses();
    this.set({ view: { kind: 'lock', mode: 'all', page: 0 } });
  }

  /** "Manage accounts on this device": the Login account grid. */
  async manageAccounts() {
    await this.showAllAccounts();
  }

  /** "Log out": end the current session (nothing is kept) and show the account grid. */
  logOut() {
    const { activeId } = this.state;
    if (activeId) this.vault.discard(activeId);
    this.endRecentPasses();
    this.stopDemoArrivals();
    const { [activeId ?? '']: _gone, ...lockPreviews } = this.state.lockPreviews;
    this.set({
      activeId: null,
      lockedId: null,
      windows: [],
      notifications: [],
      live: [],
      archived: [],
      lockPreviews,
      surface: null,
      keptIds: this.state.keptIds.filter((id) => id !== activeId),
      view: { kind: 'lock', mode: 'all', page: 0 },
    });
  }

  private async lockActive() {
    const { activeId, windows, notifications, archived } = this.state;
    if (!activeId) return;
    this.stopDemoArrivals();
    // Drop the plaintext from UI state first so nothing of it renders while sealing.
    // Locking counts as use: the person was active until now, so lists show them first.
    const now = this.now();
    const pass = this.recentPasses.get(activeId);
    if (pass) startRecentPass(pass, now, this.recentSwitchMs);
    this.set({
      accounts: this.state.accounts.map((a) => (a.id === activeId ? { ...a, lastUsedAt: now } : a)),
      activeId: null,
      lockedId: activeId,
      windows: [],
      notifications: [],
      live: [],
      archived: [],
      // The lock screen gets a redacted summary only: no message content, no actions.
      lockPreviews: { ...this.state.lockPreviews, [activeId]: lockScreenPreview(notifications) },
      surface: null,
      toast: null,
    });
    await this.vault.seal(activeId, { windows, notifications, archived });
    this.set({ keptIds: [...this.state.keptIds.filter((id) => id !== activeId), activeId] });
  }

  /* ---------------- lock screen ---------------- */

  setLockMode(mode: LockMode) {
    if (this.state.view.kind !== 'lock') return;
    this.set({ view: { kind: 'lock', mode, page: 0 } });
  }

  setLockPage(page: number) {
    const { view } = this.state;
    if (view.kind !== 'lock') return;
    this.set({ view: { ...view, page } });
  }

  /* ---------------- remove an account from this device ---------------- */

  /**
   * Removes a saved account from this device (Login account grid). Any session
   * kept for it is closed and its sealed data discarded. Only possible while
   * nobody is signed in on screen.
   */
  removeAccount(accountId: string) {
    const { view, activeId } = this.state;
    if (view.kind !== 'lock' || activeId === accountId) return;
    if (!this.account(accountId)) return;
    this.vault.discard(accountId);
    this.recentPasses.delete(accountId);
    const { [accountId]: _removed, ...lockPreviews } = this.state.lockPreviews;
    this.set({
      lockPreviews,
      accounts: this.state.accounts.filter((a) => a.id !== accountId),
      keptIds: this.state.keptIds.filter((id) => id !== accountId),
      lockedId: this.state.lockedId === accountId ? null : this.state.lockedId,
      view: { kind: 'lock', mode: 'all', page: view.page },
    });
  }

  /* ---------------- add account (existing Login flow) ---------------- */

  openAddAccount(origin: Origin) {
    this.set({ view: { kind: 'add-account', origin }, surface: null });
  }

  closeAddAccount() {
    const { view } = this.state;
    if (view.kind !== 'add-account') return;
    this.set({ view: this.viewFor(view.origin) });
  }

  /* ---------------- switching ---------------- */

  /**
   * A tile was clicked. Shows the focused account and triggers the platform
   * passkey prompt for that account only.
   */
  selectAccount(accountId: string, origin: Origin) {
    const { activeId } = this.state;
    if (accountId === activeId) return; // The current account is not an action.
    if (!this.account(accountId)) return;
    // Switching back soon after leaving, from a signed-in desktop: no passkey.
    if (this.canSwitchWithoutPasskey(accountId)) {
      const proof = exchangeRecentPass(this.recentPasses.get(accountId)!, accountId, this.now());
      this.recentPasses.delete(accountId);
      if (proof) {
        this.set({ view: { kind: 'passkey', accountId, origin, phase: 'resuming', attempt: 1 }, focusReturn: null, surface: null });
        void this.resume(accountId, proof);
        return;
      }
    }
    // Close the menu, dropdown or screen that started the switch.
    this.set({ view: { kind: 'passkey', accountId, origin, phase: 'prompt', attempt: 1 }, focusReturn: null, surface: null });
    void this.runPasskey();
  }

  private async resume(accountId: string, proof: SignInProof) {
    if (this.resumeDelayMs > 0) await wait(this.resumeDelayMs);
    const { view } = this.state;
    if (view.kind !== 'passkey' || view.phase !== 'resuming' || view.accountId !== accountId) return;
    await this.signIn(accountId, proof);
  }

  /** Retry after a failure (clicking the focused avatar again). */
  retryPasskey() {
    const { view } = this.state;
    if (view.kind !== 'passkey' || view.phase !== 'failed') return;
    this.set({ view: { ...view, phase: 'prompt', attempt: view.attempt + 1 } });
    void this.runPasskey();
  }

  /** Back out of the focused state, as a passkey cancel would. */
  cancelPasskey() {
    this.passkeyAbort?.abort();
    const { view } = this.state;
    if (view.kind === 'passkey') this.returnFrom(view.origin, view.accountId);
  }

  private async runPasskey() {
    const { view } = this.state;
    if (view.kind !== 'passkey') return;
    const account = this.account(view.accountId)!;
    this.passkeyAbort?.abort();
    const abort = new AbortController();
    this.passkeyAbort = abort;
    const result = await this.passkey.request(account, abort.signal);

    // Ignore results for a prompt that is no longer on screen.
    const current = this.state.view;
    if (abort.signal.aborted && result.status !== 'success') return;
    if (current.kind !== 'passkey' || current.accountId !== view.accountId || current.attempt !== view.attempt) return;
    this.passkeyAbort = null;

    if (result.status === 'cancelled') {
      this.returnFrom(current.origin, current.accountId);
    } else if (result.status === 'failed') {
      this.set({ view: { ...current, phase: 'failed' } });
    } else {
      await this.signIn(current.accountId, result.proof);
    }
  }

  private returnFrom(origin: Origin, accountId: string) {
    const reopenMenu = origin.kind === 'status-bar' && this.state.activeId;
    this.set({ view: this.viewFor(origin), focusReturn: accountId, surface: reopenMenu ? 'account-menu' : null });
  }

  private viewFor(origin: Origin): View {
    if (origin.kind === 'session' && this.state.activeId) return { kind: 'session' };
    if (origin.kind === 'status-bar' && this.state.activeId) return { kind: 'desktop' };
    if (origin.kind === 'lock') return { kind: 'lock', mode: origin.mode, page: origin.page ?? 0 };
    return { kind: 'lock', mode: 'default', page: 0 };
  }

  /**
   * Passkey succeeded: lock the previous user's session, show the Login
   * loading state, then restore or start the new user's session.
   */
  private async signIn(accountId: string, proof: SignInProof) {
    if (!redeemProof(proof, accountId)) {
      const { view } = this.state;
      if (view.kind === 'passkey') this.set({ view: { ...view, phase: 'failed' } });
      return;
    }

    const previousId = this.state.activeId ?? this.state.lockedId;
    const pass = issueRecentPass(proof, accountId);
    if (pass) this.recentPasses.set(accountId, pass);

    // 1. Lock the previous user's session (kept, but sealed).
    if (this.state.activeId && this.state.activeId !== accountId) await this.lockActive();

    // 2. Restore the kept session, or start a fresh one. The proof is redeemed,
    //    so the new person's windows may show while their desktop slides in.
    const started = this.now();
    const restored = this.vault.has(accountId);
    const snapshot = restored ? await this.vault.open(accountId, proof) : { windows: [] };
    this.startNotifications(accountId, restored ? snapshot : null);

    // 3. Login loading state with the new user's avatar, name and desktop.
    this.set({ view: { kind: 'loading', accountId }, windows: snapshot.windows });
    const { [accountId]: _unlocked, ...lockPreviews } = this.state.lockPreviews;
    const remaining = this.loadingMs - (this.now() - started);
    if (remaining > 0) await wait(remaining);

    this.nextWindowId = Math.max(this.nextWindowId, ...snapshot.windows.map((w) => Number(w.id.split('-').pop()) + 1 || 1));
    // Strictly the newest use, even if the previous person was locked this same millisecond.
    const now = Math.max(this.now(), ...this.state.accounts.map((a) => a.lastUsedAt + 1));
    this.set({
      accounts: this.state.accounts.map((a) => (a.id === accountId ? { ...a, lastUsedAt: now } : a)),
      activeId: accountId,
      lockedId: null,
      windows: snapshot.windows,
      lockPreviews,
      view: { kind: 'desktop' },
      focusReturn: null,
      surface: null,
      keptIds: this.state.keptIds.filter((id) => id !== accountId),
    });

    // 4. Tell the person what happened.
    const name = fullName(this.account(accountId)!);
    const first = restored ? `Welcome back, ${name}.` : `Signed in as ${name}.`;
    const previous = previousId && previousId !== accountId && this.vault.has(previousId) ? this.account(previousId) : undefined;
    this.showToast(previous ? `${first} ${fullName(previous)}'s session is locked.` : first);
  }

  /* ---------------- desktop windows ---------------- */

  openApp(appId: AppId) {
    if (!this.state.activeId || this.state.view.kind !== 'desktop') return;
    const existing = this.state.windows.find((w) => w.appId === appId);
    if (existing) return this.focusWindow(existing.id);
    const n = this.state.windows.length;
    const z = Math.max(0, ...this.state.windows.map((w) => w.z)) + 1;
    const win: AppWindow = {
      id: `${appId}-${this.nextWindowId++}`,
      appId,
      title: APP_TITLES[appId],
      x: 120 + n * 48,
      y: 90 + n * 36,
      width: 520,
      height: 340,
      z,
      text: '',
      ...(appId === 'patients' ? patientsWindowFrame() : appId === 'trash' ? trashWindowFrame() : {}),
    };
    this.set({ windows: [...this.state.windows, win] });
  }

  focusWindow(id: string) {
    const z = Math.max(0, ...this.state.windows.map((w) => w.z)) + 1;
    this.updateWindow(id, { z });
  }

  moveWindow(id: string, x: number, y: number) {
    this.updateWindow(id, { x, y });
  }

  /** The green light: full screen, or back to its own frame. */
  toggleMaximize(id: string) {
    const w = this.state.windows.find((x) => x.id === id);
    if (w) this.updateWindow(id, { maximized: !w.maximized });
  }

  /** A new frame from dragging an edge or corner. */
  resizeWindow(id: string, frame: { x: number; y: number; width: number; height: number }) {
    this.updateWindow(id, frame);
  }

  setWindowText(id: string, text: string) {
    this.updateWindow(id, { text });
  }

  closeWindow(id: string) {
    this.set({ windows: this.state.windows.filter((w) => w.id !== id) });
  }

  private updateWindow(id: string, patch: Partial<AppWindow>) {
    this.set({ windows: this.state.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
  }
}
