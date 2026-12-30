/**
 * Клиент-безопасные утилиты: форматирование, константы, словари.
 * (Никаких импортов node:* — файл используется и в серверных, и в клиентских компонентах.)
 */

export const LEAGUE_NAME = 'TIME WREST';
export const LEAGUE_TZ_OFFSET_MS = 3 * 60 * 60 * 1000; // Europe/Moscow, UTC+3

export function addDays(date: Date | string, days: number): Date {
  const d = typeof date === 'string' ? new Date(date) : new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function addMonths(date: Date | string, months: number): Date {
  const d = typeof date === 'string' ? new Date(date) : new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

const MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const MONTHS_NOM = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

function shifted(iso: string | Date): Date {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(d.getTime() + LEAGUE_TZ_OFFSET_MS);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatDateShort(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${pad2(d.getUTCDate())}.${pad2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function formatDateTimeShort(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${pad2(d.getUTCDate())}.${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function formatWeekdayTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${WEEKDAYS_SHORT[d.getUTCDay()]}, ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function formatDayMonth(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = shifted(iso);
  return `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`;
}

export function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return `${MONTHS_NOM[m - 1]} ${y}`;
}

export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = shifted(iso);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function fromLocalInput(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return new Date(value).toISOString();
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return new Date(utc - LEAGUE_TZ_OFFSET_MS).toISOString();
}

export function dateInputToIso(value: string): string {
  return fromLocalInput(`${value}T00:00`);
}

export function toDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = shifted(iso);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function daysLeft(iso: string | Date, from: Date = new Date()): number {
  const target = typeof iso === 'string' ? new Date(iso) : iso;
  return Math.ceil((target.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

// ── Числа, деньги, склонения ─────────────────────────────────────────────────

const nf = new Intl.NumberFormat('ru-RU');

export function formatNumber(n: number): string {
  return nf.format(n);
}

export function formatMoney(amount: number, symbol = '₽'): string {
  return `${nf.format(amount)}\u00A0${symbol}`;
}

export function formatSigned(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ── Строки ───────────────────────────────────────────────────────────────────

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
};

export function slugify(input: string): string {
  const lower = input.toLowerCase().trim();
  let out = '';
  for (const ch of lower) {
    if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  out = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return out || 'item';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

// ── Спортивные справочники ───────────────────────────────────────────────────

export const POSITIONS: Record<string, string> = {
  GK: 'Вратарь',
  DEF: 'Защитник',
  MID: 'Полузащитник',
  FWD: 'Нападающий',
};

export const POSITION_SHORT: Record<string, string> = {
  GK: 'ВРТ',
  DEF: 'ЗАЩ',
  MID: 'ПЗЩ',
  FWD: 'НАП',
};

export const NEWS_CATEGORIES: Record<string, string> = {
  news: 'Новость',
  announcement: 'Анонс',
  match: 'Матч',
  event: 'Событие',
};

export const APP_STATUS_LABELS: Record<string, string> = {
  new: 'Новая',
  negotiating: 'В переговорах',
  active: 'Активна',
  completed: 'Завершена',
  rejected: 'Отклонена',
};

// Единый уровень доступа: любой сотрудник — администратор с полными правами.
export const ADMIN_LEVEL_LABELS: Record<string, string> = {
  superadmin: 'Администратор',
  admin: 'Администратор',
  moderator: 'Администратор',
};

export const ROLE_LABELS: Record<string, string> = {
  guest: 'Гость',
  player: 'Игрок',
  admin: 'Работник лиги',
};

export const TOURNAMENT_STATUS_LABELS: Record<string, string> = {
  upcoming: 'Скоро',
  registration: 'Запись открыта',
  ongoing: 'Идёт',
  completed: 'Завершён',
  cancelled: 'Отменён',
};

export const SPONSOR_STATUS_LABELS: Record<string, string> = {
  active: 'Активен',
  completed: 'Завершён',
  hidden: 'Скрыт',
};

export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}
