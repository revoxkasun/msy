import { describe, expect, it } from 'vitest';
import { seedPatients } from './data';
import { eocDoc, patientDoc, tpDoc, type RecordRef } from './records';
import { applyEdit, planEdit, type Proposal } from './recordEdits';

const p = seedPatients()[0];
const chest = p.eocs.find((e) => e.title.startsWith('Chest'))!;
const trop = chest.touchpoints.find((t) => t.title.startsWith('Troponin (repeat)'))!;
const diabetes = p.eocs.find((e) => e.title === 'Type 2 diabetes')!;
const tpCtx = { patient: p, record: { kind: 'tp', eocId: chest.id, tpId: trop.id } as RecordRef, doc: tpDoc(p, chest, trop), prescribe: true };
const eocCtx = { patient: p, record: { kind: 'eoc', eocId: diabetes.id } as RecordRef, doc: eocDoc(p, diabetes), prescribe: false };
const meCtx = { patient: p, record: { kind: 'patient' } as RecordRef, doc: patientDoc(p), prescribe: true };
const plan = (text: string, ctx: typeof tpCtx) => planEdit(text, ctx) as Proposal;

describe('Cara on a record', () => {
  it('reads changes to a touchpoint', () => {
    expect(plan('Rename it to Troponin at 12h', tpCtx)).toMatchObject({ edit: { op: 'rename', value: 'Troponin at 12h' }, before: 'Troponin (repeat)' });
    expect(plan('Mark this as done', tpCtx)).toMatchObject({ edit: { op: 'status', value: 'done' }, before: 'Review', after: 'Done' });
    expect(plan('Move it to Friday 10:00', tpCtx)).toMatchObject({ edit: { op: 'when', value: 'Friday 10:00' } });
    expect(plan('Change the detail to repeat sent to lab', tpCtx)).toMatchObject({ edit: { op: 'detail', value: 'Repeat sent to lab' } });
    expect(plan('Add a follow-up: repeat in 2 weeks', tpCtx)).toMatchObject({ section: 'actions', after: 'Repeat in 2 weeks' });
    expect(plan('Tick off review the result', tpCtx)).toMatchObject({ edit: { op: 'tick', done: true }, before: 'Review the result' });
    expect(plan('Delete the attachment troponin report', tpCtx)).toMatchObject({ edit: { op: 'remove', section: 'files' }, danger: true });
    expect(plan('Delete this touchpoint', tpCtx)).toMatchObject({ edit: { op: 'deleteTp' } });
  });

  it('on an episode, books touchpoints and closes it; scripts need a doctor', () => {
    expect(plan('Book a dietitian review next week', eocCtx)).toMatchObject({ edit: { op: 'addTp' }, section: 'touchpoints' });
    expect(plan('Close this episode', eocCtx)).toMatchObject({ edit: { op: 'status', value: 'closed' } });
    expect(planEdit('Add medication Gliclazide 30 mg', eocCtx)).toEqual({ error: expect.stringMatching(/Only a doctor/) });
  });

  it('on the person, changes contact details', () => {
    expect(plan('Change phone to 0412 000 111', meCtx)).toMatchObject({ edit: { op: 'contact', field: 'phone', value: '0412 000 111' }, section: 'contact' });
    const fx = applyEdit(plan('Change phone to 0412 000 111', meCtx), meCtx);
    expect(fx.patient!(p).profile!.phone).toBe('0412 000 111');
  });

  it('answers questions and asks when unsure', () => {
    expect(planEdit('What needs me here?', tpCtx)).toBeNull();
    expect(planEdit('Delete the unicorn', tpCtx)).toEqual({ error: expect.stringMatching(/couldn’t find/) });
  });
});

describe('Cara on contact details', () => {
  it('reads preferences, reminders, interpreter and needs', () => {
    expect(plan('Turn off SMS reminders', meCtx)).toMatchObject({ edit: { field: 'reminders', value: 'Off' }, before: 'On' });
    expect(plan('Prefers a phone call', meCtx)).toMatchObject({ edit: { field: 'preferred', value: 'Phone' }, before: 'SMS' });
    expect(plan('Needs a Mandarin interpreter', meCtx)).toMatchObject({ edit: { field: 'interpreter', value: 'Mandarin' }, after: 'Mandarin' });
    expect(plan('Change best time to before 10am', meCtx)).toMatchObject({ edit: { field: 'bestTime', value: 'Before 10am' } });
    expect(plan('Change email to Charlotte.M@Example.com', meCtx)).toMatchObject({ edit: { field: 'email', value: 'charlotte.m@example.com' } });
    const fx = applyEdit(plan('Turn off SMS reminders', meCtx), meCtx);
    expect(fx.patient!(p).profile!.reminders).toBe(false);
  });
});

describe('Cara on the patient: mobile, age and episodes', () => {
  it('changes the mobile, age and date of birth, and deletes an episode', () => {
    expect(plan('Update mobile number to 0499-123-456', meCtx)).toMatchObject({ edit: { op: 'contact', field: 'phone', value: '0499 123 456' }, label: 'Change mobile' });
    expect(planEdit('Change mobile to 123', meCtx)).toEqual({ error: expect.stringMatching(/too short/) });
    const age = plan('Change age to 55', meCtx);
    expect(age.edit).toMatchObject({ op: 'age', age: 55 });
    expect(applyEdit(age, meCtx).patient!(p)).toMatchObject({ age: 55 });
    expect(plan('Change date of birth to 3 Apr 1970', meCtx).edit).toMatchObject({ op: 'age', dob: '3 Apr 1970' });
    expect(plan('Delete the hypertension episode', meCtx)).toMatchObject({ edit: { op: 'deleteEoc' }, before: 'Hypertension', danger: true });
    expect(plan('Delete this episode', eocCtx)).toMatchObject({ edit: { op: 'deleteEoc', eocId: diabetes.id } });
    expect(applyEdit(plan('Delete this episode', eocCtx), eocCtx)).toMatchObject({ close: true });
  });
});
