import { seedPatients } from './data';
import { draftTouchpoint, pickEoc, pickKind, suggestions, wantsTouchpoint } from './minion';

const amara = seedPatients()[0];

describe('Cara’s rules', () => {
  it('tells a request from a question', () => {
    expect(wantsTouchpoint('Book a follow-up for the chest pain')).toBe(true);
    expect(wantsTouchpoint('Call Charlotte about her sugar')).toBe(true);
    expect(wantsTouchpoint('What needs me today?')).toBe(false);
    expect(wantsTouchpoint('How is Charlotte?')).toBe(false);
  });

  it('picks the episode a request is about', () => {
    expect(pickEoc(amara, 'ring her about the troponin')?.id).toBe('chest-pain');
    expect(pickEoc(amara, 'check her blood pressure')?.id).toBe('hypertension');
    expect(pickEoc(amara, 'order a repeat hba1c')?.id).toBe('diabetes');
    // Nothing matches: the first episode that needs you.
    expect(pickEoc(amara, 'book something')?.id).toBe('chest-pain');
  });

  it('picks the kind and drafts the touchpoint', () => {
    expect(pickKind('send her a message')).toBe('message');
    expect(pickKind('book an echo')).toBe('imaging');
    expect(pickKind('check her blood pressure in clinic')).toBe('visit');
    const eoc = amara.eocs.find((e) => e.id === 'diabetes')!;
    const tp = draftTouchpoint(amara, eoc, 'repeat the HbA1c in 3 weeks');
    expect(tp).toMatchObject({ kind: 'lab', title: 'Repeat HbA1c', when: 'In 3 weeks', status: 'scheduled' });
  });

  it('suggests requests from the patient’s own episodes', () => {
    expect(suggestions(amara)).toEqual([
      'Book a follow-up for the chest pain admission',
      'Call Charlotte about the HbA1c result',
      'Order a repeat Kidney function test',
      'What needs me today?',
    ]);
  });
});
