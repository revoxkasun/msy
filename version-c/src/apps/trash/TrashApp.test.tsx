import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TrashApp } from './TrashApp';
import { trashStore } from './data';

function setup() {
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<TrashApp dragHandlers={{}} onClose={onClose} />);
  return { user, onClose };
}

const items = () => screen.getByRole('listbox', { name: 'Trashed items' });
const item = (name: RegExp) => within(items()).getByRole('option', { name });

beforeEach(() => act(() => trashStore.reset()));

describe('Trash Bin', () => {
  it('lists every trashed item, newest first', () => {
    setup();
    const names = within(items())
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label')!.split(',')[0]);
    expect(names).toHaveLength(10);
    expect(names[0]).toBe('Trade Mark Docs');
    expect(screen.getByRole('button', { name: 'Empty' })).toBeEnabled();
  });

  it('one click selects an item and shows its details', async () => {
    const { user } = setup();
    await user.click(item(/^Login activity/));
    expect(item(/^Login activity/)).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('complementary', { name: 'Login activity details' });
    expect(within(panel).getByText('6 tiles · Runs daily at 8.00 am')).toBeInTheDocument();
    expect(within(panel).getByText('Report › Internal › Login activity')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Open preview' })).toBeInTheDocument();
    expect(within(panel).getAllByText('Noah Perera').length).toBeGreaterThan(0);
    await user.click(within(panel).getByRole('button', { name: 'Close details' }));
    expect(screen.queryByRole('complementary', { name: /details/ })).not.toBeInTheDocument();
  });

  it('keeps one details panel while the selection changes, swapping only its content', async () => {
    const { user } = setup();
    await user.click(item(/^Login activity/));
    const panel = screen.getByRole('complementary', { name: 'Login activity details' });
    await user.click(item(/^Review Q3/));
    // Same element, new content: nothing remounts, so nothing animates in again.
    expect(screen.getByRole('complementary', { name: 'Review Q3 details' })).toBe(panel);
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('complementary', { name: /details$/ })).toBe(panel);
  });

  it('a chat shows members, the reason and where it came from', async () => {
    const { user } = setup();
    await user.click(item(/^Sydney chat/));
    const panel = screen.getByRole('complementary', { name: 'Sydney chat details' });
    expect(within(panel).getByText('Members · 4')).toBeInTheDocument();
    expect(within(panel).getByText('“Moved to the new handovers chat.”')).toBeInTheDocument();
    expect(within(panel).getByText('Nexus › Chats')).toBeInTheDocument();
  });

  it('double click opens a read-only snapshot; Esc closes it', async () => {
    const { user } = setup();
    await user.dblClick(item(/^Sydney chat/));
    const snap = screen.getByRole('dialog', { name: 'Sydney chat, read-only snapshot' });
    expect(within(snap).getByText('Read-only snapshot')).toBeInTheDocument();
    expect(within(snap).getByText('Looks good to me.')).toBeInTheDocument();
    expect(within(snap).getByText(/You moved this chat to the Trash Bin on Tue 2 May/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Enter opens the snapshot for the selected item; arrows move the selection', async () => {
    const { user } = setup();
    await user.click(item(/^Trade Mark Docs/));
    await user.keyboard('{ArrowRight}');
    expect(item(/^Contracts/)).toHaveAttribute('aria-selected', 'true');
    expect(item(/^Contracts/)).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Contracts.png, read-only snapshot' })).toBeInTheDocument();
  });

  it('restore takes the item out, and Undo puts it back', async () => {
    const { user } = setup();
    await user.click(item(/^Sydney chat/));
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(within(items()).queryByRole('option', { name: /^Sydney chat/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Restored “Sydney chat” to Nexus › Chats');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(item(/^Sydney chat/)).toBeInTheDocument();
  });

  it('remove asks for a note first, then removes; Undo puts it back', async () => {
    const { user } = setup();
    await user.click(item(/^Adverse/));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    let dlg = screen.getByRole('alertdialog', { name: 'Are you sure?' });
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    expect(item(/^Adverse/)).toBeInTheDocument();
    await user.click(item(/^Adverse/));
    await user.keyboard('{Delete}');
    dlg = screen.getByRole('alertdialog', { name: 'Are you sure?' });
    const go = within(dlg).getByRole('button', { name: 'Remove from Trash' });
    expect(go).toBeDisabled();
    await user.type(within(dlg).getByRole('textbox', { name: 'Note' }), 'Uploaded twice');
    await user.click(go);
    expect(within(items()).queryByRole('option', { name: /^Adverse/ })).not.toBeInTheDocument();
    expect(trashStore.get()).toHaveLength(9);
    expect(screen.getByRole('status')).toHaveTextContent('Removed “Adverse reaction receipt.jpeg” from the Trash Bin');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(trashStore.get()).toHaveLength(10);
  });

  it('selects several with ⌘-click and Shift-click, then restores them after asking', async () => {
    const { user } = setup();
    await user.click(item(/^Trade Mark Docs/));
    await user.keyboard('{Shift>}');
    await user.click(item(/^Login activity/));
    await user.keyboard('{/Shift}');
    await user.keyboard('{Meta>}');
    await user.click(item(/^Employee Contract/));
    await user.keyboard('{/Meta}');
    const bar = screen.getByRole('toolbar', { name: '5 selected' });
    expect(screen.queryByRole('complementary', { name: /details/ })).not.toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: 'Restore' }));
    const dlg = screen.getByRole('alertdialog', { name: 'Restore 5 items?' });
    expect(dlg).toHaveTextContent('You have 4 shared items in Trash.');
    await user.click(within(dlg).getByRole('button', { name: 'Restore' }));
    expect(trashStore.get()).toHaveLength(5);
    expect(screen.getByRole('status')).toHaveTextContent('Restored 5 items to their original locations');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(trashStore.get()).toHaveLength(10);
  });

  it('⌘A selects everything; Esc clears the selection', async () => {
    const { user } = setup();
    await user.click(item(/^Trade Mark Docs/));
    await user.keyboard('{Meta>}a{/Meta}');
    expect(screen.getByRole('toolbar', { name: '10 selected' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    expect(within(items()).getAllByRole('option').some((o) => o.getAttribute('aria-selected') === 'true')).toBe(false);
  });

  it('shows how many items and how much space in the footer', () => {
    setup();
    expect(screen.getByText(/^Last trashed /)).toBeInTheDocument();
    expect(screen.getByText('10 items • 269.8 MB')).toBeInTheDocument();
  });

  it('opens a folder inside the bin to look through its files', async () => {
    const { user } = setup();
    await user.dblClick(item(/^Trade Mark Docs/));
    const files = screen.getByRole('listbox', { name: 'Files in Trade Mark Docs' });
    expect(within(files).getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['Application.pdf', 'Brand guidelines.pdf', 'Filing fee receipt.jpeg', 'Registration certificate.pdf']);
    expect(screen.getByRole('navigation', { name: 'Location' })).toHaveTextContent('Trash BinTrade Mark Docs');
    expect(screen.queryByText('10 items • 269.8 MB')).not.toBeInTheDocument();
    await user.click(within(files).getByRole('option', { name: 'Brand guidelines.pdf' }));
    expect(within(files).getByRole('option', { name: 'Brand guidelines.pdf' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(within(files).getByRole('option', { name: 'Filing fee receipt.jpeg' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Trash Bin' }));
    expect(screen.queryByRole('listbox', { name: 'Files in Trade Mark Docs' })).not.toBeInTheDocument();
    expect(item(/^Trade Mark Docs/)).toHaveAttribute('aria-selected', 'true');
    // Enter opens it too; Esc steps back out.
    await user.keyboard('{Enter}');
    expect(screen.getByRole('listbox', { name: 'Files in Trade Mark Docs' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(item(/^Trade Mark Docs/)).toHaveAttribute('aria-selected', 'true');
  });

  it('a folder snapshot shows its files', async () => {
    const { user } = setup();
    await user.click(item(/^Trade Mark Docs/));
    await user.click(screen.getByRole('button', { name: 'Open preview' }));
    const snap = screen.getByRole('dialog', { name: 'Trade Mark Docs, read-only snapshot' });
    expect(within(snap).getByText('Files · 3 people · 4 items')).toBeInTheDocument();
    expect(within(within(snap).getByRole('list', { name: 'Files in Trade Mark Docs' })).getAllByRole('listitem')).toHaveLength(4);
  });

  it('empty clears everything and shows the empty state', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Empty' }));
    await user.click(screen.getByRole('button', { name: 'Empty Trash Bin' }));
    expect(screen.getByText('Your Trash Bin is empty')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Empty' })).toBeDisabled();
  });

  it('filters by who trashed it, app, tag and search', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'You' }));
    expect(within(items()).getAllByRole('option').every((o) => /trashed by you$/.test(o.getAttribute('aria-label')!))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Everyone' }));
    await user.click(screen.getByRole('checkbox', { name: 'Reports' }));
    expect(within(items()).getAllByRole('option')).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: 'Reports' }));
    await user.click(screen.getByRole('checkbox', { name: 'Fundraiser' }));
    expect(within(items()).getAllByRole('option').map((o) => o.getAttribute('aria-label')!.split(',')[0])).toEqual(['Review Q3', 'Legal Structure.pdf']);
    await user.click(screen.getByRole('checkbox', { name: 'Fundraiser' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Trash Bin' }), 'zzz');
    expect(screen.getByText('No Items found')).toBeInTheDocument();
    expect(screen.getByText(/to clear all filters/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(within(items()).getAllByRole('option')).toHaveLength(10);
  });

  it('shows active filters as chips, folding extras into a menu', async () => {
    const { user } = setup();
    for (const name of ['Nexus', 'Reports', 'Calendar', 'Important', 'Marketing']) await user.click(screen.getByRole('checkbox', { name }));
    const bar = screen.getByRole('group', { name: 'Active filters' });
    expect(within(bar).getAllByRole('button', { name: /^Remove filter/ }).map((b) => b.textContent)).toEqual(['Nexus', 'Reports', 'Calendar']);
    await user.click(within(bar).getByRole('button', { name: '2 more filters applied' }));
    const menu = screen.getByRole('group', { name: 'More filters' });
    expect(within(menu).getAllByRole('button', { name: /^Remove filter/ }).map((b) => b.textContent)).toEqual(['Important', 'Marketing']);
    await user.click(within(menu).getByRole('button', { name: 'Remove filter Marketing' }));
    expect(screen.getByRole('checkbox', { name: 'Marketing' })).toHaveAttribute('aria-checked', 'false');
    expect(within(bar).getByRole('button', { name: '1 more filter applied' })).toBeInTheDocument();
    // Removing a shown chip pulls the next one out of the menu.
    await user.click(within(bar).getByRole('button', { name: 'Remove filter Nexus' }));
    expect(within(bar).getAllByRole('button', { name: /^Remove filter/ }).map((b) => b.textContent)).toEqual(['Reports', 'Calendar', 'Important']);
    await user.click(within(bar).getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('group', { name: 'Active filters' })).not.toBeInTheDocument();
    expect(within(items()).getAllByRole('option')).toHaveLength(10);
  });

  it('Esc clears all filters', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'Reports' }));
    expect(within(items()).getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('checkbox', { name: 'Reports' })).toHaveAttribute('aria-checked', 'false');
    expect(within(items()).getAllByRole('option')).toHaveLength(10);
  });

  it('sorts and switches to the list view', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Sorted by/ }));
    await user.click(screen.getByRole('menuitemradio', { name: 'File size' }));
    expect(within(items()).getAllByRole('option')[0]).toHaveAccessibleName(/^Employee Contract/);
    await user.click(screen.getByRole('button', { name: 'Show as list' }));
    expect(screen.getByText('Document title')).toBeInTheDocument();
    expect(within(item(/^Legal Brief/)).getByText('100.2 MB')).toBeInTheDocument();
  });
});
