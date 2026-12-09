/**
 * Patients app data. Every patient here is fictional demo data.
 *
 * A patient is shown on a canvas: the expanded patient card, linked to each
 * Episode of Care (EOC), and the selected EOC linked to its touchpoints.
 */

export type TagColor = 'red' | 'green' | 'blue' | 'amber';
export interface Tag {
  name: string;
  color: TagColor;
}

export const TAGS = {
  cardiac: { name: 'Cardiac', color: 'red' },
  diabetes: { name: 'Diabetes', color: 'green' },
  postOp: { name: 'Post-op', color: 'blue' },
  respiratory: { name: 'Respiratory', color: 'amber' },
} satisfies Record<string, Tag>;

export interface Person {
  id: string;
  name: string;
  short: string;
  role: string;
  avatar: string;
}

const av = (hash: string) => `assets/avatar-${hash}.png`;

export const PEOPLE = {
  nadia: { id: 'nadia', name: 'Dr Sarah Bennett', short: 'Dr Bennett', role: 'Cardiologist', avatar: av('72b33') },
  kofi: { id: 'kofi', name: 'Josh Taylor', short: 'Josh T.', role: 'Charge nurse', avatar: av('a156c') },
  lena: { id: 'lena', name: 'Chloe Harris', short: 'Chloe H.', role: 'Pharmacist', avatar: av('d8211') },
  arjun: { id: 'arjun', name: 'Dr Tom Fletcher', short: 'Dr Fletcher', role: 'Endocrinologist', avatar: av('5397d') },
  sofia: { id: 'sofia', name: 'Ruby Campbell', short: 'Ruby C.', role: 'Physiotherapist', avatar: av('38800') },
  james: { id: 'james', name: 'Dr James Murray', short: 'Dr Murray', role: 'Respiratory physician', avatar: av('75f92') },
} satisfies Record<string, Person>;

const { nadia, kofi, lena, arjun, sofia, james } = PEOPLE;

/** What an Episode of Care is about. Drives its icon and colour. */
export type Specialty = 'cardiology' | 'endocrinology' | 'orthopaedics' | 'respiratory' | 'acute';

export type TouchpointKind = 'lab' | 'visit' | 'medication' | 'call' | 'message' | 'imaging' | 'procedure';

export interface Touchpoint {
  id: string;
  kind: TouchpointKind;
  title: string;
  /** One line; ==text== is highlighted. */
  detail: string;
  status: 'done' | 'scheduled' | 'review';
  /** e.g. "12 Nov · 09:40" */
  when: string;
  by: Person;
}

export interface EOC {
  id: string;
  title: string;
  specialty: Specialty;
  lead: Person;
  status: 'active' | 'closed';
  /** One line; ==text== is highlighted. */
  summary: string;
  since: string;
  touchpoints: Touchpoint[];
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  sex: 'Female' | 'Male';
  mrn: string;
  /** Ward / bed or clinic. */
  location: string;
  status: 'admitted' | 'outpatient' | 'discharged';
  allergies: string[];
  /** Short clinical summary; ==text== is highlighted. */
  summary: string;
  tags: Tag[];
  pinned: boolean;
  owner: 'me' | Person;
  careTeam: Person[];
  eocs: EOC[];
  /** Contact, cover, billing and notes: the person beyond their episodes. */
  profile: Profile;
  createdAt: number;
}

export interface Contact {
  name: string;
  relation: string;
  phone: string;
  /** Next of kin. */
  kin?: boolean;
}

export interface Cover {
  name: string;
  number: string;
  expires: string;
  active: boolean;
}

export interface Invoice {
  title: string;
  amount: number;
  date: string;
  status: 'paid' | 'due' | 'overdue';
}

export interface Note {
  title: string;
  detail: string;
  date: string;
  by: Person;
}

export interface Profile {
  dob: string;
  phone: string;
  email: string;
  address: string;
  /** A postal address, when it differs. */
  postal?: string;
  language: string;
  gp: string;
  /** How they'd like to be reached, and when. */
  preferred?: 'Phone' | 'SMS' | 'Email';
  bestTime?: string;
  /** An interpreter's language, when one is needed. */
  interpreter?: string;
  /** Hearing, sight, memory or other needs when talking with them. */
  needs?: string;
  /** Appointment reminders by SMS: consented or not. */
  reminders?: boolean;
  contacts: Contact[];
  covers: Cover[];
  invoices: Invoice[];
  notes: Note[];
}

export const emptyProfile = (): Profile => ({ dob: '', phone: '', email: '', address: '', language: 'English', gp: '', contacts: [], covers: [], invoices: [], notes: [] });

export const money = (n: number) => `$${n.toLocaleString('en-AU')}`;

export const SPECIALTY_LABEL: Record<Specialty, string> = {
  cardiology: 'Cardiology',
  endocrinology: 'Endocrinology',
  orthopaedics: 'Orthopaedics',
  respiratory: 'Respiratory',
  acute: 'Acute medicine',
};

/** Touchpoints that need someone to act. */
export const needsYou = (e: EOC) => e.touchpoints.filter((t) => t.status === 'review').length;
export const patientNeedsYou = (p: Patient) => p.eocs.reduce((n, e) => n + needsYou(e), 0);
export const touchpointCount = (p: Patient) => p.eocs.reduce((n, e) => n + e.touchpoints.length, 0);

/* ---------------- demo episodes ---------------- */

let tid = 0;
const tp = (kind: TouchpointKind, title: string, detail: string, status: Touchpoint['status'], when: string, by: Person): Touchpoint => ({
  id: `t${++tid}`,
  kind,
  title,
  detail,
  status,
  when,
  by,
});

const chestPain = (): EOC => ({
  id: 'chest-pain',
  title: 'Chest pain admission',
  specialty: 'acute',
  lead: nadia,
  status: 'active',
  summary: 'Admitted with chest pain; ==troponin rising==, ECG unchanged',
  since: '1 Dec',
  touchpoints: [
    tp('lab', 'Troponin (repeat)', '==38 ng/L==, up from 22 ng/L at 6h', 'review', 'Today · 08:10', kofi),
    tp('imaging', 'Chest X-ray', 'No acute changes, heart size normal', 'done', '1 Dec · 22:30', nadia),
    tp('procedure', 'Echocardiogram', 'Booked to check left ventricle function', 'scheduled', 'Tomorrow · 10:00', nadia),
  ],
});

const diabetes = (): EOC => ({
  id: 'diabetes',
  title: 'Type 2 diabetes',
  specialty: 'endocrinology',
  lead: arjun,
  status: 'active',
  summary: '==HbA1c 8.1%==, above the 7% target; titrating Metformin',
  since: 'Mar 2024',
  touchpoints: [
    tp('lab', 'HbA1c', '==8.1%==, up from 7.6% in August', 'review', '28 Nov · 09:40', arjun),
    tp('medication', 'Metformin increased', '500 mg → 1 g twice daily', 'done', '28 Nov · 11:15', lena),
    tp('visit', 'Diabetes clinic review', 'Check tolerance of the new dose', 'scheduled', '12 Dec · 14:30', arjun),
    tp('message', 'Diet plan shared', 'Low-GI meal plan sent to the patient app', 'done', '29 Nov · 16:05', kofi),
  ],
});

const hypertension = (): EOC => ({
  id: 'hypertension',
  title: 'Hypertension',
  specialty: 'cardiology',
  lead: nadia,
  status: 'active',
  summary: 'Home readings average 132/84 on Lisinopril',
  since: 'Jun 2022',
  touchpoints: [
    tp('call', 'Phone follow-up', 'Reports no dizziness on Lisinopril', 'done', '20 Nov · 10:20', kofi),
    tp('lab', 'Kidney function', 'eGFR 74, potassium normal', 'done', '15 Nov · 08:55', nadia),
    tp('visit', 'Annual review', 'BP and medication review', 'scheduled', 'Jan 2027', nadia),
  ],
});

const knee = (): EOC => ({
  id: 'knee',
  title: 'Knee replacement',
  specialty: 'orthopaedics',
  lead: sofia,
  status: 'closed',
  summary: 'Right total knee replacement; full recovery',
  since: 'Feb 2025',
  touchpoints: [
    tp('procedure', 'Right knee replacement', 'Uncomplicated, discharged on day 3', 'done', '14 Feb 2025', sofia),
    tp('visit', 'Physio, 6 weeks', 'Flexion 110°, walking unaided', 'done', '28 Mar 2025', sofia),
  ],
});

const copd = (): EOC => ({
  id: 'copd',
  title: 'COPD exacerbation',
  specialty: 'respiratory',
  lead: james,
  status: 'active',
  summary: 'On 2 L oxygen; ==SpO₂ dipped to 88%== overnight',
  since: '29 Nov',
  touchpoints: [
    tp('lab', 'Blood gas', '==pCO₂ 6.9 kPa==, mildly raised', 'review', 'Today · 06:30', james),
    tp('medication', 'Prednisolone started', '30 mg once daily for 5 days', 'done', '29 Nov · 18:00', lena),
    tp('imaging', 'Chest X-ray', 'Hyperinflation, no consolidation', 'done', '29 Nov · 15:10', james),
  ],
});

const hipRehab = (): EOC => ({
  id: 'hip-rehab',
  title: 'Hip fracture rehab',
  specialty: 'orthopaedics',
  lead: sofia,
  status: 'active',
  summary: 'Day 4 after surgery; walking with a frame',
  since: '28 Nov',
  touchpoints: [
    tp('procedure', 'Hip hemiarthroplasty', 'Left side, no complications', 'done', '28 Nov · 13:00', sofia),
    tp('visit', 'Physio session', '20 m with a frame, pain 3/10', 'done', 'Today · 09:15', sofia),
    tp('lab', 'Haemoglobin', '==98 g/L==, down from 121 before surgery', 'review', 'Today · 07:45', kofi),
  ],
});

/* ---------------- patients ---------------- */

/* ---------------- profiles ---------------- */

const medicare = (number: string, expires: string): Cover => ({ name: 'Medicare', number, expires, active: true });

const PROFILES: Record<string, Profile> = {
  amara: {
    dob: '12 Mar 1972',
    phone: '0412 555 019',
    email: 'charlotte.mitchell@example.com',
    address: '14 Banksia Street, Glebe NSW 2037',
    postal: 'PO Box 418, Glebe NSW 2037',
    language: 'English',
    gp: 'Dr Helen Marsh, Glebe Family Practice',
    preferred: 'SMS',
    bestTime: 'After 4pm',
    reminders: true,
    contacts: [
      { name: 'Emily Mitchell', relation: 'Daughter', phone: '0413 222 870', kin: true },
      { name: 'Mark Mitchell', relation: 'Husband', phone: '0400 118 342' },
    ],
    covers: [medicare('2948 61027 1', '06/2029'), { name: 'Harbour Health Gold', number: 'HH 77 410 932', expires: '12/2027', active: true }],
    invoices: [
      { title: 'Ward admission, 1 Dec', amount: 1240, date: '2 Dec', status: 'due' },
      { title: 'Echocardiogram', amount: 420, date: '3 Dec', status: 'due' },
      { title: 'Diabetes clinic', amount: 180, date: '28 Nov', status: 'paid' },
      { title: 'Knee physio, 6 sessions', amount: 540, date: 'Mar 2025', status: 'paid' },
    ],
    notes: [
      { title: 'Prefers her daughter at reviews', detail: 'Emily helps with medication at home', date: '2 Dec', by: nadia },
      { title: 'Worried about the hospital bill', detail: 'Offered a payment plan; follow up with billing', date: '1 Dec', by: kofi },
      { title: 'Vegetarian', detail: 'Let the kitchen know on admission', date: '1 Dec', by: lena },
    ],
  },
  ravi: {
    dob: '4 Jul 1959',
    phone: '0421 330 784',
    email: 'ravi.j@example.com',
    address: '7/22 Station Road, Auburn NSW 2144',
    language: 'English, Tamil',
    gp: 'Dr Anil Varma, Auburn Medical Centre',
    preferred: 'Phone',
    bestTime: 'Mornings',
    needs: 'Gets breathless on long calls: keep them short',
    reminders: true,
    contacts: [{ name: 'Karen Thompson', relation: 'Wife', phone: '0421 330 785', kin: true }],
    covers: [medicare('3106 27741 2', '09/2028'), { name: 'Pensioner concession', number: '412 337 109K', expires: '03/2027', active: true }],
    invoices: [
      { title: 'Home oxygen hire', amount: 85, date: '1 Dec', status: 'overdue' },
      { title: 'Respiratory clinic', amount: 0, date: 'Oct', status: 'paid' },
    ],
    notes: [{ title: 'Ex-smoker, quit 2019', detail: 'Restarted during the flare; referred to Quitline', date: '30 Nov', by: james }],
  },
  grace: {
    dob: '21 Jan 1945',
    phone: '02 9555 4410',
    email: 'grace.holloway@example.com',
    address: 'Room 12, Wattle Grove Aged Care, Ryde NSW 2112',
    language: 'English',
    gp: 'Dr Peter Lam, Ryde Medical',
    preferred: 'Phone',
    bestTime: 'Through the nursing desk',
    needs: 'Hard of hearing: left ear better, speak slowly and face her',
    reminders: false,
    contacts: [
      { name: 'Michael Holloway', relation: 'Son', phone: '0418 702 551', kin: true },
      { name: 'Wattle Grove nursing desk', relation: 'Aged care', phone: '02 9555 4400' },
    ],
    covers: [medicare('2290 41186 1', '11/2028'), { name: 'DVA Gold Card', number: 'NX 204718', expires: 'No expiry', active: true }],
    invoices: [{ title: 'Hip surgery', amount: 0, date: '28 Nov', status: 'paid' }],
    notes: [{ title: 'Hard of hearing', detail: 'Left ear better; speak slowly and face her', date: '28 Nov', by: sofia }],
  },
};

/** Patients without a written profile get a plain one. */
function profileFor(id: string, name: string): Profile {
  if (PROFILES[id]) return PROFILES[id];
  const first = name.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const n = id.length * 7 + id.charCodeAt(0);
  return {
    ...emptyProfile(),
    dob: `${(n % 27) + 1} ${['Feb', 'May', 'Aug', 'Oct', 'Dec'][n % 5]} ${1955 + (n % 30)}`,
    phone: `04${n % 10}${n % 7} ${100 + (n % 900)} ${200 + ((n * 7) % 700)}`,
    email: `${first}@example.com`,
    address: `${(n % 90) + 2} Harbour Street, Sydney NSW 2000`,
    gp: 'Dr Helen Marsh, Glebe Family Practice',
    covers: [medicare(`2${n % 1000} ${40000 + n * 11} 1`, '08/2029')],
    invoices: [{ title: 'Clinic review', amount: 160, date: 'Nov', status: 'paid' }],
  };
}

function patient(p: Omit<Patient, 'pinned' | 'owner' | 'createdAt' | 'careTeam' | 'profile'> & Partial<Patient>, i: number): Patient {
  return { pinned: false, owner: 'me', careTeam: [nadia, kofi, lena], createdAt: i, profile: profileFor(p.id, p.name), ...p };
}

export function seedPatients(): Patient[] {
  return [
    patient(
      {
        id: 'amara',
        name: 'Charlotte Mitchell',
        age: 54,
        sex: 'Female',
        mrn: '204 881 7735',
        location: 'Ward 4B · Bed 12',
        status: 'admitted',
        allergies: ['Penicillin'],
        summary: 'Admitted with chest pain. ==Troponin rising==; ==penicillin allergy==. Diabetes and blood pressure under review.',
        tags: [TAGS.cardiac, TAGS.diabetes],
        pinned: true,
        careTeam: [nadia, kofi, lena, arjun, sofia, james],
        eocs: [chestPain(), diabetes(), hypertension(), knee()],
      },
      1,
    ),
    patient(
      {
        id: 'ravi',
        name: 'Jack Thompson',
        age: 67,
        sex: 'Male',
        mrn: '318 204 9921',
        location: 'Ward 2A · Bed 3',
        status: 'admitted',
        allergies: [],
        summary: 'COPD flare on oxygen. ==Overnight desaturation== to review on the ward round.',
        tags: [TAGS.respiratory],
        pinned: true,
        careTeam: [james, kofi],
        eocs: [copd(), hypertension()],
      },
      2,
    ),
    patient(
      {
        id: 'grace',
        name: 'Grace Holloway',
        age: 81,
        sex: 'Female',
        mrn: '117 650 3308',
        location: 'Ward 6 · Bed 8',
        status: 'admitted',
        allergies: ['Codeine'],
        summary: 'Recovering after a hip fracture. ==Haemoglobin dropped== after surgery.',
        tags: [TAGS.postOp],
        careTeam: [sofia, kofi],
        eocs: [hipRehab()],
      },
      3,
    ),
    patient(
      { id: 'tomas', name: 'Lachlan Walsh', age: 59, sex: 'Male', mrn: '402 118 5560', location: 'Cardiology clinic', status: 'outpatient', allergies: [], summary: 'Stable blood pressure on treatment.', tags: [TAGS.cardiac, TAGS.respiratory], eocs: [hypertension()] },
      4,
    ),
    patient(
      { id: 'hana', name: 'Matilda Ryan', age: 46, sex: 'Female', mrn: '511 090 2247', location: 'Diabetes clinic', status: 'outpatient', allergies: [], summary: '==HbA1c above target==; dose recently increased.', tags: [TAGS.diabetes], careTeam: [arjun, lena], eocs: [diabetes()] },
      5,
    ),
    patient({ id: 'elijah', name: 'Elijah Brown', age: 72, sex: 'Male', mrn: '233 771 0094', location: 'Discharged', status: 'discharged', allergies: [], summary: 'Fully recovered after knee surgery.', tags: [], eocs: [knee()] }, 6),
    patient(
      { id: 'oliver', name: 'Oliver Grant', age: 38, sex: 'Male', mrn: '650 312 7781', location: 'Ward 1 · Bed 5', status: 'admitted', allergies: [], summary: 'Post-op recovery, observations stable.', tags: [TAGS.postOp], owner: nadia, pinned: true, eocs: [hipRehab()] },
      7,
    ),
    patient(
      { id: 'ines', name: 'Sienna Kelly', age: 63, sex: 'Female', mrn: '709 446 1182', location: 'Respiratory clinic', status: 'outpatient', allergies: ['Latex'], summary: 'Follow-up after a COPD flare.', tags: [TAGS.respiratory], owner: arjun, eocs: [copd()] },
      8,
    ),
  ];
}

export const isMine = (p: Patient) => p.owner === 'me';

/* ---------------- time ---------------- */

export function refreshedLabel(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'Refreshed just now';
  const m = Math.round(s / 60);
  if (m < 60) return `Refreshed ${m}m ago`;
  return `Refreshed ${Math.round(m / 60)}h ago`;
}
