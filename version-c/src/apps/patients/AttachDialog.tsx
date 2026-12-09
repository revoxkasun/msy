/**
 * Attach a document: pick or drop a file, say what it is and where it came from.
 * Files stay in the browser; the demo uploads nothing.
 */
import { useRef, useState } from 'react';
import { IconClose, IconNote } from './icons';
import { Modal } from './Modal';
import type { ListItem } from './records';

const TYPES = ['Pathology report', 'Imaging report', 'Referral letter', 'Discharge summary', 'Consent form', 'Clinical photo', 'Letter', 'Other'];
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.heic,.doc,.docx,.txt';
const MAX_MB = 25;

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateLabel = (iso: string) => (!iso || iso === isoToday() ? 'Today' : new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));
const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const ext = (name: string) => (name.includes('.') ? name.split('.').pop()!.toUpperCase() : 'FILE');
/** A first guess at the type, from the file's name. */
function guessType(name: string) {
  const n = name.toLowerCase();
  if (/\.(jpe?g|png|heic)$/.test(n)) return 'Clinical photo';
  if (/(path|blood|lab|troponin|hba1c|fbc)/.test(n)) return 'Pathology report';
  if (/(x-?ray|ct|mri|scan|echo|ultrasound|imaging)/.test(n)) return 'Imaging report';
  if (/referr/.test(n)) return 'Referral letter';
  if (/discharge/.test(n)) return 'Discharge summary';
  if (/consent/.test(n)) return 'Consent form';
  return 'Other';
}

export function AttachDialog({ onAdd, onClose, where }: { onAdd: (item: Omit<ListItem, 'id'>) => void; onClose: () => void; where: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState({ name: '', type: 'Other', date: isoToday(), from: '', note: '', patient: false });
  const [over, setOver] = useState(false);
  const [tried, setTried] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((x) => ({ ...x, [k]: value }));

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) {
      setTooBig(true);
      return;
    }
    setTooBig(false);
    setFile(f);
    setV((x) => ({ ...x, name: f.name, type: guessType(f.name) }));
  };

  const submit = () => {
    setTried(true);
    if (!file || !v.name.trim()) return;
    const detail = [v.type, v.from.trim() && `from ${v.from.trim()}`, v.note.trim(), v.patient && 'shared with the patient'].filter(Boolean).join(' · ');
    onAdd({ title: v.name.trim(), detail, date: dateLabel(v.date), tag: ext(file.name), tone: 'grey' });
  };

  return (
    <Modal title="Attach a document" onClose={onClose} portal>
      <form
        className="pt-attach"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="pt-modal__body pt-attach__body">
          <p className="pt-modal__lead">Add a report, letter or photo to {where}.</p>

          {file ? (
            <div className="pt-attach__file">
              <span className="pt-attach__ext" aria-hidden="true">
                {ext(file.name)}
              </span>
              <span className="pt-attach__meta">
                <strong>{file.name}</strong>
                <span>{size(file.size)}</span>
              </span>
              <button type="button" className="pt-icon-btn" aria-label={`Remove ${file.name}`} onClick={() => setFile(null)}>
                <IconClose size={14} />
              </button>
            </div>
          ) : (
            <div
              className={`pt-attach__drop${over ? ' is-over' : ''}${tried && !file ? ' is-invalid' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                pick(e.dataTransfer.files[0]);
              }}
            >
              <span className="pt-attach__icon" aria-hidden="true">
                <IconNote size={22} />
              </span>
              <span className="pt-attach__drop-title">Drop a file here</span>
              <span className="pt-attach__hint">
                or{' '}
                <button type="button" className="pt-attach__browse" onClick={() => input.current?.click()}>
                  choose one
                </button>
                {' '}· PDF, image or Word, up to {MAX_MB} MB
              </span>
              <input ref={input} type="file" accept={ACCEPT} className="pt-attach__input" aria-label="Choose a file" onChange={(e) => pick(e.target.files?.[0] ?? undefined)} />
            </div>
          )}
          {tooBig && <span className="pt-script__error">That file is over {MAX_MB} MB.</span>}
          {tried && !file && !tooBig && <span className="pt-script__error">Choose a file to attach</span>}

          <div className="pt-attach__grid">
            <label className="pt-field pt-attach__span2">
              <span className="pt-field__label">Name</span>
              <input className="pt-input" value={v.name} placeholder="e.g. Troponin report.pdf" onChange={(e) => set('name', e.target.value)} />
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Type</span>
              <select className="pt-input" value={v.type} onChange={(e) => set('type', e.target.value)}>
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="pt-field">
              <span className="pt-field__label">Date of document</span>
              <input className="pt-input" type="date" value={v.date} max={isoToday()} onChange={(e) => set('date', e.target.value)} />
            </label>
            <label className="pt-field pt-attach__span2">
              <span className="pt-field__label">From</span>
              <input className="pt-input" value={v.from} placeholder="e.g. Hospital lab, Dr Helen Marsh" onChange={(e) => set('from', e.target.value)} />
            </label>
            <label className="pt-field pt-attach__span2">
              <span className="pt-field__label">Note</span>
              <textarea className="pt-input pt-input--area" rows={2} value={v.note} placeholder="Optional" onChange={(e) => set('note', e.target.value)} />
            </label>
            <label className="pt-script__check pt-attach__span2">
              <input type="checkbox" className="pt-check" checked={v.patient} onChange={(e) => set('patient', e.target.checked)} />
              Share with the patient in their app
            </label>
          </div>
        </div>
        <footer className="pt-modal__footer pt-script__footer">
          <span className="pt-script__summary">{file ? `${v.type} · ${dateLabel(v.date)}` : 'Choose a file to attach'}</span>
          <button type="button" className="pt-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="pt-button pt-button--primary">
            Attach
          </button>
        </footer>
      </form>
    </Modal>
  );
}
