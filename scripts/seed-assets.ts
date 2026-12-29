/**
 * Генератор фирменной SVG-графики для сид-данных: гербы команд, обложки новостей,
 * логотипы спонсоров. Всё рисуется кодом — никаких внешних картинок и лицензионных рисков.
 */
import fs from 'node:fs';
import path from 'node:path';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface CrestSpec {
  slug: string;
  monogram: string;
  name: string;
  primary: string;
  dark: string;
  secondary: string;
  accent: string;
  pattern: 'diagonal' | 'chevron' | 'hoops' | 'halves' | 'rays' | 'blocks' | 'stars' | 'stripes';
}

function patternSvg(kind: CrestSpec['pattern'], c1: string, c2: string): string {
  switch (kind) {
    case 'diagonal': {
      let s = '';
      for (let i = -6; i < 14; i++) {
        s += `<rect x="${i * 58}" y="-100" width="24" height="800" fill="${c1}" opacity="0.22" transform="rotate(-28 256 280)"/>`;
      }
      return s;
    }
    case 'stripes': {
      let s = '';
      for (let i = -4; i < 12; i++) {
        s += `<rect x="${i * 70}" y="-50" width="30" height="700" fill="${c1}" opacity="0.2" transform="skewX(-18)"/>`;
      }
      return s;
    }
    case 'chevron': {
      let s = '';
      for (let i = 0; i < 5; i++) {
        const y = 70 + i * 86;
        s += `<path d="M -20 ${y} L 256 ${y + 120} L 532 ${y}" fill="none" stroke="${c1}" stroke-width="26" opacity="${0.26 - i * 0.03}"/>`;
      }
      return s;
    }
    case 'hoops': {
      let s = '';
      for (let i = 0; i < 7; i++) {
        s += `<rect x="0" y="${40 + i * 78}" width="512" height="30" fill="${c1}" opacity="0.2"/>`;
      }
      return s;
    }
    case 'halves':
      return `<path d="M0 0 H256 V560 H0 Z" fill="${c1}" opacity="0.2"/><path d="M256 0 L512 0 L512 560 L256 560 Z" fill="${c2}" opacity="0.12"/>`;
    case 'rays': {
      let s = '';
      for (let i = 0; i < 9; i++) {
        const x = 40 + i * 54;
        s += `<path d="M256 560 L ${x} 0 L ${x + 22} 0 Z" fill="${c1}" opacity="0.16"/>`;
      }
      return s;
    }
    case 'blocks': {
      let s = '';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 4; c++) {
          s += `<rect x="${20 + c * 128 + (r % 2) * 46}" y="${40 + r * 104}" width="82" height="82" rx="6" fill="${c1}" opacity="${(r + c) % 2 === 0 ? 0.16 : 0.07}" transform="rotate(18 ${60 + c * 128} ${80 + r * 104})"/>`;
        }
      }
      return s;
    }
    case 'stars': {
      let s = '';
      const pts = [[110, 150], [390, 120], [150, 420], [400, 380], [390, 470], [120, 300], [330, 230], [230, 180]];
      for (const [x, y] of pts) {
        const r = 26;
        s += `<path d="M ${x} ${y - r} L ${x + r * 0.28} ${y - r * 0.28} L ${x + r} ${y} L ${x + r * 0.28} ${y + r * 0.28} L ${x} ${y + r} L ${x - r * 0.28} ${y + r * 0.28} L ${x - r} ${y} L ${x - r * 0.28} ${y - r * 0.28} Z" fill="${c1}" opacity="0.3"/>`;
      }
      return s;
    }
    default:
      return '';
  }
}

export function buildCrestSvg(t: CrestSpec): string {
  const id = `g-${t.slug}`;
  const pat = `p-${t.slug}`;
  const shield = 'M256 16 L474 64 L474 284 C474 402 368 482 256 522 C144 482 38 402 38 284 L38 64 Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 560" role="img" aria-label="Герб команды ${esc(t.name)}">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${t.primary}"/>
      <stop offset="0.58" stop-color="${t.dark}"/>
      <stop offset="1" stop-color="#050d1f"/>
    </linearGradient>
    <clipPath id="${pat}"><path d="${shield}"/></clipPath>
    <linearGradient id="${id}-s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${t.secondary}"/>
      <stop offset="1" stop-color="${t.secondary}" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <path d="${shield}" fill="url(#${id})"/>
  <g clip-path="url(#${pat})">
    ${patternSvg(t.pattern, t.secondary, t.accent)}
    <path d="M -40 480 L 560 300 L 560 380 L -40 560 Z" fill="#020814" opacity="0.35"/>
    <path d="M -40 96 L 560 -24 L 560 6 L -40 126 Z" fill="${t.accent}" opacity="0.9"/>
  </g>
  <path d="${shield}" fill="none" stroke="url(#${id}-s)" stroke-width="12"/>
  <path d="M256 34 L458 78 L458 284 C458 388 362 460 256 498 C150 460 54 388 54 284 L54 78 Z" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2.5"/>
  <text x="256" y="132" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="19" letter-spacing="7" fill="${t.secondary}" opacity="0.85">TW · LEAGUE</text>
  <text x="260" y="352" text-anchor="middle" font-family="'Arial Black', Impact, Arial, sans-serif" font-weight="900" font-style="italic" font-size="186" fill="#020814" opacity="0.45">${esc(t.monogram)}</text>
  <text x="256" y="346" text-anchor="middle" font-family="'Arial Black', Impact, Arial, sans-serif" font-weight="900" font-style="italic" font-size="186" fill="url(#${id}-s)">${esc(t.monogram)}</text>
  <rect x="196" y="404" width="120" height="7" fill="${t.accent}"/>
  <text x="256" y="448" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="22" letter-spacing="4" fill="${t.secondary}" opacity="0.9">${esc(t.name.toUpperCase())}</text>
</svg>`;
}

export interface NewsCoverSpec {
  slug: string;
  kicker: string;
  lines: string[];
  accent: string;
  theme?: 'blue' | 'burgundy' | 'silver' | 'teal' | 'indigo';
  motif?: 'stripes' | 'ball' | 'trophy' | 'pitch' | 'speed';
  badge?: string;
}

export function buildNewsCoverSvg(spec: NewsCoverSpec): string {
  const id = `nc-${spec.slug}`;
  const themes: Record<string, [string, string]> = {
    blue: ['#071a3c', '#0d3270'],
    burgundy: ['#1a0b16', '#4a0d20'],
    silver: ['#0c1628', '#26344b'],
    teal: ['#05201f', '#0b3f3d'],
    indigo: ['#0d1030', '#262a6e'],
  };
  const [bg1, bg2] = themes[spec.theme ?? 'blue'];
  const acc = spec.accent;
  const W = 1200;
  const H = 750;

  // фон и диагональные элементы
  let bg = `
  <defs>
    <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bg1}"/>
      <stop offset="0.65" stop-color="${bg2}"/>
      <stop offset="1" stop-color="#040b18"/>
    </linearGradient>
    <linearGradient id="${id}-silver" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4f7fb"/>
      <stop offset="1" stop-color="#aab7cc"/>
    </linearGradient>
    <radialGradient id="${id}-glow" cx="0.82" cy="0.25" r="0.65">
      <stop offset="0" stop-color="${acc}" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="${acc}" stop-opacity="0.12"/>
      <stop offset="1" stop-color="${acc}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="${id}-dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="2" fill="#ffffff" opacity="0.09"/>
    </pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${id}-bg)"/>
  <rect width="${W}" height="${H}" fill="url(#${id}-glow)"/>
  <rect width="${W}" height="${H}" fill="url(#${id}-dots)"/>`;

  // мотивы
  let motif = '';
  const m = spec.motif ?? 'stripes';
  if (m === 'ball') {
    motif = `
    <g transform="translate(950 400)" opacity="0.95">
      <circle r="270" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="3"/>
      <circle r="200" fill="#0a1730" fill-opacity="0.85" stroke="${acc}" stroke-width="6"/>
      <circle r="200" fill="url(#${id}-glow)"/>
      <path d="M0 -84 L80 -26 L50 70 L-50 70 L-80 -26 Z" fill="#e8eef6" fill-opacity="0.92"/>
      <path d="M-36 -168 L0 -120 L36 -168 M-150 -52 L-88 -32 L-94 -82 M-40 104 L-92 84 L-112 136 M40 104 L92 84 L112 136 M150 -52 L88 -32 L94 -82" fill="none" stroke="#e8eef6" stroke-opacity="0.75" stroke-width="7"/>
      <path d="M80 -26 L200 -40 M50 70 L150 150 L120 196 M-50 70 L-150 150 L-120 196 M-80 -26 L-200 -40" fill="none" stroke="#e8eef6" stroke-opacity="0.7" stroke-width="7"/>
      <circle r="270" fill="none" stroke="${acc}" stroke-width="10" stroke-dasharray="30 26" opacity="0.6"/>
    </g>`;
  } else if (m === 'trophy') {
    motif = `
    <g transform="translate(930 380)" opacity="0.95">
      <path d="M-150 -210 H150 V-110 C150 -10 80 40 0 44 C-80 40 -150 -10 -150 -110 Z" fill="url(#${id}-silver)"/>
      <path d="M-150 -190 H-230 V-120 C-230 -70 -190 -46 -146 -44 M150 -190 H230 V-120 C230 -70 190 -46 146 -44" fill="none" stroke="url(#${id}-silver)" stroke-width="22"/>
      <rect x="-22" y="40" width="44" height="92" fill="url(#${id}-silver)"/>
      <path d="M-100 132 H100 L124 200 H-124 Z" fill="url(#${id}-silver)"/>
      <path d="M-30 -140 L-8 -86 L42 -84 L2 -50 L16 2 L-30 -28 L-76 2 L-62 -50 L-102 -84 L-52 -86 Z" fill="${acc}"/>
      <circle cx="0" cy="150" r="16" fill="${acc}" opacity="0.9"/>
      <path d="M-260 -240 L-170 -240 M170 -240 L260 -240 M-280 -200 L-190 -200 M190 -200 L280 -200" stroke="${acc}" stroke-width="8" opacity="0.65"/>
    </g>`;
  } else if (m === 'pitch') {
    motif = `
    <g transform="translate(900 375) rotate(-8)" opacity="0.6">
      <rect x="-330" y="-230" width="660" height="460" rx="10" fill="none" stroke="#e8eef6" stroke-opacity="0.35" stroke-width="5"/>
      <line x1="0" y1="-230" x2="0" y2="230" stroke="#e8eef6" stroke-opacity="0.35" stroke-width="5"/>
      <circle r="84" fill="none" stroke="#e8eef6" stroke-opacity="0.38" stroke-width="5"/>
      <rect x="-330" y="-100" width="90" height="200" fill="none" stroke="${acc}" stroke-opacity="0.8" stroke-width="5"/>
      <rect x="240" y="-100" width="90" height="200" fill="none" stroke="${acc}" stroke-opacity="0.8" stroke-width="5"/>
      <circle r="340" fill="none" stroke="${acc}" stroke-opacity="0.5" stroke-width="4" stroke-dasharray="14 18"/>
    </g>`;
  } else if (m === 'speed') {
    motif = `
    <g opacity="0.9">
      <path d="M700 750 L1200 250 L1200 370 L830 750 Z" fill="${acc}" opacity="0.85"/>
      <path d="M640 750 L1200 180 L1200 230 L720 750 Z" fill="#e8eef6" opacity="0.35"/>
      <path d="M860 750 L1200 400 L1200 450 L910 750 Z" fill="${acc}" opacity="0.45"/>
    </g>`;
  } else {
    motif = `
    <g opacity="0.85">
      <path d="M760 0 L1200 0 L1200 750 L980 750 Z" fill="${acc}" opacity="0.2"/>
      <path d="M900 0 L1200 0 L1200 420 Z" fill="${acc}" opacity="0.32"/>
      <path d="M690 0 L760 0 L1000 750 L920 750 Z" fill="#e8eef6" opacity="0.14"/>
    </g>`;
  }

  // крупный заголовок
  const maxLen = Math.max(...spec.lines.map((l) => l.length), 4);
  const fs = Math.max(58, Math.min(132, Math.floor(1020 / (maxLen * 0.64))));
  const lineHeight = Math.round(fs * 0.98);
  const totalH = spec.lines.length * lineHeight;
  const startY = 455 - totalH + lineHeight - 10;
  let title = '';
  spec.lines.forEach((line, i) => {
    const y = startY + i * lineHeight;
    const fill = i === spec.lines.length - 1 && spec.lines.length > 1 ? acc : `url(#${id}-silver)`;
    title += `<text x="72" y="${y}" font-family="'Arial Black', Impact, 'Arial Narrow', Arial, sans-serif" font-weight="900" font-style="italic" font-size="${fs}" letter-spacing="-2" fill="${fill}">${esc(line)}</text>`;
  });

  // бейдж справа сверху
  const badge = spec.badge
    ? `<g transform="translate(930 64)">
        <path d="M-130 0 H110 L130 36 L110 72 H-130 L-150 36 Z" fill="${acc}"/>
        <text x="-10" y="47" text-anchor="middle" font-family="'Arial Black', Arial, sans-serif" font-weight="900" font-style="italic" font-size="34" fill="#ffffff">${esc(spec.badge)}</text>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spec.kicker)}: ${esc(spec.lines.join(' '))}">
  ${bg}
  ${motif}
  <path d="M0 0 H1200 V14 H0 Z" fill="${acc}"/>
  <rect x="72" y="64" width="14" height="34" fill="${acc}"/>
  <text x="102" y="92" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="27" letter-spacing="5" fill="#c9d4e5">${esc(spec.kicker.toUpperCase())}</text>
  ${badge}
  <path d="M72 522 H420" stroke="${acc}" stroke-width="7"/>
  ${title}
  <g transform="translate(72 690)">
    <text x="0" y="0" font-family="'Arial Black', Arial, sans-serif" font-weight="900" font-style="italic" font-size="25" fill="#e8eef6" letter-spacing="2">ТАЙМ ВРЕСТ</text>
    <text x="222" y="0" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="20" fill="#8fa1bd" letter-spacing="3">/ ВРЕМЯ БОРЬБЫ</text>
  </g>
  <g transform="translate(1010 668)">
    <rect x="0" y="0" width="120" height="52" fill="none" stroke="#e8eef6" stroke-opacity="0.45" stroke-width="2.5"/>
    <text x="60" y="37" text-anchor="middle" font-family="'Arial Black', Arial, sans-serif" font-weight="900" font-style="italic" font-size="30" fill="#e8eef6">6×6</text>
  </g>
</svg>`;
}

export interface SponsorLogoSpec {
  slug: string;
  title: string;
  subtitle: string;
  accent: string;
  shape: 'bolt' | 'hex' | 'wave' | 'person' | 'diamond' | 'shield';
}

export function buildSponsorLogoSvg(s: SponsorLogoSpec): string {
  const id = `sp-${s.slug}`;
  let icon = '';
  if (s.shape === 'bolt') icon = `<path d="M86 28 L44 108 H74 L58 172 L118 84 H84 L102 28 Z" fill="${s.accent}"/>`;
  else if (s.shape === 'hex') icon = `<path d="M80 26 L128 54 V110 L80 138 L32 110 V54 Z" fill="none" stroke="${s.accent}" stroke-width="12"/><path d="M80 56 L104 70 V98 L80 112 L56 98 V70 Z" fill="#e8eef6"/>`;
  else if (s.shape === 'wave') icon = `<path d="M24 120 C44 60 66 60 80 96 C94 132 112 132 136 64" fill="none" stroke="${s.accent}" stroke-width="14" stroke-linecap="square"/><path d="M24 150 C44 90 66 90 80 126 C94 162 112 162 136 94" fill="none" stroke="#e8eef6" stroke-opacity="0.45" stroke-width="8"/>`;
  else if (s.shape === 'person') icon = `<circle cx="80" cy="80" r="54" fill="none" stroke="${s.accent}" stroke-width="10"/><circle cx="80" cy="66" r="20" fill="#e8eef6"/><path d="M44 122 C54 96 106 96 116 122" fill="#e8eef6"/>`;
  else if (s.shape === 'diamond') icon = `<path d="M80 26 L138 84 L80 142 L22 84 Z" fill="${s.accent}"/><path d="M80 52 L108 84 L80 116 L52 84 Z" fill="#07152e"/>`;
  else icon = `<path d="M80 26 L132 46 V88 C132 116 110 134 80 146 C50 134 28 116 28 88 V46 Z" fill="none" stroke="${s.accent}" stroke-width="11"/><path d="M56 86 L74 104 L106 68" fill="none" stroke="#e8eef6" stroke-width="10"/>`;

  const titleLen = s.title.length;
  const fs = titleLen > 14 ? 42 : titleLen > 10 ? 48 : 54;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 220" role="img" aria-label="Логотип спонсора ${esc(s.title)}">
  <defs>
    <linearGradient id="${id}-t" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#b8c5d9"/>
    </linearGradient>
  </defs>
  <g transform="translate(26 34)">${icon}</g>
  <text x="196" y="112" font-family="'Arial Black', Impact, Arial, sans-serif" font-weight="900" font-style="italic" font-size="${fs}" fill="url(#${id}-t)">${esc(s.title)}</text>
  <text x="198" y="152" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="21" letter-spacing="4" fill="${s.accent}">${esc(s.subtitle.toUpperCase())}</text>
  <rect x="198" y="168" width="72" height="5" fill="#e8eef6" opacity="0.5"/>
</svg>`;
}

export function writeSeedAssets(publicDir: string, assets: {
  crests: CrestSpec[];
  covers: NewsCoverSpec[];
  sponsors: SponsorLogoSpec[];
}): void {
  const write = (rel: string, content: string) => {
    const full = path.join(publicDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };
  for (const c of assets.crests) write(`media/teams/${c.slug}.svg`, buildCrestSvg(c));
  for (const n of assets.covers) write(`media/news/${n.slug}.svg`, buildNewsCoverSvg(n));
  for (const s of assets.sponsors) write(`media/sponsors/${s.slug}.svg`, buildSponsorLogoSvg(s));
}
