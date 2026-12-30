import Link from 'next/link';

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M3 3 H61 V44 L44 61 H3 Z" fill="#ff6a1a" />
      <text
        x="31"
        y="43"
        textAnchor="middle"
        fontFamily="Oswald, 'Arial Narrow', Arial, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="29"
        letterSpacing="0"
        fill="#0c0d0f"
      >
        TW
      </text>
      <rect x="52" y="52" width="7" height="7" fill="#f2f1ed" opacity="0.35" />
    </svg>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="TIME WREST — на главную">
      <span className="logo__mark">
        <LogoMark />
      </span>
      <span className="logo__text">
        <span className="logo__name">
          TIME <b>WREST</b>
        </span>
        <span className="logo__tag">лига 6×6</span>
      </span>
    </Link>
  );
}
