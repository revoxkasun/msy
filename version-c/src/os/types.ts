export interface Organisation {
  name: string;
  /** Image layers for the small organisation avatar, bottom to top. */
  logoLayers: AvatarLayer[];
}

export interface AvatarLayer {
  src: string;
  /** Optional crop used by a few logos in the design (e.g. Origin). */
  style?: 'cover-tall';
}

export interface Account {
  id: string;
  firstName: string;
  lastName: string;
  organisation: Organisation;
  avatarLayers: AvatarLayer[];
  /** Epoch ms when the account was added to this device. Lists use this order. */
  addedAt: number;
  /** Epoch ms of the last successful sign-in on this device. */
  lastUsedAt: number;
  /** Unread notifications waiting in this account. */
  unread: number;
  /** What they do at the practice; it decides what their apps show. */
  role?: import('./roles').Role;
  /** CSS filter giving this person their own take on the wallpaper. */
  wallpaperFilter?: string;
  /**
   * WebAuthn credential IDs (base64url) registered for this account on this
   * device. Used as `allowCredentials` so the platform prompt only offers this
   * account's passkey: the user is never asked for their email again.
   */
  credentialIds: string[];
}

export type AppId = 'workspace' | 'mail' | 'messages' | 'files' | 'patients';

export interface AppWindow {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  /** Full screen: fills the desktop below the Status Bar. Its frame is kept for when it comes back. */
  maximized?: boolean;
  /** User content in the window. Part of the session, so it is sealed on lock. */
  text: string;
}

/** Everything that makes up a user's running session. */
export interface SessionSnapshot {
  windows: AppWindow[];
  /** The person's notifications (tray) and Action Hub history. */
  notifications?: import('./notifications').OSNotification[];
  archived?: import('./notifications').OSNotification[];
}

/** Where a passkey request was started from, so cancel can return there. */
export type Origin =
  | { kind: 'session' }
  | { kind: 'lock'; mode: LockMode; page?: number }
  /** The account switcher at the left end of the Status Bar. */
  | { kind: 'status-bar' };

export interface DeviceSettings {
  /** "Show unread counts for other accounts". Default off. */
  showUnreadCounts: boolean;
  /** Scripted notifications arrive while someone is on their desktop. */
  incomingNotifications: boolean;
}

export const DEFAULT_SETTINGS: DeviceSettings = {
  showUnreadCounts: false,
  incomingNotifications: true,
};

/** Status Bar surfaces. Only one is open at a time. */
export type Surface = 'quick-settings' | 'action-hub' | 'notifications' | 'account-menu' | 'role-menu';

export interface Toast {
  id: number;
  message: string;
}

export type LockMode = 'default' | 'all';

/**
 * prompt: waiting for the passkey. failed: it did not work.
 * resuming: switching back within the recent-switch window; no passkey asked.
 */
export type PasskeyPhase = 'prompt' | 'failed' | 'resuming';

export type View =
  | { kind: 'desktop' }
  | { kind: 'session' }
  | { kind: 'lock'; mode: LockMode; page: number }
  | { kind: 'passkey'; accountId: string; origin: Origin; phase: PasskeyPhase; attempt: number }
  | { kind: 'loading'; accountId: string }
  | { kind: 'add-account'; origin: Origin };

export const fullName = (a: Pick<Account, 'firstName' | 'lastName'>) => `${a.firstName} ${a.lastName}`;
