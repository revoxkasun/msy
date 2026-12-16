import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const svg = (size: number, rest: SVGProps<SVGSVGElement>) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: false, ...rest }) as const;

export const IconHome = ({ size = 18, ...r }: P) => (
  <svg {...svg(size, r)}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" fill="currentColor" /></svg>
);
export const IconHash = ({ size = 18, ...r }: P) => (
  <svg {...svg(size, r)}><path d="M9 4 7.5 20M16.5 4 15 20M4.5 9h16M3.5 15h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
export const IconCaret = ({ size = 18, ...r }: P) => (
  <svg {...svg(size, r)}><path d="m7 10 5 5 5-5H7Z" fill="currentColor" /></svg>
);
export const IconGrid = ({ size = 22, ...r }: P) => (
  <svg {...svg(size, r)}><rect x="4" y="4" width="7" height="7" rx="2" fill="currentColor" /><rect x="13" y="4" width="7" height="7" rx="2" fill="currentColor" /><rect x="4" y="13" width="7" height="7" rx="2" fill="currentColor" /><rect x="13" y="13" width="7" height="7" rx="2" fill="currentColor" /></svg>
);
export const IconList = ({ size = 22, ...r }: P) => (
  <svg {...svg(size, r)}>{[6, 10.5, 15, 19.5].map((y) => <g key={y}><rect x="3.5" y={y - 1.5} width="3" height="3" rx="0.6" fill="currentColor" /><rect x="8" y={y - 1.5} width="12.5" height="3" rx="0.6" fill="currentColor" /></g>)}</svg>
);
export const IconSearch = ({ size = 22, ...r }: P) => (
  <svg {...svg(size, r)}><circle cx="10.5" cy="10.5" r="6.2" stroke="currentColor" strokeWidth="1.8" /><path d="m15.2 15.2 4.8 4.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconClose = ({ size = 20, ...r }: P) => (
  <svg {...svg(size, r)}><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const IconLock = ({ size = 16, ...r }: P) => (
  <svg {...svg(size, r)}><rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="currentColor" /><path d="M8 10.5V8a4 4 0 1 1 8 0v2.5" stroke="currentColor" strokeWidth="2" /></svg>
);
export const IconCheck = ({ size = 14, ...r }: P) => (
  <svg {...svg(size, r)}><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const IconDoubleCheck = ({ size = 18, ...r }: P) => (
  <svg {...svg(size, r)}><path d="m2.5 12.5 4 4L15 8M10.5 15.5l1 1L20 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const IconArrowUp = ({ size = 12, ...r }: P) => (
  <svg {...svg(size, r)}><path d="M12 19V5m0 0-6 6m6-6 6 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** The small file badge on a thumbnail and in the list: a page with a type mark. */
export function FileBadge({ kind, size = 22 }: { kind: 'pdf' | 'image' | 'doc'; size?: number }) {
  return (
    <svg width={size} height={(size * 26) / 22} viewBox="0 0 22 26" aria-hidden="true" focusable="false" className="tb-file-badge">
      <path d="M2 2.5A1.5 1.5 0 0 1 3.5 1H14l6 6v16.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 2 23.5v-21Z" fill="#fff" stroke="rgba(0,0,0,0.14)" />
      <path d="M14 1v4.5A1.5 1.5 0 0 0 15.5 7H20" fill="#f1f1f1" stroke="rgba(0,0,0,0.14)" />
      {kind === 'pdf' && <text x="11" y="17.5" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#e5322d" fontFamily="Inter, sans-serif">PDF</text>}
      {kind === 'image' && <path d="m6 19 3.6-4.6 2.6 3 1.8-2.2L17 19H6Z" fill="#4a90e2" />}
      {kind === 'doc' && <path d="M6 12h10M6 15h10M6 18h7" stroke="#7a8597" strokeWidth="1.3" strokeLinecap="round" />}
    </svg>
  );
}
