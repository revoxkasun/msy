import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Role } from '../../os/roles';
import { PatientsApp } from './PatientsApp';

function setup(role: Role) {
  const user = userEvent.setup();
  render(<PatientsApp dragHandlers={{}} onClose={() => {}} role={role} initialView="map" />);
  const canvas = screen.getByRole('region', { name: 'Charlotte Mitchell canvas' });
  const summary = within(screen.getByRole('region', { name: 'Person summary' }));
  return { user, canvas, summary };
}

describe('Patients by role', () => {
  it('a doctor sees care, scripts and results, but no bills', async () => {
    const { user, canvas, summary } = setup('doctor');
    expect(summary.queryByRole('button', { name: /^Billing:/ })).not.toBeInTheDocument();
    expect(summary.getByRole('button', { name: /^Scripts & results:/ })).toBeInTheDocument();
    expect(within(canvas).getAllByRole('button', { name: /Show touchpoints$/ })).toHaveLength(4);
    expect(screen.getByRole('button', { name: /Cara, Care Minion/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    expect(screen.queryByRole('region', { name: 'Summary & billing' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Scripts' })).toBeInTheDocument();
  });

  it('a nurse sees scripts but cannot add them', async () => {
    const { user } = setup('nurse');
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    expect(screen.getByRole('region', { name: 'Scripts' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to Scripts' })).not.toBeInTheDocument();
  });

  it('a secretary books and bills, without clinical detail', async () => {
    const { user, canvas, summary } = setup('secretary');
    const card = within(within(canvas).getByRole('article', { name: 'Charlotte Mitchell, patient' }));
    expect(card.queryByText('Penicillin')).not.toBeInTheDocument();
    expect(card.queryByText('Troponin rising')).not.toBeInTheDocument();
    expect(summary.getByRole('button', { name: /^Billing:/ })).toBeInTheDocument();
    expect(summary.queryByRole('button', { name: /^Scripts & results:/ })).not.toBeInTheDocument();
    expect(within(canvas).getAllByRole('button', { name: /Show touchpoints$/ })).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    expect(screen.queryByRole('region', { name: 'Scripts' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Results' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summary & billing' })).toBeInTheDocument();
  });

  it('an accountant sees billing, covers and contact only: no episodes and no Cara', async () => {
    const { user, canvas, summary } = setup('accountant');
    expect(within(canvas).queryByRole('button', { name: /Show touchpoints$/ })).not.toBeInTheDocument();
    expect(within(canvas).queryByText('No episodes of care yet')).not.toBeInTheDocument();
    expect(within(canvas).getByText('$1,660 outstanding')).toBeInTheDocument();
    expect(summary.getAllByRole('button', { name: /: .*\. Open$/ }).map((b) => b.getAttribute('aria-label')!.split(':')[0])).toEqual(['Contact', 'Billing', 'Covers', 'Contacts & addresses']);
    expect(screen.queryByRole('button', { name: /Cara, Care Minion/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Full record' }));
    expect(screen.queryByRole('region', { name: 'Episodes of care' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Covers' })).toBeInTheDocument();
  });
});
