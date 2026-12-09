import type { SVGProps } from 'react';

/** Line icons for the Patients app, drawn to match the Reporting design (20px, 1.5 stroke). */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const IconPlus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 4v12M4 10h12" strokeWidth={2} />
  </Icon>
);

export const IconPerson = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10" cy="7" r="3" />
    <path d="M4.5 16.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
  </Icon>
);

export const IconPulse = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 10.5h3.5l2-4.5 3.5 8 2-3.5h4" />
  </Icon>
);

export const IconPin = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7.5 3h5M8 3v5L5.5 10.5v1h9v-1L12 8V3M10 11.5V17" />
  </Icon>
);

export const IconUnpin = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7.5 3h5M12 3v5l2.5 2.5v1H10M8 5.5V8l-2.5 2.5v1H10M10 11.5V17M3.5 3.5l13 13" />
  </Icon>
);

export const IconCaret = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 8.5h8L10 12.5z" fill="currentColor" stroke="none" />
  </Icon>
);

export const IconChevron = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 8.5l3 3 3-3" />
  </Icon>
);

export const IconRefresh = (p: IconProps) => (
  <Icon {...p}>
    <path d="M15.5 8.5A5.6 5.6 0 0 0 5.2 7M4.5 11.5A5.6 5.6 0 0 0 14.8 13" />
    <path d="M15.8 4.8v3.8H12M4.2 15.2v-3.8H8" />
  </Icon>
);

export const IconPencil = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 16l.7-3.2L13 4.5a1.6 1.6 0 0 1 2.3 0l.2.2a1.6 1.6 0 0 1 0 2.3L7.2 15.3z" />
    <path d="M11.8 5.7l2.5 2.5" />
  </Icon>
);

export const IconExport = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 12.5V3.5M6.8 6.5L10 3.3l3.2 3.2" />
    <path d="M6 9H5a1.5 1.5 0 0 0-1.5 1.5v4.5A1.5 1.5 0 0 0 5 16.5h10a1.5 1.5 0 0 0 1.5-1.5v-4.5A1.5 1.5 0 0 0 15 9h-1" />
  </Icon>
);

export const IconHistory = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.6 10a6.4 6.4 0 1 0 1.9-4.5L3.5 7.5" />
    <path d="M3.5 4v3.5H7M10 6.5V10l2.5 1.5" />
  </Icon>
);

export const IconMore = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10" cy="5" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="10" cy="10" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="10" cy="15" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);

export const IconArrow = ({ dir, ...p }: IconProps & { dir: 'up' | 'down' }) => (
  <Icon {...p} style={{ transform: dir === 'down' ? 'rotate(180deg)' : undefined }}>
    <path d="M10 16V4.5M5 9.5l5-5 5 5" strokeWidth={2} />
  </Icon>
);

export const IconWarning = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 3.5L17 16H3z" />
    <path d="M10 8.5v3.5M10 14.2v.1" strokeWidth={1.8} />
  </Icon>
);

export const IconCheck = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
  </Icon>
);

export const IconClose = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
  </Icon>
);

export const IconLink = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2L10 5.8M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1.1-1.1" />
  </Icon>
);

export const IconSend = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 15.5v-11M5.5 9L10 4.5 14.5 9" strokeWidth={1.8} />
  </Icon>
);

export const IconGrid = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1.5" />
    <rect x="11" y="3.5" width="5.5" height="5.5" rx="1.5" />
    <rect x="3.5" y="11" width="5.5" height="5.5" rx="1.5" />
    <rect x="11" y="11" width="5.5" height="5.5" rx="1.5" />
  </Icon>
);

/* ---------------- canvas: specialties and touchpoints ---------------- */

export const IconHeart = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 16s-6-3.6-6-8a3.3 3.3 0 0 1 6-1.9A3.3 3.3 0 0 1 16 8c0 4.4-6 8-6 8z" />
  </Icon>
);

export const IconDrop = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 3.5s4.5 4.8 4.5 8a4.5 4.5 0 0 1-9 0c0-3.2 4.5-8 4.5-8z" />
  </Icon>
);

export const IconBone = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7.6 12.4l4.8-4.8M6.5 13.5a1.8 1.8 0 1 1-2.2-2.2 1.8 1.8 0 1 1 2.6-2.4l.7.7M13.5 6.5a1.8 1.8 0 1 1 2.2 2.2 1.8 1.8 0 1 1-2.6 2.4l-.7-.7" />
  </Icon>
);

export const IconLungs = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 3.5v6M10 9.5l-2.2 1.6M10 9.5l2.2 1.6" />
    <path d="M7.5 6.5c-2 0-4 4-4 7.3 0 1.3.9 1.9 2 1.6l2.4-.8c.4-.2.6-.5.6-.9V8c0-.8-.4-1.5-1-1.5zM12.5 6.5c2 0 4 4 4 7.3 0 1.3-.9 1.9-2 1.6l-2.4-.8c-.4-.2-.6-.5-.6-.9V8c0-.8.4-1.5 1-1.5z" />
  </Icon>
);

export const IconCross = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 3.5h4v4.5h4.5v4H12v4.5H8V12H3.5V8H8z" />
  </Icon>
);

export const IconFlask = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 3.5h4M8.5 3.5v4.2L4.6 14.3A1.5 1.5 0 0 0 5.9 16.5h8.2a1.5 1.5 0 0 0 1.3-2.2l-3.9-6.6V3.5M6.4 12h7.2" />
  </Icon>
);

export const IconCalendar = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="4.5" width="13" height="12" rx="2" />
    <path d="M3.5 8.5h13M7 3v3M13 3v3" />
  </Icon>
);

export const IconPill = (p: IconProps) => (
  <Icon {...p}>
    <rect x="2.8" y="7.2" width="14.4" height="5.6" rx="2.8" transform="rotate(-45 10 10)" />
    <path d="M7.9 7.9l4.2 4.2" />
  </Icon>
);

export const IconPhone = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5.2 3.5h2.3l1.2 3-1.5 1a8 8 0 0 0 4.3 4.3l1-1.5 3 1.2v2.3a1.5 1.5 0 0 1-1.6 1.5A12 12 0 0 1 3.7 5.1a1.5 1.5 0 0 1 1.5-1.6z" />
  </Icon>
);

export const IconChat = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 5.5A2 2 0 0 1 6 3.5h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3H6a2 2 0 0 1-2-2z" />
  </Icon>
);

export const IconScan = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2M13 3.5h2A1.5 1.5 0 0 1 16.5 5v2M16.5 13v2a1.5 1.5 0 0 1-1.5 1.5h-2M7 16.5H5A1.5 1.5 0 0 1 3.5 15v-2M7 10h6" />
  </Icon>
);

export const IconScalpel = (p: IconProps) => (
  <Icon {...p}>
    <path d="M16 4l-7.5 7.5M8.5 11.5l-1.8 1.8c-1 1-2.6 1.3-3.2.7 2-.5 2.6-1.6 3.4-4.2l1.6-.3z" />
  </Icon>
);

export const IconClock = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="6.5" />
    <path d="M10 6.5V10l2.2 1.5" />
  </Icon>
);

export const IconAlertCircle = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="6.5" />
    <path d="M10 6.8v3.7M10 13.2v.1" strokeWidth={1.8} />
  </Icon>
);

export const IconMinus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 10h10" strokeWidth={1.8} />
  </Icon>
);

export const IconFit = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4" />
  </Icon>
);

export const IconWallet = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="5" width="14" height="11" rx="2" />
    <path d="M3 8h14M13 12h1.5" />
  </Icon>
);

export const IconShield = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 2.8 4.5 5v4.6c0 3.4 2.3 6 5.5 7.6 3.2-1.6 5.5-4.2 5.5-7.6V5z" />
    <path d="m7.6 10 1.7 1.7 3.2-3.4" />
  </Icon>
);

export const IconNote = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 3.5h10a1 1 0 0 1 1 1V12l-4.5 4.5H5a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z" />
    <path d="M11.5 16.5V12H16M7 7h6M7 9.5h4" />
  </Icon>
);

export const IconUsers = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="8" cy="7" r="2.6" />
    <path d="M3 16c.5-2.6 2.4-4 5-4s4.5 1.4 5 4M13 4.6a2.6 2.6 0 0 1 0 5M14.5 12.2c1.4.5 2.3 1.7 2.5 3.8" />
  </Icon>
);

export const IconSearch = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="9" cy="9" r="5.25" />
    <path d="m13 13 3.5 3.5" />
  </Icon>
);

export const IconCopy = (p: IconProps) => (
  <Icon {...p}>
    <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
    <path d="M13 7V5.5a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2V11a2 2 0 0 0 2 2H7" />
  </Icon>
);

export const IconMail = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3.5" y="5.5" width="13" height="9.5" rx="2" />
    <path d="M4 6.5l6 4.5 6-4.5" />
  </Icon>
);

export const IconSliders = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3.5 6h7M14.5 6h2M3.5 14h2M9.5 14h7" />
    <circle cx="12.5" cy="6" r="2" />
    <circle cx="7.5" cy="14" r="2" />
  </Icon>
);
