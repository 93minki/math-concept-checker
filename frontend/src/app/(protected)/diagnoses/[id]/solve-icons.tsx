import type { ReactNode } from "react";

/** Drawn icons of the solve screen (stroke 2, currentColor, hidden). */
function Icon({
  children,
  size = 20,
  stroke = 2,
}: {
  children: ReactNode;
  size?: number;
  stroke?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const BackIcon = () => (
  <Icon size={18}>
    <path d="M19 12H5" />
    <path d="m11 18-6-6 6-6" />
  </Icon>
);
export const ArrowIcon = () => (
  <Icon size={18}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </Icon>
);
export const CheckIcon = () => (
  <Icon size={16}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);
export const TickIcon = () => (
  <Icon size={11} stroke={3}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);
export const AlertIcon = () => (
  <Icon size={18}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5" />
    <path d="M12 16v.5" />
  </Icon>
);
export const AlertMarkIcon = () => (
  <Icon size={11} stroke={3.2}>
    <path d="M12 5v9" />
    <path d="M12 19v.5" />
  </Icon>
);
export const LockIcon = () => (
  <Icon size={18}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon size={18}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);
export const RetryIcon = () => (
  <Icon size={18}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4v4h-4" />
  </Icon>
);
export const DownIcon = () => (
  <Icon>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
/** The step bar's "not saved" mark above a cell. */
export const AlertTinyIcon = () => (
  <Icon size={12} stroke={4}>
    <path d="M12 4v10" />
    <path d="M12 19.5v.5" />
  </Icon>
);
/** A result mark on the report (plan #66): ✓ right, ✗ wrong, – not answered. */
export const ResultMark = ({
  kind,
  size = 16,
  stroke = 2.6,
}: {
  kind: "ok" | "bad" | "none";
  size?: number;
  stroke?: number;
}) => (
  <Icon size={size} stroke={stroke}>
    {kind === "ok" ? (
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    ) : kind === "bad" ? (
      <path d="M7 7l10 10M17 7 7 17" />
    ) : (
      <path d="M7 12h10" />
    )}
  </Icon>
);
