/**
 * "Customise view": choose what the patient canvas shows. Each change applies at
 * once and is kept for next time; Reset brings everything back.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { IconSliders } from './icons';
import { EXIT_MS, useExit } from './motion';
import { DEFAULT_PREFS, isDefault, SUMMARY_LINES, type ViewPrefs } from './viewPrefs';

interface Props {
  prefs: ViewPrefs;
  onChange: (p: ViewPrefs) => void;
  /** Summary lines this role can see at all. */
  lines: string[];
  /** Closed episodes this patient has (the toggle says how many). */
  closed: number;
  /** Open from elsewhere (the summary's "hidden" link). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ViewSettings({ prefs, onChange, lines, closed, open, onOpenChange }: Props) {
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [wasOpen, setWasOpen] = useState(open);
  const [panelShown, panelLeaving] = useExit(open, Math.min(EXIT_MS, 120));

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('input')?.focus();
    else if (wasOpen && wrap.current?.contains(document.activeElement)) trigger.current?.focus();
    setWasOpen(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [open, onOpenChange]);

  const shown = SUMMARY_LINES.filter((l) => lines.includes(l.id));
  const hiddenCount = shown.filter((l) => prefs.hidden.includes(l.id)).length + (prefs.hideClosed ? 1 : 0);
  const toggle = (lineId: string) =>
    onChange({ ...prefs, hidden: prefs.hidden.includes(lineId) ? prefs.hidden.filter((x) => x !== lineId) : [...prefs.hidden, lineId] });

  return (
    <span className="pt-viewset" ref={wrap}>
      <button
        ref={trigger}
        type="button"
        className={`pt-round-btn${hiddenCount ? ' is-active' : ''}`}
        aria-label={hiddenCount ? `Customise view, ${hiddenCount} hidden` : 'Customise view'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title="Customise view"
        onClick={() => onOpenChange(!open)}
      >
        <IconSliders size={18} />
        {hiddenCount > 0 && <span className="pt-viewset__badge" aria-hidden="true">{hiddenCount}</span>}
      </button>
      {panelShown && (
        <div
          ref={panel}
          id={id}
          className={`pt-menu pt-menu--right pt-viewset__panel${panelLeaving ? ' is-leaving' : ''}`}
          aria-hidden={panelLeaving || undefined}
          role="dialog"
          aria-label="Customise view"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onOpenChange(false);
            }
          }}
        >
          <p className="pt-viewset__title">Show on the canvas</p>
          <p className="pt-viewset__hint">Your choice is kept for next time, for every patient.</p>
          <fieldset className="pt-viewset__group">
            <legend>Person summary</legend>
            {shown.map((l) => (
              <label key={l.id} className="pt-viewset__row">
                <span>{l.title}</span>
                <input type="checkbox" role="switch" className="pt-switch" checked={!prefs.hidden.includes(l.id)} onChange={() => toggle(l.id)} />
              </label>
            ))}
          </fieldset>
          <fieldset className="pt-viewset__group">
            <legend>Episodes of care</legend>
            <label className="pt-viewset__row">
              <span>
                Closed episodes
                <small>{closed ? `${closed} for this patient` : 'None for this patient'}</small>
              </span>
              <input type="checkbox" role="switch" className="pt-switch" checked={!prefs.hideClosed} onChange={() => onChange({ ...prefs, hideClosed: !prefs.hideClosed })} />
            </label>
          </fieldset>
          <div className="pt-viewset__foot">
            <button type="button" className="pt-button pt-button--small" disabled={isDefault(prefs)} onClick={() => onChange(DEFAULT_PREFS)}>
              Show everything
            </button>
            <button type="button" className="pt-button pt-button--small pt-button--primary" onClick={() => onOpenChange(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
