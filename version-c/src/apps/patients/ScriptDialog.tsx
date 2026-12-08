/**
 * Add a script: everything a prescription needs, in a dialog over the window.
 * All medicines and people are fictional demo data, not clinical guidance.
 */
import { useState } from 'react';
import type { Patient } from './data';
import { IconAlertCircle } from './icons';
import { Modal } from './Modal';
import type { ListItem, Tone } from './records';

const FORMS = ['Tablet', 'Capsule', 'Oral liquid', 'Injection', 'Inhaler', 'Patch', 'Cream', 'Drops'];
const ROUTES = ['Oral', 'Subcutaneous', 'Intravenous', 'Intramuscular', 'Inhaled', 'Topical', 'Sublingual'];
const FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Four times daily', 'In the morning', 'At night', 'Weekly'];
const DURATIONS = ['Ongoing', '3 days', '5 days', '7 days', '14 days', '1 month', '3 months'];
/** Common medicines, to suggest as you type. */
const COMMON = ['Amoxicillin', 'Aspirin', 'Atorvastatin', 'Enoxaparin', 'Furosemide', 'Gliclazide', 'Insulin glargine', 'Lisinopril', 'Metformin', 'Metoprolol', 'Omeprazole', 'Paracetamol', 'Prednisolone', 'Salbutamol', 'Tiotropium'];
/** Medicines that belong to an allergy's group. */
const ALLERGY_GROUP: Record<string, string[]> = {
  penicillin: ['penicillin', 'amoxicillin', 'flucloxacillin', 'ampicillin', 'augmentin', 'piperacillin'],
  sulfa: ['sulfamethoxazole', 'trimethoprim', 'bactrim'],
  aspirin: ['aspirin', 'ibuprofen', 'naproxen', 'diclofenac'],
};

/** The allergy a medicine may trigger for this patient, if any. */
export function allergyFor(patient: Patient, medicine: string) {
  const m = medicine.trim().toLowerCase();
  if (m.length < 3) return null;
  return patient.allergies.find((a) => {
    const key = a.toLowerCase();
    return (ALLERGY_GROUP[key] ?? [key]).some((x) => m.includes(x) || x.startsWith(m));
  }) ?? null;
}

const label = (d: string) => (d ? new Date(`${d}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Today');
const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function ScriptDialog({ patient, onAdd, onClose, eocId }: { patient: Patient; onAdd: (item: Omit<ListItem, 'id'>) => void; onClose: () => void; eocId?: string }) {
  const [v, setV] = useState({
    medicine: '',
    strength: '',
    form: 'Tablet',
    dose: '1 tablet',
    route: 'Oral',
    frequency: 'Once daily',
    prn: false,
    maxDaily: '',
    start: isoToday(),
    duration: 'Ongoing',
    quantity: '',
    repeats: '0',
    eoc: eocId ?? patient.eocs.find((e) => e.status === 'active')?.id ?? '',
    prescriber: patient.careTeam[0]?.id ?? '',
    instructions: '',
  });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((x) => ({ ...x, [k]: value }));
  const allergy = allergyFor(patient, v.medicine);
  const [allergyOk, setAllergyOk] = useState(false);
  const missing = { medicine: !v.medicine.trim(), dose: !v.dose.trim() };
  const ready = !missing.medicine && !missing.dose && (!allergy || allergyOk);
  const prescriber = patient.careTeam.find((p) => p.id === v.prescriber);
  const eoc = patient.eocs.find((e) => e.id === v.eoc);

  const submit = () => {
    setTried(true);
    if (!ready) return;
    const timing = v.prn ? `as needed${v.maxDaily ? `, max ${v.maxDaily} a day` : ''}` : v.frequency.toLowerCase();
    const detail = [
      `${v.dose.trim()} ${timing}, ${v.route.toLowerCase()}`,
      v.duration !== 'Ongoing' && `for ${v.duration}`,
      v.quantity && `Qty ${v.quantity}`,
      Number(v.repeats) > 0 && `${v.repeats} repeat${v.repeats === '1' ? '' : 's'}`,
      prescriber && prescriber.short,
    ]
      .filter(Boolean)
      .join(' · ');
    const tag: [string, Tone] = v.duration === 'Ongoing' ? ['Active', 'green'] : ['Course', 'amber'];
    onAdd({
      title: [v.medicine.trim(), v.strength.trim()].filter(Boolean).join(' '),
      detail: v.instructions.trim() ? `${detail} · ${v.instructions.trim()}` : detail,
      date: label(v.start),
      tag: tag[0],
      tone: tag[1],
    });
  };

  return (
    <Modal title="Add a script" onClose={onClose} portal className="pt-modal--wide">
      <form
        className="pt-script"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="pt-modal__body pt-script__body">
          <p className="pt-modal__lead">
            For {patient.name}
            {patient.allergies.length > 0 && <> · Allergies: {patient.allergies.join(', ')}</>}
          </p>

          <fieldset className="pt-script__group">
            <legend className="pt-script__legend">Medicine</legend>
            <label className="pt-field pt-script__span2">
              <span className="pt-field__label">Medicine name *</span>
              <input
                className={`pt-input${tried && missing.medicine ? ' is-invalid' : ''}`}
                list="pt-script-meds"
                aria-label="Medicine name"
                value={v.medicine}
                autoFocus
                placeholder="Search or type a medicine"
                aria-invalid={tried && missing.medicine}
                onChange={(e) => {
                  set('medicine', e.target.value);
                  setAllergyOk(false);
                }}
              />
              <datalist id="pt-script-meds">
                {COMMON.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              {tried && missing.medicine && <span className="pt-script__error">Enter a medicine</span>}
            </label>
            {allergy && (
              <div className="pt-script__alert pt-script__span2" role="alert">
                <IconAlertCircle size={16} />
                <span>
                  <strong>{patient.name.split(' ')[0]} is allergic to {allergy}.</strong> {v.medicine.trim()} may cause a reaction.
                  <label className="pt-script__ack">
                    <input type="checkbox" checked={allergyOk} onChange={(e) => setAllergyOk(e.target.checked)} />
                    I’ve checked, prescribe anyway
                  </label>
                </span>
              </div>
            )}
            <label className="pt-field">
              <span className="pt-field__label">Strength</span>
              <input className="pt-input" value={v.strength} placeholder="e.g. 500 mg" onChange={(e) => set('strength', e.target.value)} />
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Form</span>
              <select className="pt-input" value={v.form} onChange={(e) => set('form', e.target.value)}>
                {FORMS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className="pt-script__group">
            <legend className="pt-script__legend">Dose and timing</legend>
            <label className="pt-field">
              <span className="pt-field__label">Dose *</span>
              <input className={`pt-input${tried && missing.dose ? ' is-invalid' : ''}`} value={v.dose} placeholder="e.g. 1 tablet" aria-invalid={tried && missing.dose} onChange={(e) => set('dose', e.target.value)} />
              {tried && missing.dose && <span className="pt-script__error">Enter a dose</span>}
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Route</span>
              <select className="pt-input" value={v.route} onChange={(e) => set('route', e.target.value)}>
                {ROUTES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label className="pt-field">
              <span className="pt-field__label">How often</span>
              <select className="pt-input" value={v.frequency} disabled={v.prn} onChange={(e) => set('frequency', e.target.value)}>
                {FREQUENCIES.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <div className="pt-field">
              <label className="pt-script__check">
                <input type="checkbox" checked={v.prn} onChange={(e) => set('prn', e.target.checked)} />
                As needed (PRN)
              </label>
              {v.prn && <input className="pt-input" aria-label="Most doses a day" inputMode="numeric" value={v.maxDaily} placeholder="Most doses a day" onChange={(e) => set('maxDaily', e.target.value.replace(/\D/g, ''))} />}
            </div>
            <label className="pt-field">
              <span className="pt-field__label">Start</span>
              <input className="pt-input" type="date" value={v.start} onChange={(e) => set('start', e.target.value)} />
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Duration</span>
              <select className="pt-input" value={v.duration} onChange={(e) => set('duration', e.target.value)}>
                {DURATIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className="pt-script__group">
            <legend className="pt-script__legend">Supply</legend>
            <label className="pt-field">
              <span className="pt-field__label">Quantity</span>
              <input className="pt-input" inputMode="numeric" value={v.quantity} placeholder="e.g. 30" onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Repeats</span>
              <select className="pt-input" value={v.repeats} onChange={(e) => set('repeats', e.target.value)}>
                {['0', '1', '2', '3', '4', '5'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className="pt-script__group">
            <legend className="pt-script__legend">Context</legend>
            <label className="pt-field">
              <span className="pt-field__label">Episode of care</span>
              <select className="pt-input" value={v.eoc} onChange={(e) => set('eoc', e.target.value)}>
                <option value="">None</option>
                {patient.eocs.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Prescriber</span>
              <select className="pt-input" value={v.prescriber} onChange={(e) => set('prescriber', e.target.value)}>
                {patient.careTeam.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.role}
                  </option>
                ))}
              </select>
            </label>
            <label className="pt-field pt-script__span2">
              <span className="pt-field__label">Instructions for the patient</span>
              <textarea className="pt-input pt-input--area" rows={2} value={v.instructions} placeholder="e.g. Take with food" onChange={(e) => set('instructions', e.target.value)} />
            </label>
          </fieldset>
        </div>
        <footer className="pt-modal__footer pt-script__footer">
          <span className="pt-script__summary" aria-live="polite">
            {v.medicine.trim() ? (
              <>
                <strong>{[v.medicine.trim(), v.strength.trim()].join(' ')}</strong> · {v.dose} {v.prn ? 'as needed' : v.frequency.toLowerCase()}
                {eoc && <> · {eoc.title}</>}
              </>
            ) : (
              'Fields marked * are required'
            )}
          </span>
          <button type="button" className="pt-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="pt-button pt-button--primary" disabled={!!allergy && !allergyOk}>
            Add script
          </button>
        </footer>
      </form>
    </Modal>
  );
}
