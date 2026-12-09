/**
 * Motion helpers. Panels animate in on mount; `useExit` keeps a closing panel
 * on screen just long enough to animate out, then lets it go.
 */
import { useEffect, useRef, useState } from 'react';

/** How long a panel takes to leave. Tests and reduced motion skip it. */
export const EXIT_MS = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent) ? 0 : 200;

const reduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Returns what to show and whether it's leaving. While `value` is set it's shown
 * as is; once it clears, the last value stays for `ms` with `leaving` true.
 */
export function useExit<T>(value: T | null | undefined | false, ms = EXIT_MS): [T | null, boolean] {
  const live = value ? (value as T) : null;
  const on = live !== null;
  // The last thing shown: a ref, so a new object each render doesn't re-run anything.
  const last = useRef<T | null>(null);
  if (on) last.current = live;
  const [, rerender] = useState(0);
  useEffect(() => {
    if (on || last.current === null) return;
    const done = () => {
      last.current = null;
      rerender((n) => n + 1);
    };
    if (ms === 0 || reduced()) {
      done();
      return;
    }
    const t = window.setTimeout(done, ms);
    return () => window.clearTimeout(t);
  }, [on, ms]);
  if (on) return [live, false];
  if (ms === 0) return [null, false];
  return [last.current, last.current !== null];
}
