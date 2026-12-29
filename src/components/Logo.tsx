import Link from 'next/link';

export function LogoMark({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round(size * 1.1)} viewBox="0 0 64 70" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="tw-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#cfd9e6" />
          <stop offset="1" stopColor="#7f93b1" />
        </linearGradient>
      </defs>
      <path d="M32 3 L60 12 V37 C60 52 48 62 32 67 C16 62 4 52 4 37 V12 Z" fill="#0b1d3a" stroke="url(#tw-logo-grad)" strokeWidth="2.5" />
      <path d="M11 20 L53 20 L48 27 L11 27 Z" fill="#a3132f" opacity="0.95" />
      <text
        x="32"
        y="51"
        textAnchor="middle"
        fontFamily="Oswald, 'Arial Narrow', Arial, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="27"
        letterSpacing="0.5"
        fill="url(#tw-logo-grad)"
      >
        TW
      </text>
      <path d="M16 57 L48 57" stroke="#cfd9e6" strokeWidth="2" opacity="0.5" />
    </svg>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="ТАЙМ ВРЕСТ — на главную">
      <span className="logo__mark">
        <LogoMark />
      </span>
      <span className="logo__text">
        <span className="logo__name">
          ТАЙМ <b>ВРЕСТ</b>
        </span>
        <span className="logo__tag">Время борьбы</span>
      </span>
    </Link>
  );
}
