/**
 * Клиент-безопасные типы, подписи и парсеры для заявок на вступление в лигу
 * и настройки VK-уведомлений. Без импортов БД — можно использовать в клиентских компонентах и тестах.
 */

export const LEAGUE_APPLICATION_STATUSES = ['new', 'in_progress', 'accepted', 'rejected'] as const;
export type LeagueApplicationStatus = (typeof LEAGUE_APPLICATION_STATUSES)[number];

export const LEAGUE_APPLICATION_STATUS_LABELS: Record<LeagueApplicationStatus, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  accepted: 'Принята',
  rejected: 'Отклонена',
};

export const LEAGUE_APPLICATION_STATUS_TAGS: Record<LeagueApplicationStatus, string> = {
  new: 'tag--blue',
  in_progress: 'tag--amber',
  accepted: 'tag--green',
  rejected: 'tag--dim',
};

export const LEAGUE_APPLICATION_GOALS = ['player', 'team', 'other'] as const;
export type LeagueApplicationGoal = (typeof LEAGUE_APPLICATION_GOALS)[number];

export const LEAGUE_APPLICATION_GOAL_LABELS: Record<LeagueApplicationGoal, string> = {
  player: 'Хочу играть',
  team: 'Хочу заявить команду',
  other: 'Другой вопрос',
};

export function isLeagueApplicationStatus(value: unknown): value is LeagueApplicationStatus {
  return typeof value === 'string' && (LEAGUE_APPLICATION_STATUSES as readonly string[]).includes(value);
}

export function isLeagueApplicationGoal(value: unknown): value is LeagueApplicationGoal {
  return typeof value === 'string' && (LEAGUE_APPLICATION_GOALS as readonly string[]).includes(value);
}

/** Заявка на вступление в лигу в том виде, в котором её получают админка и API. */
export interface LeagueApplication {
  id: number;
  name: string;
  contact: string;
  email: string | null;
  goal: LeagueApplicationGoal;
  position: string | null;
  message: string | null;
  source: string;
  status: LeagueApplicationStatus;
  adminNote: string | null;
  processedBy: number | null;
  processedByName: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface ParsedVkTarget {
  /** numeric — готовый peer_id; slug — короткое имя/ссылка, требующая resolveScreenName; empty — не задано */
  kind: 'numeric' | 'slug' | 'empty';
  value: string;
  raw: string;
}

/**
 * Разбирает то, что администратор указал как «VK для уведомлений»:
 *  - `104427143`, `id104427143`, `https://vk.com/id104427143`, `m.vk.com/id104427143?z=...` → numeric;
 *  - `https://vk.com/username`, `vk.com/username`, `@username`, `username` → slug;
 *  - пустая строка → empty.
 */
export function parseVkTarget(raw: string | null | undefined): ParsedVkTarget {
  const original = (raw ?? '').trim();
  if (!original) return { kind: 'empty', value: '', raw: '' };

  let s = original;
  const urlMatch = s.match(/(?:https?:\/\/)?(?:m\.)?vk\.(?:com|ru)\/([^\s?#/]+)/i);
  if (urlMatch) s = urlMatch[1];
  s = s.replace(/^@/, '').replace(/\/+$/, '').trim();

  const idMatch = s.match(/^id(\d{1,15})$/i);
  if (idMatch) return { kind: 'numeric', value: idMatch[1], raw: original };

  if (/^-?\d{1,15}$/.test(s)) {
    const digits = s.replace(/^-/, '');
    if (digits && digits !== '0') return { kind: 'numeric', value: digits, raw: original };
    return { kind: 'empty', value: '', raw: original };
  }

  // Короткое имя личной страницы ВК: латиница, цифры, «_» и «.»
  if (/^[a-zA-Z0-9_.]{2,64}$/.test(s)) return { kind: 'slug', value: s, raw: original };

  return { kind: 'empty', value: '', raw: original };
}

/** Публичная ссылка на страницу ВК для контактов: принимает ссылку, id123, число или короткое имя. */
export function vkProfileUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const p = parseVkTarget(trimmed);
  if (p.kind === 'numeric') return `https://vk.com/id${p.value}`;
  if (p.kind === 'slug') return `https://vk.com/${p.value}`;
  return null;
}

/**
 * Превращает свободный текст из поля «контакт» (телефон, VK, Telegram, email, ссылка)
 * в кликабельную ссылку для админки. Если распознать не удалось — href пустой.
 */
export function contactHref(raw: string | null | undefined): { href: string; label: string } {
  const s = (raw ?? '').trim();
  if (!s) return { href: '', label: '' };

  if (/^https?:\/\//i.test(s)) return { href: s, label: 'ссылка' };
  if (/^@[a-zA-Z0-9_]{3,}$/.test(s)) return { href: `https://t.me/${s.slice(1)}`, label: 'Telegram' };

  const vk = s.match(/(?:https?:\/\/)?(?:m\.)?vk\.(?:com|ru)\/([^\s,;]+)/i);
  if (vk) return { href: vkProfileUrl(vk[0]) ?? `https://vk.com/${vk[1]}`, label: 'ВКонтакте' };

  const tg = s.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([^\s,;]+)/i);
  if (tg) return { href: `https://t.me/${tg[1]}`, label: 'Telegram' };

  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { href: `mailto:${s}`, label: 'email' };

  if (/^[+\d][\d\s()\-]{5,}$/.test(s)) {
    const digits = s.replace(/[^\d+]/g, '');
    if (digits.replace(/\D/g, '').length >= 6) return { href: `tel:${digits}`, label: 'телефон' };
  }

  return { href: '', label: '' };
}
