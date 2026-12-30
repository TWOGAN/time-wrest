import { run } from './db';

/** Базовые игровые режимы лиги (создаются при демо-сиде и при чистом старте). */
export interface DefaultModeDefinition {
  slug: 'game' | 'rating' | 'tournament';
  name: string;
  tagline: string;
  description: string;
  schedule: string;
  slot_limit: number;
  prize_info: string;
  sort: number;
}

export const DEFAULT_MODES: DefaultModeDefinition[] = [
  {
    slug: 'game', name: 'Игра', tagline: 'Классика 6×6',
    description: 'Стандартный матч 6 на 6 с двумя запасными. Победа — 5 очков команде и по 3 каждому игроку стартовой шестёрки. Ничья — 2 очка команде и по 1 игрокам основы. Сухой матч — ещё по 2 очка команде и вратарям/защитникам.',
    schedule: 'Каждую субботу и воскресенье · 18:00–22:00 · Арена 6×6',
    slot_limit: 8, prize_info: 'Победа: +5 команде, +3 игрокам основы · Ничья: +2 / +1 · Сухой матч: +2', sort: 1,
  },
  {
    slug: 'rating', name: 'Рейтинговый', tagline: 'Каждая игра на вес золота',
    description: 'Очки не начисляются из воздуха: при победе часть очков переходит от проигравшей команды к победителю. Формула переноса: 5 + 2 × разница мячей, но не более 25 очков за матч. Проигравший не может уйти в минус. При ничьей переноса нет — команды получают по 2 очка.',
    schedule: 'По договорённости капитанов · среда и четверг · 19:00–22:00',
    slot_limit: 8, prize_info: 'Перенос очков: 5 + 2 × разница мячей (максимум 25) от проигравшего к победителю', sort: 2,
  },
  {
    slug: 'tournament', name: 'Турнир', tagline: 'Кубок каждый месяц',
    description: 'Ежемесячный турнир на выбывание. Первые три команды получают очки в общий зачёт сезона: команды +100/+60/+30, игроки +10/+6/+3. Чемпион забирает трофей: +15 очков команде и +10 каждому игроку состава. Запись открывается в начале месяца.',
    schedule: 'Каждый месяц · финальный день — последняя суббота · 12:00–20:00',
    slot_limit: 8, prize_info: '1 место: +100 команде, +10 игрокам и трофей · 2 место: +60 / +6 · 3 место: +30 / +3', sort: 3,
  },
];

/** Вставляет три базовых режима. Дедлайн записи получают «Игра» и «Рейтинговый»; у турнира он пустой. */
export function insertDefaultModes(registrationDeadline: string | null): void {
  for (const m of DEFAULT_MODES) {
    run(
      'INSERT INTO modes (slug, name, tagline, description, schedule, slot_limit, registration_deadline, prize_info, sort, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
      m.slug, m.name, m.tagline, m.description, m.schedule, m.slot_limit,
      m.slug === 'tournament' ? null : registrationDeadline,
      m.prize_info, m.sort,
    );
  }
}
