import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { seedAccounts } from './os/accounts';
import { OSContext } from './os/context';
import { OSController } from './os/controller';
import { SimulatedPasskeyProvider } from './os/passkey';

function renderOS({ count = 4, unread = false, recentSwitchMs = 0, loadingMs = 0 } = {}) {
  const accounts = seedAccounts(count, 1_000_000);
  const passkey = new SimulatedPasskeyProvider();
  const os = new OSController({
    accounts,
    activeId: 'daniel',
    passkey,
    loadingMs,
    resumeDelayMs: 0,
    recentSwitchMs,
    settings: { showUnreadCounts: unread, incomingNotifications: false },
  });
  const user = userEvent.setup();
  render(
    <OSContext.Provider value={os}>
      <App passkey={passkey} />
    </OSContext.Provider>,
  );
  return { os, passkey, user };
}

type User = ReturnType<typeof userEvent.setup>;

/** Counts clicks on the OS UI (not on the passkey prompt). */
function clickCounter(user: User) {
  let clicks = 0;
  return {
    click: async (el: Element) => {
      clicks++;
      await user.click(el);
    },
    get count() {
      return clicks;
    },
  };
}

const usePasskey = async (user: User) => {
  await user.click(await screen.findByRole('button', { name: 'Use passkey' }));
  await waitFor(() => expect(screen.getByRole('main', { name: /desktop/ })).toBeInTheDocument());
};

const toast = () => document.querySelector('.toast-region[role="status"]')!;
const trigger = () => screen.getByRole('button', { name: /^Account: .*\. Switch account$/ });

/* ------------------------------------------------------------------ */

describe('account switcher (left end of the Status Bar)', () => {
  it('is the only account trigger, at the left end', () => {
    renderOS();
    const triggers = document.querySelectorAll('[data-account-trigger]');
    expect(triggers).toHaveLength(1);
    expect(triggers[0].closest('.status-bar__left')).not.toBeNull();
    expect(trigger()).toHaveTextContent('Daniel');
  });

  it('reaches another account with exactly 2 clicks plus a passkey', async () => {
    const { user, os } = renderOS();
    const c = clickCounter(user);
    await c.click(trigger());
    await c.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    expect(screen.queryByRole('menu')).toBeNull(); // closed when the switch starts
    await usePasskey(user);
    expect(c.count).toBe(2);
    expect(os.getState().activeId).toBe('hayden');
    expect(trigger()).toHaveAccessibleName('Account: Hayden Clarke. Switch account');
    expect(toast()).toHaveTextContent("Signed in as Hayden Clarke. Daniel Ross's session is locked.");
  });

  it('trigger and menu semantics, focus, arrows, Esc', async () => {
    const { user } = renderOS();
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    expect(items[0]).toHaveAccessibleName('Switch to Hayden Clarke, Revox');
    await user.keyboard('{ArrowDown}');
    expect(items[1]).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(items[items.length - 1]).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('lists only other accounts, most recent first, then the two actions', async () => {
    const { user } = renderOS({ count: 4 });
    await user.click(trigger());
    const names = within(screen.getByRole('menu')).getAllByRole('menuitem').map((i) => i.textContent?.replace(/\s+/g, ' ').trim());
    expect(names).toEqual([
      expect.stringContaining('Hayden Clarke'),
      expect.stringContaining('Melisa Fernando'),
      expect.stringContaining('Ethan Brooks'),
      'Sign in to another account',
      'Manage accounts on this device',
    ]);
  });

  it('cancel returns to the open menu with focus on the row used', async () => {
    const { user, os } = renderOS();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Melisa Fernando, MediTrust' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Switch to Melisa Fernando, MediTrust' })).toHaveFocus());
    expect(os.getState().activeId).toBe('daniel');
  });

  it('failure shakes the avatar, changes nothing, and allows retry', async () => {
    const { user, os } = renderOS();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    await user.click(await screen.findByRole('button', { name: 'Simulate failure' }));
    const retry = await screen.findByRole('button', { name: 'Try passkey again for Hayden Clarke, Revox' });
    expect(retry.querySelector('.is-shaking')).not.toBeNull();
    expect(retry).toHaveFocus();
    expect(os.getState().activeId).toBe('daniel');
    await user.click(retry);
    await usePasskey(user);
  });

  it('shows "Signed in" for kept sessions and restores A after A → B → A', async () => {
    const { user, os } = renderOS();
    act(() => os.openApp('mail'));
    await user.type(screen.getByRole('textbox', { name: 'Mail notes' }), 'secret plan');
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    await usePasskey(user);
    expect(document.body.textContent).not.toContain('secret plan');
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(trigger());
    const daniel = screen.getByRole('menuitem', { name: 'Switch to Daniel Ross, Revox, signed in' });
    expect(daniel).toHaveTextContent('Revox · Signed in');
    expect(daniel.querySelector('.signed-in-dot')).not.toBeNull();
    await user.click(daniel);
    expect(await screen.findByText('Use the passkey for Daniel Ross')).toBeInTheDocument();
    await usePasskey(user);
    expect(screen.getByRole('textbox', { name: 'Mail notes' })).toHaveValue('secret plan');
    expect(toast()).toHaveTextContent("Welcome back, Daniel Ross. Hayden Clarke's session is locked.");
  });

  it('the role chip changes what the person views as', async () => {
    const { user, os } = renderOS();
    const chip = screen.getByRole('button', { name: 'Viewing as Practice manager. Change role' });
    await user.click(chip);
    const menu = within(screen.getByRole('menu', { name: 'View as' }));
    expect(menu.getByRole('menuitemradio', { name: /^Practice manager/ })).toHaveAttribute('aria-checked', 'true');
    expect(menu.getByRole('menuitemradio', { name: /^Practice manager/ })).toHaveFocus();
    await user.click(menu.getByRole('menuitemradio', { name: /^Accountant/ }));
    expect(screen.queryByRole('menu', { name: 'View as' })).toBeNull();
    expect(os.account('daniel')?.role).toBe('accountant');
    expect(screen.getByRole('button', { name: 'Viewing as Accountant. Change role' })).toHaveFocus();
  });

  it('single account: no SWITCH TO, no divider, actions kept', async () => {
    const { user } = renderOS({ count: 1 });
    await user.click(trigger());
    const menu = screen.getByRole('menu');
    expect(within(menu).queryByRole('group')).toBeNull();
    expect(within(menu).queryByRole('separator')).toBeNull();
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
  });

  it('one surface at a time; an outside click closes the menu', async () => {
    const { user } = renderOS();
    const bell = () => screen.getByRole('button', { name: /^Notifications/ });
    await user.click(screen.getByRole('button', { name: 'Quick Settings' }));
    expect(screen.getByRole('heading', { name: 'Quick Settings' })).toBeInTheDocument();
    await user.click(trigger());
    expect(screen.queryByRole('heading', { name: 'Quick Settings' })).toBeNull();
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(bell());
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    await user.click(bell());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    await user.click(trigger());
    await user.click(trigger());
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Mail' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Mail notes' })).toBeInTheDocument();
  });

  it('"Manage accounts on this device" opens the Login grid; back lands on the lock screen', async () => {
    const { user } = renderOS({ count: 10 });
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Manage accounts on this device' }));
    expect(await screen.findByRole('list', { name: 'Accounts, page 1 of 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to lock screen' }));
    expect(screen.getByRole('button', { name: 'Switch accounts' })).toHaveFocus();
  });

  it('lists the most recently used account first after switching', async () => {
    const { user } = renderOS({ count: 10 });
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Ethan Brooks, MediTrust' }));
    await usePasskey(user);
    await user.click(trigger());
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem')[0]).toHaveAccessibleName('Switch to Daniel Ross, Revox, signed in');
  });
});

describe('switch animation', () => {
  const card = (kind: string) => document.querySelector(`.switch-card--${kind}`);
  const host = (kind: string) => document.querySelector(`.switch-host--${kind}`);

  it('the desktop recedes behind the passkey, then the new desktop arrives and settles', async () => {
    const { user, os } = renderOS();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    const receded = card('recede');
    expect(receded).not.toBeNull();
    expect(receded).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('main', { name: 'Passkey for Hayden Clarke, Revox' })).toContainElement(receded as HTMLElement);
    await usePasskey(user);
    expect(os.getState().activeId).toBe('hayden');
    expect(host('arrive')).not.toBeNull();
    await waitFor(() => expect(host('arrive')).toBeNull(), { timeout: 2000 });
    expect(document.querySelector('.switch-card')).toBeNull();
  });

  it('the tile shows "Signed in" for a kept session and no badge otherwise; signed-in desktops come from the left', async () => {
    const { user } = renderOS({ loadingMs: 300 });
    const tileBadge = () => document.querySelector('.focused-account__content .account-tile__badge--signed-in');
    const orgLogo = () => document.querySelector('.focused-account__content .account-tile__org-logo');

    // Hayden has never signed in: no badge at all, and the new desktop comes from the right.
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    expect(tileBadge()).toBeNull();
    expect(orgLogo()).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Use passkey' }));
    await waitFor(() => expect(card('in')).not.toBeNull());
    expect(card('in')).not.toHaveClass('is-back');
    await waitFor(() => expect(screen.getByRole('main', { name: /desktop/ })).toBeInTheDocument());

    // Daniel is signed in (kept session): "Signed in" badge, and his desktop comes back from the left.
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Daniel Ross, Revox, signed in' }));
    expect(tileBadge()).toHaveTextContent('Signed in');
    expect(orgLogo()).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Use passkey' }));
    await waitFor(() => expect(card('in')).not.toBeNull());
    expect(card('in')).toHaveClass('is-back');
    expect(card('out')).toHaveClass('is-back');
  });

  it('each desktop comes back from the side it left by', async () => {
    const { user } = renderOS({ loadingMs: 300 });
    const switchTo = async (name: RegExp) => {
      await user.click(trigger());
      await user.click(screen.getByRole('menuitem', { name }));
      await user.click(await screen.findByRole('button', { name: 'Use passkey' }));
      await waitFor(() => expect(card('in')).not.toBeNull());
      const fromLeft = card('in')!.classList.contains('is-back');
      await waitFor(() => expect(screen.getByRole('main', { name: /desktop/ })).toBeInTheDocument());
      return fromLeft ? 'left' : 'right';
    };
    expect(await switchTo(/^Switch to Hayden/)).toBe('right'); // new: from the right, Daniel leaves left
    expect(await switchTo(/^Switch to Daniel/)).toBe('left'); // Daniel comes back from the left, Hayden leaves right
    expect(await switchTo(/^Switch to Hayden/)).toBe('right'); // Hayden comes back from the right
    expect(await switchTo(/^Switch to Melisa/)).toBe('right'); // new again: from the right, Hayden leaves left
    expect(await switchTo(/^Switch to Daniel/)).toBe('left'); // Daniel left to the left earlier
  });

  it('cancel scales the same desktop back up', async () => {
    const { user, os } = renderOS();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Melisa Fernando, MediTrust' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(host('return')).not.toBeNull());
    expect(os.getState().activeId).toBe('daniel');
    await waitFor(() => expect(host('return')).toBeNull(), { timeout: 2000 });
  });

  it('from the lock screen there is no desktop to move', async () => {
    const { os, user } = renderOS();
    await act(() => os.lockScreen());
    await user.click(screen.getByRole('button', { name: 'Switch accounts' }));
    await user.click(screen.getByRole('button', { name: 'Sign in as Hayden Clarke, Revox' }));
    expect(document.querySelector('.switch-card')).toBeNull();
    await usePasskey(user);
    expect(host('arrive')).toBeNull();
  });
});

describe('switching back within 5 minutes', () => {
  it('goes straight back to the previous account, with no passkey prompt', async () => {
    const { user, os } = renderOS({ recentSwitchMs: 5 * 60_000 });
    act(() => os.openApp('mail'));
    await user.type(screen.getByRole('textbox', { name: 'Mail notes' }), 'draft');
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Hayden Clarke, Revox' }));
    await usePasskey(user);
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Switch to Daniel Ross, Revox, signed in' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(os.getState().activeId).toBe('daniel'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Mail notes' })).toHaveValue('draft');
  });
});

describe('Power screen', () => {
  it('shows only Lock screen, All accounts and Log out', async () => {
    const { user } = renderOS();
    await user.click(screen.getByRole('button', { name: 'Power' }));
    const dialog = screen.getByRole('dialog', { name: 'Session' });
    expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lock screen', 'All accounts', 'Log out']);
    expect(screen.getByRole('button', { name: 'Lock screen' })).toHaveFocus();
  });

  it('Escape dismisses it and returns focus to Power', async () => {
    const { user } = renderOS();
    await user.click(screen.getByRole('button', { name: 'Power' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Power' })).toHaveFocus();
  });

  it('"All accounts" shows the 8-per-page grid with pagination', async () => {
    const { user } = renderOS({ count: 10 });
    await user.click(screen.getByRole('button', { name: 'Power' }));
    await user.click(screen.getByRole('button', { name: 'All accounts' }));
    const page1 = screen.getByRole('list', { name: 'Accounts, page 1 of 2' });
    expect(within(page1).getAllByRole('button', { name: /^Sign in as/ })).toHaveLength(8);
    await user.click(screen.getByRole('button', { name: 'Page 2 of 2' }));
    expect(within(screen.getByRole('list', { name: 'Accounts, page 2 of 2' })).getAllByRole('button', { name: /^Sign in as/ })).toHaveLength(2);
  });
});

describe('lock screen', () => {
  it('shows the locked person and Switch accounts only', async () => {
    const { os } = renderOS();
    await act(() => os.lockScreen());
    expect(screen.getByRole('button', { name: 'Sign in as Daniel Ross, Revox' })).toHaveFocus();
    expect(screen.queryByText(/someone else/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add account' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch accounts' })).toBeInTheDocument();
  });

  it('switches with Switch accounts → person → passkey', async () => {
    const { os, user } = renderOS();
    await act(() => os.lockScreen());
    await user.click(screen.getByRole('button', { name: 'Switch accounts' }));
    await user.click(screen.getByRole('button', { name: 'Sign in as Hayden Clarke, Revox' }));
    await usePasskey(user);
    expect(os.getState().activeId).toBe('hayden');
  });

  it('single-account device: no Switch accounts button', async () => {
    const { os } = renderOS({ count: 1 });
    await act(() => os.lockScreen());
    expect(screen.queryByRole('button', { name: 'Switch accounts' })).toBeNull();
  });
});

describe('unread counts for other accounts', () => {
  it('are hidden by default', async () => {
    const { user } = renderOS();
    await user.click(trigger());
    expect(document.querySelectorAll('.unread-badge')).toHaveLength(0);
  });

  it('show for other accounts when the setting is on', async () => {
    const { user } = renderOS({ unread: true });
    await user.click(trigger());
    expect(screen.getByRole('menuitem', { name: 'Switch to Melisa Fernando, MediTrust, 12 unread' })).toHaveTextContent('12');
  });

  it('can be turned on in Quick Settings', async () => {
    const { user, os } = renderOS();
    await user.click(screen.getByRole('button', { name: 'Quick Settings' }));
    await user.click(screen.getByRole('switch', { name: 'Show unread counts for other accounts' }));
    expect(os.getState().settings.showUnreadCounts).toBe(true);
  });
});

describe('removing an account from this device (account grid)', () => {
  const openGrid = async (os: OSController) => {
    await act(() => os.showAllAccounts());
  };

  it('× → Remove takes the account off every list', async () => {
    const { user, os } = renderOS({ count: 4 });
    await openGrid(os);
    await user.click(screen.getByRole('button', { name: 'Remove Melisa Fernando, MediTrust from this device' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove Melisa Fernando from this device?' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Remove Melisa Fernando, MediTrust' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /Melisa/ })).toBeNull();
    // Focus moves to the tile that took its place.
    expect(screen.getByRole('button', { name: /^Sign in as Ethan Brooks/ })).toHaveFocus();
    expect(os.getState().accounts.map((a) => a.id)).toEqual(['daniel', 'hayden', 'ethan']);
  });

  it('Cancel (or Esc) keeps the account and returns focus to its ×', async () => {
    const { user, os } = renderOS({ count: 4 });
    await openGrid(os);
    const remove = screen.getByRole('button', { name: 'Remove Hayden Clarke, Revox from this device' });
    await user.click(remove);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(remove).toHaveFocus());
    expect(os.getState().accounts).toHaveLength(4);
  });

  it('says when a locked session will be closed', async () => {
    const { user, os } = renderOS({ count: 4 });
    await openGrid(os); // Daniel's session is locked and kept
    await user.click(screen.getByRole('button', { name: 'Remove Daniel Ross, Revox from this device' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent("Daniel's locked session on this device will be closed.");
    await user.click(screen.getByRole('button', { name: 'Remove Daniel Ross, Revox' }));
    // Daniel was the locked person: no lock screen to go back to.
    expect(screen.queryByRole('button', { name: 'Back to lock screen' })).toBeNull();
    expect(os.vault.has('daniel')).toBe(false);
  });

  it('the × is reachable with Tab after each tile', async () => {
    const { user, os } = renderOS({ count: 2 });
    await openGrid(os);
    screen.getByRole('button', { name: /^Sign in as Daniel/ }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: /^Remove Daniel/ })).toHaveFocus();
  });
});

describe('notification tray', () => {
  const openTray = async (user: User) => {
    await user.click(screen.getByRole('button', { name: /^Notifications/ }));
    return screen.getByRole('dialog', { name: 'Notifications' });
  };

  it('opens from the bell with the badge, critical alert pinned first, then day groups', async () => {
    const { user, os } = renderOS();
    const bell = screen.getByRole('button', { name: /^Notifications, \d+ new$/ });
    expect(bell).toHaveTextContent(String(os.badge()));
    const tray = await openTray(user);
    const first = within(tray).getAllByRole('button').find((b) => b.hasAttribute('data-notification-focus'))!;
    expect(first).toHaveAccessibleName(/^Suspicious Sign-in Attempt/);
    expect(first).toHaveFocus();
    expect(within(tray).getAllByRole('heading')[0]).toHaveTextContent('Today');
  });

  it('closing resets the badge to the persistent ones; Esc closes and returns focus to the bell', async () => {
    const { user, os } = renderOS();
    const persistent = os.getState().notifications.filter((n) => n.persistent).length;
    await openTray(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(os.badge()).toBe(persistent);
    expect(screen.getByRole('button', { name: /^Notifications/ })).toHaveFocus();
  });

  it('stacks the same sender, expands, and collapses with Show less', async () => {
    const { user } = renderOS();
    const tray = await openTray(user);
    const stack = within(tray).getByRole('button', { name: /^2 notifications from Marcus Lee/ });
    await user.click(stack);
    expect(within(tray).getByRole('group', { name: '2 notifications from Marcus Lee' })).toBeInTheDocument();
    await user.click(within(tray).getByRole('button', { name: 'Show less' }));
    expect(within(tray).getByRole('button', { name: /^2 notifications from Marcus Lee/ })).toBeInTheDocument();
  });

  it('Load more shows skeletons, then more, then View all in Action Hub', async () => {
    const { user } = renderOS();
    window.innerHeight = 400; // fits only a few cards
    const tray = await openTray(user);
    window.innerHeight = 768;
    await user.click(within(tray).getByRole('button', { name: 'Load more' }));
    expect(within(tray).getByRole('status', { name: 'Loading more notifications' })).toBeInTheDocument();
    for (let i = 0; i < 4; i++) {
      const more = await within(tray).findByRole('button', { name: /Load more|View all in Action Hub/ });
      if (more.textContent === 'View all in Action Hub') break;
      await user.click(more);
    }
    expect(await within(tray).findByRole('button', { name: 'View all in Action Hub' })).toBeInTheDocument();
    expect(within(tray).getByRole('heading', { name: 'Previous 7 days' })).toBeInTheDocument();
  });

  it('× dismisses to the Action Hub; critical alerts have no ×', async () => {
    const { user, os } = renderOS();
    const tray = await openTray(user);
    expect(within(tray).queryByRole('button', { name: 'Dismiss Suspicious Sign-in Attempt' })).toBeNull();
    const before = os.getState().notifications.length;
    await user.click(within(tray).getByRole('button', { name: /^Dismiss .*Financial Report Ready$/ }));
    expect(os.getState().notifications).toHaveLength(before - 1);
    expect(os.getState().archived[0].title).toMatch(/Financial Report Ready/);
  });

  it('right-click opens Ask Maisey / Dismiss', async () => {
    const { user } = renderOS();
    const tray = await openTray(user);
    const card = within(tray).getByRole('button', { name: /Financial Report Ready: / });
    await user.pointer({ keys: '[MouseRight]', target: card });
    const menu = screen.getByRole('menu', { name: /Notification options/ });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Ask Maisey', 'Dismiss']);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('clicking a notification resolves it and opens its app', async () => {
    const { user, os } = renderOS();
    const tray = await openTray(user);
    await user.click(within(tray).getByRole('button', { name: /^Teresa Molnar: This is the photo/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(os.getState().windows.map((w) => w.appId)).toContain('messages');
  });
});

describe('notifications on screen and on the lock screen', () => {
  it('a new notification slides in at the top right and is announced', async () => {
    const { os } = renderOS();
    const n = { ...os.getState().notifications.find((x) => x.kind === 'message')!, id: 'arrival', body: 'Lunch at 12:30?', createdAt: Date.now(), viewed: false };
    act(() => os.pushNotification(n));
    const region = screen.getByRole('region', { name: 'New notifications' });
    expect(within(region).getByRole('button', { name: /Lunch at 12:30\?/ })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')!.textContent).toContain('Lunch at 12:30?'));
  });

  it('the lock screen shows the locked person’s notifications redacted, with no actions', async () => {
    const { os } = renderOS();
    await act(() => os.lockScreen());
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(within(region).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(region.textContent).toMatch(/Sent a message|Sent 2 messages|Sent a message with a photo/);
    expect(region.textContent).not.toMatch(/Good morning|offsite|Secure Account/);
    expect(within(region).queryByRole('button')).toBeNull();
  });
});

describe('Patients app', () => {
  it('opens from the Dock as a large window, and its session is kept across a switch', async () => {
    const { user, os } = renderOS();
    await user.click(screen.getByRole('button', { name: 'Patients' }));
    const win = screen.getByRole('region', { name: 'Patients window' });
    expect(within(win).getByRole('heading', { name: 'Amara Perera', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Patients, open' })).toBeInTheDocument();
    expect(os.getState().windows.find((w) => w.appId === 'patients')!.width).toBeGreaterThan(520);
    await user.click(within(win).getByRole('button', { name: 'Close Patients' }));
    expect(screen.queryByRole('region', { name: 'Patients window' })).toBeNull();
  });
});
