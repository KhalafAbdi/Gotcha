interface LogoProps {
  size: number;
  withName?: boolean;
}

export function LogoMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <circle cx="9" cy="9" r="1.3" fill="currentColor" />
      <circle cx="15" cy="9" r="1.3" fill="currentColor" />
      <circle cx="9" cy="15" r="1.3" fill="currentColor" />
      <circle cx="15" cy="15" r="1.3" fill="currentColor" />
    </svg>
  );
}

export function Logo({ size, withName = true }: LogoProps) {
  return (
    <span className="logo">
      <span className="logo-tile" style={{ width: size, height: size, borderRadius: size * 0.28 }}>
        <LogoMark size={size * 0.56} />
      </span>
      {withName ? "gotcha" : null}
    </span>
  );
}
