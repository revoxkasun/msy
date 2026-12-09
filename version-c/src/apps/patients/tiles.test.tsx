import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PatientsApp } from './PatientsApp';
import type { Role } from '../../os/roles';

function setup(role?: Role) {
  const user = userEvent.setup();
  render(<PatientsApp dragHandlers={{}} onClose={() => {}} role={role} />);
  return user;
}

const tileset = (name: string) => screen.getByRole('region', { name });

describe('Patients tiles', () => {
  beforeEach(() => localStorage.clear());

  it('opens as tilesets of cards, with an inbox, and the map is one click away', async () => {
    const user = setup();
    for (const name of ['Inbox', 'Personal details', 'Contact details', 'Insurance', 'Fees and payments', 'EoCs and touchpoints']) {
      expect(tileset(name)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Tiles' })).toHaveAttribute('aria-pressed', 'true');

    // The inbox lists what's pending, and an item opens what it's about.
    const inbox = within(tileset('Inbox'));
    const items = inbox.getAllByRole('button').filter((b) => b.className.includes('pt-inbox__item'));
    expect(items.length).toBeGreaterThan(0);
    await user.click(items[0]);
    expect(document.querySelector('.pt-layer, .pt-drawer')).not.toBeNull();
  });

  it('shows the current episode only, with a way to see them all', async () => {
    const user = setup();
    const eocs = within(tileset('EoCs and touchpoints'));
    expect(eocs.getByRole('article', { name: 'Current episode' })).toBeInTheDocument();
    const all = eocs.getByRole('button', { name: /^Show all \d+ episodes$/ });
    const n = Number(all.textContent!.match(/\d+/)![0]);
    await user.click(all);
    expect(eocs.queryByRole('article', { name: 'Current episode' })).toBeNull();
    expect(eocs.getAllByRole('article').filter((a) => a.classList.contains('pt-tile--eoc'))).toHaveLength(n);
    await user.click(eocs.getByRole('button', { name: 'Show current only' }));
    expect(eocs.getByRole('article', { name: 'Current episode' })).toBeInTheDocument();

    // Doctor notes and allergies live in the same tileset.
    expect(eocs.getByRole('article', { name: 'Allergies' })).toBeInTheDocument();
    expect(eocs.getByRole('article', { name: 'Doctor notes' })).toBeInTheDocument();

    await user.click(eocs.getByRole('button', { name: /Map/ }));
    expect(screen.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('hides a tileset, and Customise brings it back; the choice is kept', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Insurance options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Hide this tileset' }));
    expect(screen.queryByRole('region', { name: 'Insurance' })).toBeNull();
    expect(JSON.parse(localStorage.getItem(localStorage.key(0)!)!).hidden).toContain('insurance');

    await user.click(screen.getByRole('button', { name: 'Customise' }));
    const tray = within(screen.getByRole('region', { name: 'Customise tiles' }));
    await user.click(tray.getByRole('checkbox', { name: 'Insurance' }));
    expect(tileset('Insurance')).toBeInTheDocument();
  });

  it('adds a payment log to Fees and payments; a logged payment lowers what is owed', async () => {
    const user = setup();
    const fees = within(tileset('Fees and payments'));
    const outstanding = () => fees.getByRole('article', { name: 'Outstanding' }).querySelector('.pt-tile__hero')!.textContent;
    const before = outstanding();

    await user.click(fees.getByRole('button', { name: 'Add a tile to Fees and payments' }));
    await user.click(screen.getByRole('menuitem', { name: /^Payment log · Tracker/ }));
    const log = within(fees.getByRole('article', { name: 'Payment log' }));
    await user.type(log.getByRole('textbox', { name: 'New entry in Payment log' }), 'Card payment');
    await user.type(log.getByRole('textbox', { name: 'Amount' }), '50');
    await user.click(log.getByRole('button', { name: 'Log' }));
    expect(log.getByText('Card payment')).toBeInTheDocument();
    expect(outstanding()).not.toBe(before);

    // A chart tile too.
    await user.click(fees.getByRole('button', { name: 'Add a tile to Fees and payments' }));
    await user.click(screen.getByRole('menuitem', { name: /^Fees by invoice · Chart/ }));
    expect(fees.getByRole('article', { name: 'Fees by invoice' })).toBeInTheDocument();

    await user.click(fees.getByRole('button', { name: 'Remove Fees by invoice' }));
    expect(fees.queryByRole('article', { name: 'Fees by invoice' })).toBeNull();
  });

  it('drags a tile from the library into a tileset', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Insurance options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Customise tiles…' }));
    const chip = within(screen.getByRole('list', { name: 'Tile library' })).getByText(/Report/).closest('[draggable]')!;

    const store: Record<string, string> = {};
    const dataTransfer = {
      setData: (k: string, v: string) => (store[k] = v),
      getData: (k: string) => store[k] ?? '',
      get types() {
        return Object.keys(store);
      },
      effectAllowed: 'copy',
      dropEffect: 'copy',
    };
    const fire = (el: Element, make: typeof createEvent.dragStart) => {
      const ev = make(el);
      Object.defineProperty(ev, 'dataTransfer', { value: dataTransfer });
      fireEvent(el, ev);
    };
    const target = tileset('Insurance');
    fire(chip, createEvent.dragStart);
    fire(target, createEvent.dragOver);
    fire(target, createEvent.drop);
    expect(within(target).getByRole('article', { name: 'Cover report' })).toBeInTheDocument();
  });

  it('an accountant sees fees but no episodes', () => {
    setup('accountant');
    expect(tileset('Fees and payments')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'EoCs and touchpoints' })).toBeNull();
  });
});
