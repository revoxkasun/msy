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
    expect(within(panel).getByText('Moved to Trash Bin')).toBeInTheDocument();
    expect(within(panel).getAllByText('Noah Perera').length).toBeGreaterThan(0);
    await user.click(within(panel).getByRole('button', { name: 'Close details' }));
    expect(screen.queryByRole('complementary', { name: /details/ })).not.toBeInTheDocument();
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
    expect(within(snap).getByText(/You moved this chat to Trash Bin on Tue 2 May/)).toBeInTheDocument();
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
    expect(screen.getByRole('status')).toHaveTextContent('“Sydney chat” restored to Nexus › Chats.');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(item(/^Sydney chat/)).toBeInTheDocument();
  });

  it('remove asks first, then deletes permanently', async () => {
    const { user } = setup();
    await user.click(item(/^Receipt|^Adverse/));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dlg = screen.getByRole('alertdialog', { name: /Delete “Adverse reaction receipt.jpeg” permanently/ });
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    expect(item(/^Adverse/)).toBeInTheDocument();
    await user.click(item(/^Adverse/));
    await user.keyboard('{Delete}');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(within(items()).queryByRole('option', { name: /^Adverse/ })).not.toBeInTheDocument();
    expect(trashStore.get()).toHaveLength(9);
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
    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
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
