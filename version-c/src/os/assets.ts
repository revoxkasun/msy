// Relative, so the build works when served from a sub-path.
const a = (name: string) => `assets/${name}`;

export const assets = {
  wallpaperBase: a('wallpaper-base.jpg'),
  wallpaperOverlay: a('wallpaper-overlay.png'),
  icon: {
    lock: a('icon-lock.svg'),
    allAccounts: a('icon-all-accounts.svg'),
    logout: a('icon-logout.svg'),
    add: a('icon-add.svg'),
    key: a('icon-key.svg'),
    arrowBack: a('icon-arrow-back.svg'),
    dismiss: a('icon-dismiss.svg'),
    globe: a('icon-globe.svg'),
    caretDown: a('icon-caret-down.svg'),
  },
  statusBar: {
    bg: a('sb-bg.png'),
    settings: a('sb-settings.svg'),
    power: a('sb-power.svg'),
    actionHubTags: a('sb-action-hub-tags.svg'),
    graph: a('sb-graph.svg'),
    bell: a('sb-bell.svg'),
  },
  dock: {
    maiseyOverlay: a('dock-maisey-overlay.png'),
    mic: a('dock-mic.svg'),
    cursor: a('dock-cursor.svg'),
    line: a('dock-line.svg'),
    search: a('dock-search.svg'),
    active: a('dock-active.svg'),
    files: a('dock-files.svg'),
    divider: a('dock-divider.svg'),
    app1: a('app-1.png'),
    app2: a('app-2.png'),
    app3: a('app-3.png'),
    patients: a('app-patients.svg'),
    folder: ['793e1', '35536', 'd01da', '2b9e4', 'f6c66', 'fd006'].map((h) => a(`folder-${h}.png`)),
    person1: a('dock-person-1.png'),
    person2: a('dock-person-2.png'),
  },
  notif: {
    critical: a('notif-critical.svg'),
    warning: a('notif-warning.svg'),
    loading: a('notif-loading.svg'),
    success: a('notif-success.svg'),
    info: a('notif-info.svg'),
    newDot: a('notif-new.svg'),
    maisey: a('maisey-ai.svg'),
    askMaisey: a('ask-maisey-dot.svg'),
    askMaiseyHover: a('ask-maisey-dot-hover.svg'),
    tooltipArrow: a('tooltip-arrow.svg'),
    media: a('notif-media.png'),
    report: a('app-report.png'),
    reportBase: a('app-report-base.png'),
    trayMask: a('tray-mask.svg'),
  },
  avatar: (hash: string) => a(`avatar-${hash}.png`),
  /** Gradient profile wallpapers from the design system: pink for female, blue for male. */
  profileWallpaper: (sex: 'female' | 'male', n: number) => a(`avatar-wp-${sex}-${String(n).padStart(2, '0')}.png`),
};

export const PROFILE_WALLPAPERS = { female: 13, male: 7 } as const;
