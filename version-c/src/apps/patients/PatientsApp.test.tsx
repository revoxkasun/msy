import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PatientsApp } from './PatientsApp';

const SLOW = { timeout: 3000 };

function setup() {
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<PatientsApp dragHandlers={{}} onClose={onClose} initialView="map" />);
  return { user, onClose };
}

const eoc = (name: RegExp) => screen.getByRole('button', { name });
const nav = () => screen.getByRole('navigation', { name: 'Patient cards' });

describe('Patients app', () => {
  it('opens on a canvas: the patient card, the person summary, then each episode of care', () => {
    setup();
    const canvas = screen.getByRole('region', { name: 'Charlotte Mitchell canvas' });
    const card = within(canvas).getByRole('article', { name: 'Charlotte Mitchell, patient' });
    expect(within(card).getByText('54 years · Female')).toBeInTheDocument();
    expect(within(card).getByText('204 881 7735')).toBeInTheDocument();
    expect(within(card).getByText('Penicillin')).toBeInTheDocument();
    // Highlighted text.
    expect(within(card).getByText('Troponin rising').tagName).toBe('MARK');
    expect(within(card).getByText('2 need you')).toBeInTheDocument();
    expect(within(canvas).getAllByRole('button', { name: /Show touchpoints$/ })).toHaveLength(4);
    // Patient → summary, then summary → each episode. No touchpoints until an episode is chosen.
    expect(canvas.querySelectorAll('.pt-link')).toHaveLength(1 + 4);
    expect(screen.queryAllByRole('button', { name: /^(Lab result|Imaging|Procedure|Appointment|Medication|Message|Phone call):.*\. Open$/ })).toHaveLength(0);
  });

  it('the person summary shows contact, billing, covers, notes, scripts and contacts', () => {
    setup();
    const summary = within(screen.getByRole('region', { name: 'Person summary' }));
    expect(summary.getByText('Born 12 Mar 1972')).toBeInTheDocument();
    expect(summary.getByRole('button', { name: 'Contact: 0412 555 019 · charlotte.mitchell@example.com. Open' })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: 'Billing: $2,380 billed · $1,660 outstanding. Open' })).toHaveClass('is-alert');
    expect(summary.getByRole('button', { name: 'Covers: Medicare · Harbour Health Gold. Open' })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: /^Notes: 3 notes · Prefers her daughter/ })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: /^Scripts & results: \d+ active scripts · 4 results\. Open$/ })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: 'Contacts & addresses: Emily Mitchell, daughter. Open' })).toBeInTheDocument();
  });

  it('a summary line opens just its cards in a drawer at the right; Full record opens everything', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Billing: / }));
    // Only the billing card, in a drawer over the canvas: the list and canvas stay.
    const drawer = screen.getByRole('complementary', { name: 'Billing drawer' });
    expect(within(drawer).getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Summary & billing']);
    expect(within(drawer).getByText('$1,660')).toBeInTheDocument();
    expect(within(drawer).getByText('Echocardiogram')).toBeInTheDocument();
    // The drawer has room for every invoice: nothing hides behind "Show more".
    expect(within(drawer).getByText('Knee physio, 6 sessions')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /^Show \d+ more/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
    expect(nav()).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Charlotte Mitchell canvas' })).toBeInTheDocument();

    // Another line swaps it; two cards for scripts and results.
    await user.click(screen.getByRole('button', { name: /^Scripts & results: / }));
    const scripts = screen.getByRole('complementary', { name: 'Scripts & results drawer' });
    expect(within(scripts).getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Scripts', 'Results']);
    expect(screen.queryByRole('complementary', { name: 'Billing drawer' })).not.toBeInTheDocument();

    // A click outside closes it; so does its close button.
    await user.click(screen.getByRole('region', { name: 'Charlotte Mitchell canvas' }));
    expect(screen.queryByRole('complementary', { name: /drawer$/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Scripts & results: / }));
    await user.click(within(screen.getByRole('complementary', { name: 'Scripts & results drawer' })).getByRole('button', { name: 'Close drawer' }));
    expect(screen.queryByRole('complementary', { name: /drawer$/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Covers: / }));
    await user.click(within(screen.getByRole('complementary', { name: 'Covers drawer' })).getByRole('button', { name: 'Full record' }));
    const board = screen.getByRole('region', { name: 'Charlotte Mitchell sections' });
    expect(within(board).getByRole('region', { name: 'Episodes of care' })).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: /drawer$/ })).not.toBeInTheDocument();
  });

  it('the contact card shows how to reach the patient, who to call instead, and how to talk with them', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Contact: / }));
    // Two cards: who the patient is, and how to reach them.
    const drawer = within(screen.getByRole('complementary', { name: 'Details & contact drawer' }));
    expect(drawer.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Patient details', 'Contact']);
    const person = within(drawer.getByRole('region', { name: 'Patient details' }));
    expect(person.getByText('12 Mar 1972')).toBeInTheDocument();
    expect(person.getByText('Not needed')).toBeInTheDocument();
    expect(person.getByText('Dr Helen Marsh, Glebe Family Practice')).toBeInTheDocument();
    const card = within(drawer.getByRole('region', { name: 'Contact' }));
    const reach = within(card.getByRole('group', { name: 'Reach Charlotte' }));
    expect(reach.getByRole('link', { name: 'Call Charlotte' })).toHaveAttribute('href', 'tel:0412555019');
    expect(reach.getByRole('link', { name: 'Message Charlotte' })).toHaveAttribute('href', 'sms:0412555019');
    expect(reach.getByRole('link', { name: 'Email Charlotte' })).toHaveAttribute('href', 'mailto:charlotte.mitchell@example.com');
    expect(reach.getByText('Prefers SMS')).toBeInTheDocument();
    expect(reach.getByText('After 4pm', { exact: false })).toBeInTheDocument();
    const kin = within(card.getByRole('group', { name: 'If there’s no answer' }));
    expect(kin.getByText('Emily Mitchell')).toBeInTheDocument();
    expect(kin.getByRole('link', { name: 'Call Emily Mitchell' })).toHaveAttribute('href', 'tel:0413222870');
    expect(card.getByText('SMS on')).toBeInTheDocument();
    // Allergies live on the patient card, not with contact details.
    expect(card.queryByText('Penicillin')).not.toBeInTheDocument();
  });

  it('Cara changes what the drawer shows, and turns it to the card she changes', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Contact: / }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    expect(chat.getByText(/I’m on Charlotte’s details & contact with you/)).toBeInTheDocument();
    await user.click(within(chat.getByRole('group', { name: 'Try asking' })).getByRole('button', { name: 'Change phone to 0412 000 111' }));
    let card = await chat.findByRole('listitem', { name: 'Proposed change: Change mobile' }, { timeout: 5000 });
    expect(screen.getByRole('region', { name: 'Contact' })).toHaveClass('is-cara');
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Contact' })).getByText('0412 000 111')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Contact: 0412 000 111/ })).toBeInTheDocument();

    // A note, asked from the contact drawer: the drawer turns to Notes.
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Add a note: prefers morning calls{Enter}');
    card = await chat.findByRole('listitem', { name: 'Proposed change: Add to Notes' }, { timeout: 5000 });
    expect(screen.getByRole('complementary', { name: 'Notes drawer' })).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Notes' })).getByText('Prefers morning calls')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Notes: 4 notes/ })).toBeInTheDocument();
  }, 15000);

  it('contact details and notes edited on the record show on the canvas', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    await user.click(screen.getByRole('button', { name: 'Edit Contact' }));
    const phone = screen.getByRole('textbox', { name: 'Phone' });
    await user.clear(phone);
    await user.type(phone, '0499 000 111');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(within(screen.getByRole('region', { name: 'Contact' })).getByText('0499 000 111')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add to Notes' }));
    await user.type(screen.getByRole('textbox', { name: 'New notes title' }), 'Daughter visiting at 3pm');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('Edited contact details')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to overview' }));
    const summary = within(screen.getByRole('region', { name: 'Person summary' }));
    expect(summary.getByRole('button', { name: /^Contact: 0499 000 111/ })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: /^Notes: 4 notes · Daughter visiting at 3pm/ })).toBeInTheDocument();
  });

  it('phone numbers, addresses and cover numbers copy with a click', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    const contact = within(screen.getByRole('region', { name: 'Contact' }));
    await user.click(contact.getByRole('button', { name: 'Copy phone: 0412 555 019' }));
    expect(await navigator.clipboard.readText()).toBe('0412 555 019');
    expect(contact.getByRole('button', { name: 'phone copied' })).toHaveAttribute('data-tip', 'Copied');

    await user.click(within(screen.getByRole('region', { name: 'Addresses' })).getByRole('button', { name: /^Copy Home address/ }));
    expect(await navigator.clipboard.readText()).toBe('14 Banksia Street, Glebe NSW 2037');
    await user.click(within(screen.getByRole('region', { name: 'Additional contacts' })).getByRole('button', { name: /^Copy Emily Mitchell phone/ }));
    expect(await navigator.clipboard.readText()).toBe('0413 222 870');
  });

  it('long cards on the patient record show a few items, then Show more', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    const scripts = within(screen.getByRole('region', { name: 'Scripts' }));
    expect(scripts.getAllByRole('listitem')).toHaveLength(2);
    const more = scripts.getByRole('button', { name: /^Show \d+ more$/ });
    await user.click(more);
    expect(scripts.getAllByRole('listitem').length).toBeGreaterThan(2);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    await user.click(scripts.getByRole('button', { name: 'Show less' }));
    expect(scripts.getAllByRole('listitem')).toHaveLength(2);

    // Episodes: two at first; an episode's other touchpoints open with it.
    const eocs = within(screen.getByRole('region', { name: 'Episodes of care' }));
    expect(eocs.queryByRole('button', { name: 'Open Hypertension' })).not.toBeInTheDocument();
    await user.click(eocs.getByRole('button', { name: 'Show 2 more episodes' }));
    expect(eocs.getByRole('button', { name: 'Open Hypertension' })).toBeInTheDocument();
    await user.click(eocs.getByRole('button', { name: /^2 more in Type 2 diabetes/ }));
    expect(screen.getByRole('region', { name: 'Type 2 diabetes sections' })).toBeInTheDocument();
  });

  it('adding a script opens the full prescription form, and warns about allergies', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    await user.click(screen.getByRole('button', { name: 'Add to Scripts' }));
    const form = within(screen.getByRole('dialog', { name: 'Add a script' }));
    expect(form.getByLabelText('Medicine name')).toHaveFocus();
    for (const name of ['Strength', 'Form', 'Dose *', 'Route', 'How often', 'Duration', 'Quantity', 'Repeats', 'Episode of care', 'Prescriber']) expect(form.getByLabelText(name)).toBeInTheDocument();

    // A penicillin for someone allergic to penicillin: she has to confirm first.
    await user.type(form.getByLabelText('Medicine name'), 'Amoxicillin');
    expect(form.getByRole('alert')).toHaveTextContent('Charlotte is allergic to Penicillin.');
    expect(form.getByRole('button', { name: 'Add script' })).toBeDisabled();
    await user.clear(form.getByLabelText('Medicine name'));

    // Required fields.
    await user.click(form.getByRole('button', { name: 'Add script' }));
    expect(form.getByText('Enter a medicine')).toBeInTheDocument();

    await user.type(form.getByLabelText('Medicine name'), 'Gliclazide');
    await user.type(form.getByLabelText('Strength'), '30 mg');
    await user.selectOptions(form.getByLabelText('How often'), 'In the morning');
    await user.type(form.getByLabelText('Quantity'), '60');
    await user.selectOptions(form.getByLabelText('Repeats'), '2');
    await user.type(form.getByLabelText('Instructions for the patient'), 'Take with breakfast');
    await user.click(form.getByRole('button', { name: 'Add script' }));

    expect(screen.queryByRole('dialog', { name: 'Add a script' })).not.toBeInTheDocument();
    const scripts = within(screen.getByRole('region', { name: 'Scripts' }));
    expect(scripts.getByText('Gliclazide 30 mg')).toBeInTheDocument();
    expect(scripts.getByText('1 tablet in the morning, oral · Qty 60 · 2 repeats · Dr Bennett · Take with breakfast')).toBeInTheDocument();
  });

  it('starts with the person; an episode shows its touchpoints, and clicking it again hides them', async () => {
    const { user } = setup();
    const chest = eoc(/^Chest pain admission/);
    expect(chest).toHaveAttribute('aria-pressed', 'false');
    await user.click(chest);
    expect(chest).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^(Lab result|Imaging|Procedure|Appointment|Medication|Message|Phone call):.*\. Open$/ })).toHaveLength(3);

    await user.click(eoc(/^Type 2 diabetes/));
    expect(eoc(/^Type 2 diabetes/)).toHaveAttribute('aria-pressed', 'true');
    expect(chest).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Lab result: Troponin (repeat). Open' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lab result: HbA1c. Open' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Medication: Metformin increased. Open' })).toBeInTheDocument();

    await user.click(eoc(/^Type 2 diabetes/));
    expect(eoc(/^Type 2 diabetes/)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Lab result: HbA1c. Open' })).not.toBeInTheDocument();
  });

  it('episodes and touchpoints show status, and no episode is faded', async () => {
    const { user } = setup();
    expect(within(eoc(/^Knee replacement/)).getByText('Closed')).toBeInTheDocument();
    expect(within(eoc(/^Knee replacement/)).getByText('All 2 done')).toBeInTheDocument();
    for (const name of [/^Knee replacement/, /^Hypertension/, /^Type 2 diabetes/]) expect(eoc(name)).not.toHaveClass('is-dim');
    await user.click(eoc(/^Chest pain admission/));
    const troponin = screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' });
    expect(within(troponin).getByText('Review')).toBeInTheDocument();
    expect(within(troponin).getByText('38 ng/L').tagName).toBe('MARK');
  });

  it('zoom controls and fit', async () => {
    const { user } = setup();
    const zoom = within(screen.getByRole('group', { name: 'Zoom' }));
    const value = () => zoom.getByRole('button', { name: /^Zoom \d+%/ }).textContent;
    const start = value();
    await user.click(zoom.getByRole('button', { name: 'Zoom in' }));
    expect(value()).not.toBe(start);
    await user.click(zoom.getByRole('button', { name: /Reset to 100%/ }));
    expect(value()).toBe('100%');
    await user.click(zoom.getByRole('button', { name: 'Zoom out' }));
    expect(value()).toBe('83%');
    await user.click(zoom.getByRole('button', { name: 'Fit to screen' }));
    expect(value()).toBe(start);
  });

  it('another patient opens on their own canvas', async () => {
    const { user } = setup();
    await user.click(within(nav()).getByRole('button', { name: /^Jack Thompson/ }));
    expect(screen.getByRole('region', { name: 'Jack Thompson canvas' })).toBeInTheDocument();
    await user.click(eoc(/^COPD exacerbation/));
    expect(screen.getByRole('button', { name: 'Lab result: Blood gas. Open' })).toBeInTheDocument();
  });

  it('sidebar: one full list, pinned first, and no Shared with me', async () => {
    setup();
    const list = within(screen.getByRole('region', { name: 'All patients' }));
    const names = list.getAllByRole('button', { name: /^(?!Pin|Unpin)/ }).map((b) => b.textContent?.trim());
    expect(names).toHaveLength(8); // everyone, shared cards included; no View all
    expect(names.slice(0, 3)).toEqual(['Charlotte Mitchell', 'Jack Thompson', 'Oliver Grant']); // pinned
    expect(names).toContain('Elijah Brown');
    expect(screen.queryByRole('region', { name: 'Shared with me' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View all' })).not.toBeInTheDocument();
  });

  it('search filters the list by name, MRN or location', async () => {
    const { user } = setup();
    const search = screen.getByRole('searchbox', { name: 'Search patients' });
    const names = () => within(nav()).queryAllByRole('button', { name: /^(?!Pin|Unpin)/ }).map((b) => b.textContent?.trim());
    await user.type(search, 'lachlan');
    expect(names()).toEqual(['Lachlan Walsh']);
    expect(screen.getByText('1 found')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, '117 650');
    expect(names()).toEqual(['Grace Holloway']);
    await user.clear(search);
    await user.type(search, 'clinic');
    expect(names()).toEqual(['Lachlan Walsh', 'Matilda Ryan', 'Sienna Kelly']);
    await user.clear(search);
    await user.type(search, 'zzz');
    expect(screen.getByText('No patients match “zzz”.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(names()).toHaveLength(8);
  });

  it('a patient opens from the list', async () => {
    const { user } = setup();
    await user.click(within(nav()).getByRole('button', { name: /^Grace Holloway/ }));
    expect(screen.getByRole('heading', { name: 'Grace Holloway', level: 2 })).toBeInTheDocument();
    expect(within(nav()).getByRole('button', { name: /^Grace Holloway/ })).toHaveAttribute('aria-current', 'page');
  });

  it('pins from the header; only pinned patients show a pin in the list, which unpins', async () => {
    const { user } = setup();
    // Unpinned patients have no pin in the list.
    expect(within(nav()).queryByRole('button', { name: /Pin Grace Holloway/ })).not.toBeInTheDocument();
    await user.click(within(nav()).getByRole('button', { name: /^Grace Holloway/ }));
    await user.click(screen.getByRole('button', { name: 'Pin Grace Holloway', pressed: false }));
    expect(within(nav()).getByRole('button', { name: 'Unpin Grace Holloway' })).toBeInTheDocument();

    // The list's pin unpins.
    await user.click(within(nav()).getByRole('button', { name: 'Unpin Charlotte Mitchell' }));
    expect(within(nav()).queryByRole('button', { name: 'Unpin Charlotte Mitchell' })).not.toBeInTheDocument();
  });

  it('the header shows no refresh control', () => {
    setup();
    expect(screen.queryByRole('button', { name: /^Refresh/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Refreshed/)).not.toBeInTheDocument();
  });

  it('export shows a progress toast, then where the file went; Cancel stops it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(screen.getByRole('menuitem', { name: 'Export as CSV' }));
    expect(screen.getByRole('status')).toHaveTextContent('Generating a CSV…');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('CSV exported to your device'), SLOW);

    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(screen.getByRole('menuitem', { name: 'Export as PDF' }));
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('status')).toHaveTextContent('Export cancelled');
  });

  it('title menu: rename, auto refresh, duplicate, move to Trash', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Charlotte Mitchell menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const input = screen.getByRole('textbox', { name: 'Patient card name' });
    await user.clear(input);
    await user.type(input, 'Charlotte P.{Enter}');
    expect(screen.getByRole('heading', { name: 'Charlotte P.', level: 2 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Charlotte P. menu' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Auto refresh' }));
    expect(screen.getByText('Auto refresh')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Charlotte P. menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(screen.getByRole('heading', { name: 'Charlotte P. (copy)', level: 2 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Charlotte P. (copy) menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move to Trash' }));
    expect(within(nav()).queryByText('Charlotte P. (copy)')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('moved to Trash');
  });

  it('shared cards cannot be renamed, shared or trashed', async () => {
    const { user } = setup();
    await user.click(within(nav()).getByRole('button', { name: /^Oliver Grant/ }));
    await user.click(screen.getByRole('button', { name: 'Oliver Grant menu' }));
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', { name: 'Move to Trash' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('Share from the name menu lists the care team', async () => {
    const { user } = setup();
    expect(screen.queryByRole('button', { name: /^Care team,/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Charlotte Mitchell menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Share' }));
    const dialog = screen.getByRole('dialog', { name: 'Share Charlotte Mitchell' });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(6);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
  });

  it('Info shows Details, People and Content', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Charlotte Mitchell menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Info' }));
    const dialog = screen.getByRole('dialog', { name: 'Charlotte Mitchell · Info' });
    expect(within(dialog).getByText('Ward 4B · Bed 12')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('tab', { name: 'Content' }));
    expect(within(dialog).getByText('Type 2 diabetes')).toBeInTheDocument();
  });

  it('a new patient starts with no episodes of care', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'New patient card' }));
    await user.keyboard('Jordan Lee{Enter}');
    expect(screen.getByRole('heading', { name: 'Jordan Lee', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Jordan Lee, patient' })).toBeInTheDocument();
    expect(screen.getByText('No episodes of care yet')).toBeInTheDocument();
  });

  it('a touchpoint opens in its own layer over the window; Done, Back or Esc returns to the overview', async () => {
    const { user } = setup();
    await user.click(eoc(/^Chest pain admission/));
    await user.click(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }));
    const board = screen.getByRole('region', { name: 'Troponin (repeat) sections' });
    const names = within(board).getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(names).toEqual(expect.arrayContaining(['Touchpoint', 'Episode of care', 'Result', 'Activity log', 'Follow-ups', 'Notes', 'Attachments']));
    const result = within(board).getByRole('region', { name: 'Result' });
    expect(within(result).getByText('38 ng/L', { selector: 'b' })).toBeInTheDocument();
    expect(within(result).getByText('Sticky: Penicillin allergy')).toBeInTheDocument();
    // Not on the canvas: a second layer, like Reporting's edit mode. The list and canvas step away.
    const layer = screen.getByRole('dialog', { name: 'Troponin (repeat) details' });
    expect(layer).toContainElement(board);
    expect(within(layer).getByText('in Chest pain admission')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Charlotte Mitchell canvas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Patient cards' })).not.toBeInTheDocument();

    // Done, back to the canvas, with the episode still open.
    await user.click(within(layer).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
    expect(eoc(/^Chest pain admission/)).toHaveAttribute('aria-pressed', 'true');

    // The round back button.
    await user.click(screen.getByRole('button', { name: 'Imaging: Chest X-ray. Open' }));
    expect(screen.getByRole('dialog', { name: 'Chest X-ray details' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to overview' }));
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();

    // Esc.
    await user.click(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
  });

  it('an episode opens from its corner button or a double-click, and links to its touchpoints', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    const board = screen.getByRole('region', { name: 'Type 2 diabetes sections' });
    const touchpoints = within(board).getByRole('region', { name: 'Touchpoints' });
    expect(within(touchpoints).getAllByRole('button', { name: /^Open / })).toHaveLength(4);
    expect(within(board).getByRole('region', { name: 'Care plan' })).toBeInTheDocument();

    await user.click(within(touchpoints).getByRole('button', { name: 'Open HbA1c' }));
    expect(screen.getByRole('region', { name: 'HbA1c sections' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('region', { name: 'Episode of care' })).getByRole('button', { name: 'Open Type 2 diabetes' }));
    expect(screen.getByRole('region', { name: 'Type 2 diabetes sections' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to overview' }));
    await user.dblClick(eoc(/^Hypertension/));
    expect(screen.getByRole('region', { name: 'Hypertension sections' })).toBeInTheDocument();
  });

  it('Edit changes the record, on its page and on the canvas, and logs it', async () => {
    const { user } = setup();
    await user.click(eoc(/^Chest pain admission/));
    await user.click(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }));
    await user.click(screen.getByRole('button', { name: 'Edit Touchpoint' }));
    const title = screen.getByRole('textbox', { name: 'Title' });
    await user.clear(title);
    await user.type(title, 'Troponin at 12h');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'done');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const details = screen.getByRole('region', { name: 'Touchpoint' });
    expect(within(details).getByText('Troponin at 12h')).toBeInTheDocument();
    expect(within(details).getByText('Done')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('Edited touchpoint')).toBeInTheDocument();

    // The canvas changes at once.
    await user.click(screen.getByRole('button', { name: 'Back to overview' }));
    // Nothing on the chest pain episode needs anyone now.
    expect(within(screen.getByRole('article', { name: 'Charlotte Mitchell, patient' })).getByText('1 needs you')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lab result: Troponin at 12h. Open' })).toBeInTheDocument();
  });

  it('Attachments add a document from a dialog: a file, its type, date and source', async () => {
    const { user } = setup();
    await user.click(eoc(/^Chest pain admission/));
    await user.click(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }));
    await user.click(screen.getByRole('button', { name: 'Add to Attachments' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Attach a document' }));
    // A file is needed.
    await user.click(dialog.getByRole('button', { name: 'Attach' }));
    expect(dialog.getAllByText('Choose a file to attach').length).toBeGreaterThan(0);

    await user.upload(dialog.getByLabelText('Choose a file'), new File(['%PDF'], 'ECG troponin 12h.pdf', { type: 'application/pdf' }));
    expect(dialog.getByText('ECG troponin 12h.pdf', { selector: 'strong' })).toBeInTheDocument();
    // The name fills in, and the type is guessed from it.
    expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('ECG troponin 12h.pdf');
    expect(dialog.getByRole('combobox', { name: 'Type' })).toHaveValue('Pathology report');
    await user.type(dialog.getByRole('textbox', { name: 'From' }), 'Hospital lab');
    await user.click(dialog.getByRole('button', { name: 'Attach' }));

    expect(screen.queryByRole('dialog', { name: 'Attach a document' })).not.toBeInTheDocument();
    const files = within(screen.getByRole('region', { name: 'Attachments' }));
    expect(files.getByText('ECG troponin 12h.pdf')).toBeInTheDocument();
    expect(files.getByText('Pathology report · from Hospital lab')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('Attached a document')).toBeInTheDocument();
  });

  it('Add, tick and delete items in list cards', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    await user.click(screen.getByRole('button', { name: 'Add to Notes' }));
    await user.type(screen.getByRole('textbox', { name: 'New notes title' }), 'Called the daughter');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const notes = screen.getByRole('region', { name: 'Notes' });
    expect(within(notes).getByText('Called the daughter')).toBeInTheDocument();
    expect(within(notes).getByText('Updated just now')).toBeInTheDocument();

    const plan = screen.getByRole('region', { name: 'Care plan' });
    const box = within(plan).getByRole('checkbox', { name: /Tolerates Metformin 1 g/ });
    await user.click(box);
    expect(box).toBeChecked();

    await user.click(within(notes).getByRole('button', { name: 'Delete Called the daughter' }));
    expect(within(notes).queryByText('Called the daughter')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('Deleted from notes')).toBeInTheDocument();
  });

  it('cards can be hidden, shown again from the side rail, and tidied; layout is kept per record', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    const rail = within(screen.getByRole('toolbar', { name: 'Layout' }));
    // A button for every card, each with its title as a tooltip.
    expect(rail.getAllByRole('button', { name: / card$/ }).map((b) => b.getAttribute('aria-label'))).toEqual(
      ['Episode card', 'Care team card', 'Summary card', 'Touchpoints card', 'Activity log card', 'Care plan card', 'Medications card', 'Notes card'],
    );
    expect(rail.getByRole('button', { name: 'Medications card' })).toHaveAttribute('data-tip', 'Hide Medications');
    expect(rail.queryByRole('button', { name: 'Show a hidden card' })).not.toBeInTheDocument();

    // Cards have no close button: they hide from the rail.
    expect(screen.queryByRole('button', { name: 'Hide Medications' })).not.toBeInTheDocument();
    await user.click(rail.getByRole('button', { name: 'Medications card' }));
    expect(screen.queryByRole('region', { name: 'Medications' })).not.toBeInTheDocument();
    expect(rail.getByRole('button', { name: 'Medications card' })).toHaveAttribute('aria-pressed', 'false');
    // Hidden or shown, every button stays where it was.
    expect(rail.getAllByRole('button', { name: / card$/ })[6]).toHaveAccessibleName('Medications card');

    await user.click(screen.getByRole('button', { name: 'Back to overview' }));
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    expect(screen.queryByRole('region', { name: 'Medications' })).not.toBeInTheDocument();

    const rail2 = within(screen.getByRole('toolbar', { name: 'Layout' }));
    await user.click(rail2.getByRole('button', { name: 'Medications card' }));
    expect(screen.getByRole('region', { name: 'Medications' })).toBeInTheDocument();
    await user.click(rail2.getByRole('button', { name: 'Care team card' }));
    expect(screen.queryByRole('region', { name: 'Care team' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tidy up' }));
    expect(screen.getByRole('region', { name: 'Care team' })).toBeInTheDocument();
    expect(rail2.getAllByRole('button', { name: / card$/, pressed: true })).toHaveLength(8);
  });

  it('+ New touchpoint adds one to the episode and opens it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Hypertension' }));
    await user.click(screen.getByRole('button', { name: '+ New touchpoint' }));
    // It opens in the layer, in place of the episode.
    expect(screen.getByRole('dialog', { name: 'New appointment details' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('region', { name: 'Episode of care' })).getByRole('button', { name: 'Open Hypertension' }));
    expect(within(screen.getByRole('region', { name: 'Touchpoints' })).getAllByRole('button', { name: /^Open / })).toHaveLength(4);
  });

  it('shared patients open read-only', async () => {
    const { user } = setup();
    await user.click(within(nav()).getByRole('button', { name: /^Oliver Grant/ }));
    await user.click(screen.getByRole('button', { name: 'Open Hip fracture rehab' }));
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add to / })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ New touchpoint' })).not.toBeInTheDocument();
  });

  it('every record opens in a layer over the whole window, with its own window controls', async () => {
    const { user, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    const layer = screen.getByRole('dialog', { name: 'Type 2 diabetes details' });
    expect(within(layer).getByText('Episode of care')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Patient cards' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
    await user.click(within(layer).getByRole('button', { name: 'Done' }));
    expect(nav()).toBeInTheDocument();

    // Full record opens the person's cards the same way.
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    expect(screen.getByRole('dialog', { name: 'Charlotte Mitchell details' })).toBeInTheDocument();
    // The layer carries the window's lights.
    await user.click(screen.getByRole('button', { name: 'Close Patients' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('double-clicking the canvas adds a touchpoint or an episode with a short form, or to a record section', async () => {
    const { user } = setup();
    const canvas = () => screen.getByRole('region', { name: 'Charlotte Mitchell canvas' });
    expect(screen.getByText('Double-click the canvas to add')).toBeInTheDocument();

    // A touchpoint: pick a type, keep the suggested title, choose when and the episode.
    await user.dblClick(canvas());
    await user.click(within(screen.getByRole('menu', { name: 'Add to canvas' })).getByRole('menuitem', { name: /^Touchpoint/ }));
    const tpForm = within(screen.getByRole('menu', { name: 'New touchpoint' }));
    await user.click(tpForm.getByRole('radio', { name: 'Call' }));
    expect(tpForm.getByRole('textbox', { name: 'Title' })).toHaveAttribute('placeholder', 'Follow-up call');
    await user.click(tpForm.getByRole('radio', { name: 'Today' }));
    await user.selectOptions(tpForm.getByRole('combobox', { name: 'Episode' }), 'Type 2 diabetes');
    await user.click(tpForm.getByRole('button', { name: 'Add touchpoint' }));
    // It lands on the canvas, in its episode, glowing; no cards open.
    const added = screen.getByRole('button', { name: 'Phone call: Follow-up call. Open' });
    expect(added).toHaveClass('is-new');
    expect(eoc(/^Type 2 diabetes/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Follow-up call added to Type 2 diabetes');

    // An episode: a name, an area (which picks a lead), done.
    await user.dblClick(canvas());
    await user.click(screen.getByRole('menuitem', { name: /^Episode of care/ }));
    const eocForm = within(screen.getByRole('menu', { name: 'New episode of care' }));
    expect(eocForm.getByRole('button', { name: 'Create episode' })).toBeDisabled();
    await user.type(eocForm.getByRole('textbox', { name: 'Episode name' }), 'Asthma review');
    await user.click(eocForm.getByRole('radio', { name: 'Respiratory' }));
    expect(eocForm.getByRole('combobox', { name: 'Lead' })).toHaveValue('james');
    await user.click(eocForm.getByRole('button', { name: 'Create episode' }));
    expect(eoc(/^Asthma review/)).toHaveClass('is-new');
    expect(eoc(/^Asthma review/)).toHaveAccessibleName(expect.stringMatching(/active episode of care/));

    // A note: the record opens with the Notes form ready.
    await user.dblClick(canvas());
    await user.click(screen.getByRole('menuitem', { name: 'Note' }));
    expect(screen.getByRole('dialog', { name: 'Charlotte Mitchell details' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'New notes title' }), 'Prefers mornings');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(within(screen.getByRole('region', { name: 'Notes' })).getByText('Prefers mornings')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));

    // Esc steps back out of a form, then closes the menu.
    await user.dblClick(canvas());
    await user.click(screen.getByRole('menuitem', { name: /^Episode of care/ }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('menu', { name: 'Add to canvas' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: 'Add to canvas' })).not.toBeInTheDocument();
  });

  it('shared cards have no double-click menu', async () => {
    const { user } = setup();
    await user.click(within(nav()).getByRole('button', { name: /^Oliver Grant/ }));
    await user.dblClick(screen.getByRole('region', { name: 'Oliver Grant canvas' }));
    expect(screen.queryByRole('menu', { name: 'Add to canvas' })).not.toBeInTheDocument();
    expect(screen.queryByText('Double-click the canvas to add')).not.toBeInTheDocument();
  });

  it('the Care Minion chat answers questions', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    const chat = screen.getByRole('dialog', { name: 'Care Minion chat' });
    await user.type(within(chat).getByRole('textbox', { name: 'Message Cara' }), 'How is Charlotte?{Enter}');
    expect(await within(chat).findByText('Done')).toBeInTheDocument();
    expect(within(chat).getByText(/Troponin \(repeat\).*HbA1c/)).toBeInTheDocument();
  });

  it('Cara reads the episodes, drafts a touchpoint on the canvas, and adds it when you confirm', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    const chips = within(chat.getByRole('group', { name: 'Try asking' }));
    expect(chips.getByRole('button', { name: 'Book a follow-up for the chest pain admission' })).toBeInTheDocument();
    await user.click(chips.getByRole('button', { name: 'Call Charlotte about the HbA1c result' }));

    // She reads the person summary, then every episode at once: they all glow together.
    await waitFor(() => expect(screen.getByRole('region', { name: 'Person summary' })).toHaveClass('is-scanning'));
    expect(chat.getByRole('textbox', { name: 'Message Cara' })).toHaveAttribute('placeholder', 'Cara is working…');
    await waitFor(() => expect(eoc(/^Chest pain admission/)).toHaveClass('is-scanning'), SLOW);
    expect(eoc(/^Knee replacement/)).toHaveClass('is-scanning');
    expect(await chat.findByText('Type 2 diabetes: 1 needs review', {}, SLOW)).toBeInTheDocument();

    // The draft glows at the end of the episode's touchpoints, and waits in the chat.
    const draft = await chat.findByRole('listitem', { name: 'Draft touchpoint: Follow-up call' }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: 'Draft by Cara: Follow-up call' })).toHaveClass('is-ghost');
    expect(eoc(/^Type 2 diabetes/)).toHaveAttribute('aria-pressed', 'true');
    expect(within(draft).getByText('HbA1c result').tagName).toBe('MARK');
    expect(within(draft).getByText('Phone call · Tomorrow · 10:00 · Type 2 diabetes')).toBeInTheDocument();

    await user.click(within(draft).getByRole('button', { name: 'Add touchpoint' }));
    const added = screen.getByRole('button', { name: 'Phone call: Follow-up call. Open' });
    expect(added).toHaveClass('is-new');
    expect(screen.queryByRole('button', { name: /^Draft by Cara/ })).not.toBeInTheDocument();
    expect(within(eoc(/^Type 2 diabetes/)).getByText('5')).toBeInTheDocument();
    expect(within(draft).getByText('Added to Type 2 diabetes')).toBeInTheDocument();

    // Her steps fold into one line, and the chip she just did drops out.
    const steps = chat.getByRole('button', { name: 'Read Charlotte’s summary and 4 episodes · best fit Type 2 diabetes' });
    expect(chat.queryByText('Type 2 diabetes: 1 needs review')).not.toBeInTheDocument();
    await user.click(steps);
    expect(chat.getByText('Type 2 diabetes: 1 needs review')).toBeInTheDocument();
    expect(chat.queryByRole('button', { name: 'Call Charlotte about the HbA1c result' })).not.toBeInTheDocument();

    // It opens like any touchpoint.
    await user.click(within(draft).getByRole('button', { name: /^Open/ }));
    expect(screen.getByRole('region', { name: 'Follow-up call sections' })).toBeInTheDocument();
  }, 10000);

  it('Cara’s draft can be cancelled, and she will not add to a shared card', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    let chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Order a repeat kidney function test next week{Enter}');
    const draft = await chat.findByRole('listitem', { name: 'Draft touchpoint: Repeat Kidney function' }, { timeout: 5000 });
    expect(within(draft).getByText('Lab result · Next week · Hypertension')).toBeInTheDocument();
    await user.click(within(draft).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: /^Draft by Cara/ })).not.toBeInTheDocument();
    expect(chat.getByText('Okay, I didn’t add it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lab result: Repeat Kidney function. Open' })).not.toBeInTheDocument();

    await user.click(within(nav()).getByRole('button', { name: /^Oliver Grant/ }));
    chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Book a physio review{Enter}');
    expect(await chat.findByText(/is shared with you, so I can’t add to it/)).toBeInTheDocument();
  }, 10000);

  it('Cara opens a new episode of care: she checks the episodes, drafts one, and opens it when you confirm', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Open a new episode for her breathlessness, refer to respiratory{Enter}');
    await waitFor(() => expect(eoc(/^Chest pain admission/)).toHaveClass('is-scanning'), SLOW);
    expect(await chat.findByText('None covers breathlessness', {}, SLOW)).toBeInTheDocument();

    // The draft glows first in the episodes, and waits in the chat.
    const draft = await chat.findByRole('listitem', { name: 'Draft episode: Breathlessness' }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: 'Draft episode by Cara: Breathlessness' })).toHaveClass('is-ghost');
    expect(within(draft).getByText(/^Respiratory · Lead Dr/)).toBeInTheDocument();

    await user.click(within(draft).getByRole('button', { name: 'Open episode' }));
    expect(screen.queryByRole('button', { name: /^Draft episode by Cara/ })).not.toBeInTheDocument();
    const added = eoc(/^Breathlessness, active episode of care/);
    expect(added).toHaveClass('is-new');
    expect(added).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Appointment: First review. Open' })).toBeInTheDocument();
    expect(within(draft).getByText('Episode opened')).toBeInTheDocument();
  }, 10000);

  it('Cara opens beside a record and changes it from the chat: add, tick, status, rename and delete', async () => {
    const { user } = setup();
    await user.click(eoc(/^Chest pain admission/));
    await user.click(screen.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }));
    // Her chat opens on its own, on this record.
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    expect(chat.getByText(/I’m on Troponin \(repeat\) with you/)).toBeInTheDocument();
    expect(chat.getByRole('group', { name: 'Try asking' })).toBeInTheDocument();
    const ask = async (text: string, label: string) => {
      await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), `${text}{Enter}`);
      return chat.findByRole('listitem', { name: `Proposed change: ${label}` }, { timeout: 5000 });
    };

    // Add a note: the card glows while she drafts, and nothing changes until it's applied.
    let card = await ask('Add a note: daughter visiting at 3pm', 'Add to Notes');
    expect(screen.getByRole('region', { name: 'Notes' })).toHaveClass('is-cara');
    expect(within(screen.getByRole('region', { name: 'Notes' })).queryByText('Daughter visiting at 3pm')).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Notes' })).getByText('Daughter visiting at 3pm')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('Added to notes')).toBeInTheDocument();

    // Tick a follow-up.
    card = await ask('Tick off review the result', 'Tick off in Follow-ups');
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Follow-ups' })).getByRole('checkbox', { name: /Review the result/ })).toBeChecked();

    // Status and title change the touchpoint everywhere.
    card = await ask('Mark this as done', 'Change status');
    expect(within(card).getByText('Review')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Touchpoint' })).getByText('Done')).toBeInTheDocument();
    card = await ask('Rename it to Troponin at 12h', 'Rename');
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('dialog', { name: 'Troponin at 12h details' })).toBeInTheDocument();

    // Cancel leaves it as it was.
    card = await ask('Delete the attachment troponin report', 'Delete from Attachments');
    await user.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(screen.getByRole('region', { name: 'Attachments' })).getByText('Troponin (repeat) report.pdf')).toBeInTheDocument();

    // Deleting the touchpoint closes its layer.
    card = await ask('Delete this touchpoint', 'Delete touchpoint');
    await user.click(within(card).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Troponin at 12h\. Open$/ })).not.toBeInTheDocument();
  }, 20000);

  it('on an episode Cara books touchpoints there, and on a shared record she only reads', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Book a dietitian review next week{Enter}');
    const card = await chat.findByRole('listitem', { name: 'Proposed change: New touchpoint' }, { timeout: 5000 });
    await user.click(within(card).getByRole('button', { name: 'Apply' }));
    expect(within(screen.getByRole('region', { name: 'Touchpoints' })).getByRole('button', { name: /^Open .*review/i })).toBeInTheDocument();

    // Closed, Cara can be opened again from the layer's bar.
    await user.click(chat.getByRole('button', { name: 'Close chat' }));
    expect(screen.queryByRole('dialog', { name: 'Care Minion chat' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    expect(screen.getByRole('dialog', { name: 'Care Minion chat' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));

    await user.click(within(nav()).getByRole('button', { name: /^Oliver Grant/ }));
    await user.click(screen.getByRole('button', { name: 'Open Hip fracture rehab' }));
    const chat2 = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    expect(chat2.getByText(/shared with you, so I can read it but not change it/)).toBeInTheDocument();
    await user.type(chat2.getByRole('textbox', { name: 'Message Cara' }), 'Add a note: walked to the door{Enter}');
    expect(await chat2.findByText(/so I can’t change it/)).toBeInTheDocument();
  }, 15000);

  it('on the canvas, Cara changes the mobile number and age, and deletes an episode when you confirm', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    const ask = async (text: string, label: string) => {
      const before = chat.queryAllByRole('listitem', { name: `Proposed change: ${label}` }).length;
      await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), `${text}{Enter}`);
      // The newest card: an earlier one for the same change may still be in the chat.
      await waitFor(() => expect(chat.getAllByRole('listitem', { name: `Proposed change: ${label}` }).length).toBe(before + 1), { timeout: 5000 });
      return chat.getAllByRole('listitem', { name: `Proposed change: ${label}` })[before];
    };
    const card = () => within(screen.getByRole('article', { name: 'Charlotte Mitchell, patient' }));

    // Mobile: the summary glows while she drafts.
    let change = await ask('Change Charlotte’s mobile to 0499 123 456', 'Change mobile');
    expect(screen.getByRole('region', { name: 'Person summary' })).toHaveClass('is-scanning');
    expect(within(change).getByText('0412 555 019')).toBeInTheDocument();
    await user.click(within(change).getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('button', { name: /^Contact: 0499 123 456/ })).toBeInTheDocument();

    // Age: the year of birth follows.
    change = await ask('Change her age to 55', 'Change age');
    expect(within(change).getByText(/55 years · born 12 Mar 1971/)).toBeInTheDocument();
    await user.click(within(change).getByRole('button', { name: 'Apply' }));
    expect(card().getByText('55 years · Female')).toBeInTheDocument();

    // Deleting an episode asks with a red button; Cancel keeps it.
    change = await ask('Delete the hypertension episode', 'Delete episode of care');
    expect(eoc(/^Hypertension/)).toHaveClass('is-scanning');
    await user.click(within(change).getByRole('button', { name: 'Cancel' }));
    expect(eoc(/^Hypertension/)).toBeInTheDocument();
    change = await ask('Delete the hypertension episode', 'Delete episode of care');
    await user.click(within(change).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('button', { name: /^Hypertension/ })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Hypertension deleted');
  }, 20000);

  it('on an open episode, “delete this episode” deletes it and closes its layer', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Open Type 2 diabetes' }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.type(chat.getByRole('textbox', { name: 'Message Cara' }), 'Delete this episode{Enter}');
    const change = await chat.findByRole('listitem', { name: 'Proposed change: Delete episode of care' }, { timeout: 5000 });
    expect(within(change).getByText('Type 2 diabetes')).toBeInTheDocument();
    await user.click(within(change).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('dialog', { name: /details$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Type 2 diabetes/ })).not.toBeInTheDocument();
  }, 10000);

  it('Cara can be stopped mid-flow, and nothing is added', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Cara, Care Minion/ }));
    const chat = within(screen.getByRole('dialog', { name: 'Care Minion chat' }));
    await user.click(chat.getByRole('button', { name: 'Call Charlotte about the HbA1c result' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Person summary' })).toHaveClass('is-scanning'));
    await user.click(chat.getByRole('button', { name: 'Stop' }));
    expect(chat.getByText('Stopped. I didn’t add anything.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Person summary' })).not.toHaveClass('is-scanning');
    expect(chat.getByRole('button', { name: 'Send' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 1500));
    expect(chat.queryByRole('listitem', { name: /^Draft touchpoint/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Draft by Cara/ })).not.toBeInTheDocument();
  });

  it('the red light closes the window', async () => {
    const { user, onClose } = setup();
    await user.click(screen.getByRole('button', { name: 'Close Patients' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('the green light enters and exits full screen', async () => {
    const onMaximize = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<PatientsApp dragHandlers={{}} onClose={() => {}} onMaximize={onMaximize} initialView="map" />);
    await user.click(screen.getByRole('button', { name: 'Enter full screen' }));
    expect(onMaximize).toHaveBeenCalledTimes(1);
    rerender(<PatientsApp dragHandlers={{}} onClose={() => {}} maximized onMaximize={onMaximize} initialView="map" />);
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toHaveAttribute('aria-pressed', 'true');
  });
});
