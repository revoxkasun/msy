import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PatientsApp } from './PatientsApp';
import type { Role } from '../../os/roles';

function setup(role?: Role) {
  const user = userEvent.setup();
  const view = render(<PatientsApp dragHandlers={{}} onClose={() => {}} role={role} />);
  return { user, ...view };
}

const summary = () => within(screen.getByRole('region', { name: 'Person summary' }));
const line = (name: string) => summary().queryByRole('button', { name: new RegExp(`^${name}: `) });

describe('Customise view', () => {
  beforeEach(() => localStorage.clear());

  it('hides person-summary lines and closed episodes, and shows everything again', async () => {
    const { user } = setup();
    expect(line('Billing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Knee replacement, closed episode/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Customise view' }));
    const panel = within(screen.getByRole('dialog', { name: 'Customise view' }));
    await user.click(panel.getByRole('switch', { name: 'Billing' }));
    await user.click(panel.getByRole('switch', { name: /Closed episodes/ }));

    expect(line('Billing')).toBeNull();
    expect(line('Contact')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Knee replacement, closed episode/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Customise view, 2 hidden' })).toBeInTheDocument();
    // The patient card still counts every episode.
    expect(screen.getByRole('article', { name: /, patient$/ })).toHaveTextContent(/4 episodes/);

    await user.click(panel.getByRole('button', { name: 'Show everything' }));
    expect(line('Billing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Knee replacement, closed episode/ })).toBeInTheDocument();
  });

  it('keeps the choice for next time, and the summary says what is hidden', async () => {
    const first = setup();
    await first.user.click(screen.getByRole('button', { name: 'Customise view' }));
    await first.user.click(screen.getByRole('switch', { name: 'Notes' }));
    await first.user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Customise view' })).toBeNull();
    first.unmount();

    const { user } = setup();
    expect(line('Notes')).toBeNull();
    await user.click(summary().getByRole('button', { name: '1 line hidden · Customise' }));
    expect(screen.getByRole('switch', { name: 'Notes' })).not.toBeChecked();
  });

  it('offers only the lines a role can see', async () => {
    const { user } = setup('doctor');
    await user.click(screen.getByRole('button', { name: 'Customise view' }));
    expect(screen.queryByRole('switch', { name: 'Billing' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Notes' })).toBeInTheDocument();
  });
});

describe('Adding a contact', () => {
  beforeEach(() => localStorage.clear());

  it('adds a contact with a name, relationship, phone and next of kin', async () => {
    const { user } = setup();
    await user.click(summary().getByRole('button', { name: /^Contacts & addresses: / }));
    const drawer = within(screen.getByRole('complementary', { name: 'Contacts & addresses drawer' }));
    await user.click(drawer.getByRole('button', { name: 'Add to Additional contacts' }));

    // Nothing is added until it's complete.
    await user.click(drawer.getByRole('button', { name: 'Add contact' }));
    expect(drawer.getByRole('alert')).toHaveTextContent('Add their name.');
    await user.type(drawer.getByRole('textbox', { name: 'Name' }), 'Tom Mitchell');
    await user.selectOptions(drawer.getByRole('combobox', { name: 'Relationship' }), 'Son');
    await user.type(drawer.getByRole('textbox', { name: 'Phone' }), '123');
    await user.click(drawer.getByRole('button', { name: 'Add contact' }));
    expect(drawer.getByRole('alert')).toHaveTextContent('8 to 12 digits');
    await user.clear(drawer.getByRole('textbox', { name: 'Phone' }));
    await user.type(drawer.getByRole('textbox', { name: 'Phone' }), '0412 345 678');
    await user.click(drawer.getByRole('checkbox', { name: 'Next of kin' }));
    await user.click(drawer.getByRole('button', { name: 'Add contact' }));

    expect(drawer.getByText('Son · 0412 345 678')).toBeInTheDocument();
    // The new next of kin takes over, and the summary follows.
    expect(drawer.getAllByText('Next of kin')).toHaveLength(1);
    expect(summary().getByRole('button', { name: 'Contacts & addresses: Tom Mitchell, son. Open' })).toBeInTheDocument();
  });
});
