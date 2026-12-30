/**
 * Сид-данные демо-лиги «TIME WREST»: 8 команд, 64 игрока, архивный сезон,
 * активный сезон с матчами всех режимов, турниры, новости, спонсоры, донаты,
 * заявки, журнал аудита и демо-доступы.
 */
import fs from 'node:fs';
import path from 'node:path';
import { exec, get, run, getDataDir, dropAllTables, all as dbAll } from './db';
import { SCHEMA_SQL } from './schema';
import { hashPassword, generateAdminCode } from './auth';
import { seedScoringRules, SETTING_DEFINITIONS } from './settings';
import { recalculateSeason } from './ratings';
import { buildSeasonSnapshot, seasonNameFor } from './season';
import { getMatchSnapshot } from './matches';
import { writeSeedAssets, type CrestSpec, type NewsCoverSpec, type SponsorLogoSpec } from '../../scripts/seed-assets';
import { addDays, publicId } from './utils';

function getAll(sql: string): unknown[] {
  return dbAll(sql);
}

// ── Детерминированный ГПСЧ ───────────────────────────────────────────────────
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEAMS: Array<CrestSpec & { city: string; description: string; captainNumber: number }> = [
  {
    slug: 'storm', name: 'Шторм', monogram: 'ШТ', city: 'Санкт-Петербург',
    primary: '#1f6fff', dark: '#081a45', secondary: '#eef4ff', accent: '#a3132f', pattern: 'diagonal', captainNumber: 10,
    description: 'Дерзкая петербургская команда, играющая в вертикальный футбол. Действующий вице-чемпион и главный охотник за трофеем «Титана».',
  },
  {
    slug: 'titan', name: 'Титан', monogram: 'ТТ', city: 'Казань',
    primary: '#8d9bb3', dark: '#0e1728', secondary: '#f3f6fa', accent: '#2f6fed', pattern: 'chevron', captainNumber: 9,
    description: 'Системная и дисциплинированная дружина из Казани. Чемпион прошлого сезона и обладатель Кубка декабря — команда, умеющая играть на результат.',
  },
  {
    slug: 'vector', name: 'Вектор', monogram: 'ВК', city: 'Москва',
    primary: '#a3132f', dark: '#2a0812', secondary: '#f5f7fa', accent: '#e8eef6', pattern: 'stripes', captainNumber: 7,
    description: 'Московский коллектив с акцентом на контроль мяча. Быстрые фланги, смелые диагонали и лучший плеймейкер лиги в составе.',
  },
  {
    slug: 'impuls', name: 'Импульс', monogram: 'ИМ', city: 'Екатеринбург',
    primary: '#3559e0', dark: '#080f3a', secondary: '#edf2ff', accent: '#a3132f', pattern: 'rays', captainNumber: 11,
    description: 'Самые быстрые переходы из обороны в атаку. «Импульс» способен за пять минут перевернуть любой матч — и именно этим опасен.',
  },
  {
    slug: 'atlant', name: 'Атлант', monogram: 'АТ', city: 'Сочи',
    primary: '#17a398', dark: '#052a2d', secondary: '#e9fffb', accent: '#0b2147', pattern: 'halves', captainNumber: 1,
    description: 'Южная команда с надёжной обороной. Капитан-вратарь Роман Белов — голос порядка в раздевалке и на последнем рубеже.',
  },
  {
    slug: 'sokol', name: 'Сокол', monogram: 'СК', city: 'Нижний Новгород',
    primary: '#cfd8e6', dark: '#1a2740', secondary: '#ffffff', accent: '#a3132f', pattern: 'hoops', captainNumber: 8,
    description: 'Крепкий середняк, который никогда не сдаётся. «Сокол» умеет выжимать очки в концовках и портит нервы лидерам.',
  },
  {
    slug: 'granit', name: 'Гранит', monogram: 'ГР', city: 'Краснодар',
    primary: '#6b7890', dark: '#141a26', secondary: '#e5eaf2', accent: '#a3132f', pattern: 'blocks', captainNumber: 4,
    description: 'Самая жёсткая и принципиальная команда лиги. Каждый матч для «Гранита» — битва, а каждый отбор — с характером.',
  },
  {
    slug: 'orion', name: 'Орион', monogram: 'ОР', city: 'Новосибирск',
    primary: '#5b5bd6', dark: '#0b0d2e', secondary: '#e8e9ff', accent: '#f2f4f8', pattern: 'stars', captainNumber: 17,
    description: 'Молодая и амбициозная команда из Новосибирска. «Орион» только набирает свой звёздный путь и открыт для новых игроков.',
  },
];

const PLAYER_NAMES: string[][] = [
  ['Максим Волков', 'Андрей Ершов', 'Дмитрий Гусев', 'Сергей Быков', 'Иван Титов', 'Алексей Киселёв', 'Михаил Соловьёв', 'Владислав Козлов'],
  ['Даниил Орлов', 'Матвей Степанов', 'Тимофей Николаев', 'Глеб Андреев', 'Артём Макаров', 'Никита Зайцев', 'Роман Жуков', 'Егор Лебедев'],
  ['Кирилл Соколов', 'Павел Смирнов', 'Илья Кузнецов', 'Андрей Попов', 'Максим Васильев', 'Дмитрий Петров', 'Иван Новиков', 'Сергей Фёдоров'],
  ['Егор Морозов', 'Алексей Медведев', 'Михаил Тарасов', 'Владислав Белоусов', 'Матвей Карпов', 'Тимофей Волошин', 'Глеб Чернов', 'Артём Сорокин'],
  ['Роман Белов', 'Илья Дроздов', 'Андрей Ковалёв', 'Максим Лебедев', 'Дмитрий Соколов', 'Иван Виноградов', 'Сергей Богомолов', 'Егор Журавлёв'],
  ['Никита Крылов', 'Павел Ермаков', 'Илья Данилов', 'Андрей Синицын', 'Максим Романов', 'Дмитрий Осипов', 'Иван Кузьмин', 'Сергей Королёв'],
  ['Илья Захаров', 'Павел Григорьев', 'Максим Ефимов', 'Дмитрий Калинин', 'Иван Назаров', 'Андрей Фомин', 'Сергей Горбунов', 'Егор Филиппов'],
  ['Павел Комаров', 'Артём Воробьёв', 'Максим Павлов', 'Дмитрий Семёнов', 'Иван Голубев', 'Андрей Никифоров', 'Сергей Крылов', 'Егор Абрамов'],
];

const POSITION_TEMPLATES: Record<string, string[]> = {
  FWD: ['FWD', 'GK', 'DEF', 'DEF', 'MID', 'MID', 'DEF', 'FWD'],
  MID: ['MID', 'GK', 'DEF', 'DEF', 'MID', 'FWD', 'DEF', 'FWD'],
  GK: ['GK', 'DEF', 'DEF', 'MID', 'MID', 'FWD', 'DEF', 'FWD'],
  DEF: ['DEF', 'GK', 'DEF', 'MID', 'MID', 'FWD', 'DEF', 'FWD'],
};

const NUMBER_POOL = [2, 3, 4, 5, 6, 7, 8, 9, 11, 14, 17, 19, 21, 23, 27, 33, 44, 55, 77, 88, 99];

interface SeedResult {
  adminCode: string;
  secondAdminCode: string;
  credentials: string[];
  summary: Record<string, unknown>;
}

export function seedDatabase(opts: { reset?: boolean; quiet?: boolean } = {}): SeedResult {
  const reset = opts.reset !== false;
  if (reset) {
    dropAllTables();
    exec(SCHEMA_SQL);
  }
  const log = (...args: unknown[]) => { if (!opts.quiet) console.log(...args); };
  const now = new Date();
  const nowStr = now.toISOString();
  // «Сегодня» по времени лиги (МСК, UTC+3), чтобы даты в сид-данных совпадали с календарём лиги
  const mskNow = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const iso = (daysOffset: number, hour = 19, minute = 0): string => {
    const d = addDays(mskNow, daysOffset);
    const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour - 3, minute);
    return new Date(utc).toISOString();
  };
  const dayOnly = (daysOffset: number): string => iso(daysOffset, 12, 0).slice(0, 10);

  // ── 1. Настройки и досье ──
  seedScoringRules();
  for (const def of SETTING_DEFINITIONS) {
    run('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING', def.key, def.defaultValue, nowStr);
  }
  run("UPDATE settings SET value = ? WHERE key = 'league_email'", 'league@timewrest.ru');

  // ── 2. SVG-графика ──
  const covers: NewsCoverSpec[] = [
    { slug: 'kubok-yanvarya', kicker: 'Анонс · Кубок месяца', lines: ['КУБОК', 'ЯНВАРЯ'], accent: '#ff6a1a', theme: 'blue', motif: 'trophy', badge: 'ЗАПИСЬ ОТКРЫТА' },
    { slug: 'match-tura', kicker: 'Рейтинговый матч · Тур 5', lines: ['МАТЧ ТУРА', '0:1'], accent: '#ff6a1a', theme: 'blue', motif: 'ball', badge: 'ТУР 5' },
    { slug: 'kubok-dekabrya', kicker: 'Турнир · Финал', lines: ['КУБОК', 'ДЕКАБРЯ'], accent: '#ff6a1a', theme: 'burgundy', motif: 'trophy', badge: 'ТИТАН' },
    { slug: 'rating-rezhim', kicker: 'Правила · Рейтинговый режим', lines: ['ПЕРЕНОС', 'ОЧКОВ'], accent: '#f0b954', theme: 'indigo', motif: 'speed', badge: 'МАКС 25' },
    { slug: 'orion-nabor', kicker: 'Анонс · Набор в команду', lines: ['НАБОР', 'В «ОРИОН»'], accent: '#efeeea', theme: 'indigo', motif: 'pitch', badge: '2 МЕСТА' },
    { slug: 'sezon-2', kicker: 'Лига · Сезон 2', lines: ['СЕЗОН 2', 'TIME WREST'], accent: '#ff6a1a', theme: 'blue', motif: 'stripes', badge: '6×6' },
    { slug: 'novogodniy', kicker: 'Черновик · Спецпроект', lines: ['МАТЧ', 'ЗВЁЗД'], accent: '#ff9a5e', theme: 'silver', motif: 'speed', badge: 'СКОРО' },
  ];
  const sponsorLogos: SponsorLogoSpec[] = [
    { slug: 'nord-energy', title: 'NORD ENERGY', subtitle: 'Энергия движения', accent: '#ff8a3d', shape: 'bolt' },
    { slug: 'volga-motors', title: 'ВОЛГА МОТОРС', subtitle: 'Официальный дилер', accent: '#ff6a1a', shape: 'hex' },
    { slug: 'anna-smirnova', title: 'АННА СМИРНОВА', subtitle: 'Частный спонсор', accent: '#d9d8d2', shape: 'person' },
    { slug: 'proforma-sport', title: 'PROFORMA SPORT', subtitle: 'Экипировка команды', accent: '#22c1a5', shape: 'diamond' },
    { slug: 'granit-bank', title: 'ГРАНИТ БАНК', subtitle: 'Надёжный партнёр', accent: '#8fa1bd', shape: 'shield' },
    { slug: 'temp-coffee', title: 'КОФЕЙНЯ ТЕМП', subtitle: 'Заряд на матч', accent: '#e0a84a', shape: 'wave' },
  ];
  writeSeedAssets(path.join(process.cwd(), 'public'), {
    crests: TEAMS.map((t) => ({ ...t })),
    covers,
    sponsors: sponsorLogos,
  });

  // ── 3. Пользователи, игроки, команды ──
  const pwPlayer = hashPassword('Player123!');
  const pwGuest = hashPassword('Guest123!');
  const pwAdmin = hashPassword('Admin123!');

  // Единый уровень доступа: оба демо-сотрудника — администраторы с полными правами
  const adminId = run(
    "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES (?, ?, ?, 'admin', 'admin', ?, ?)",
    'admin@timewrest.ru', 'admin', pwAdmin, 'Александр Громов', iso(-140, 10),
  ).lastInsertRowid;
  const secondAdminId = run(
    "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES (?, ?, ?, 'admin', 'admin', ?, ?)",
    'admin2@timewrest.ru', 'admin2', pwAdmin, 'Марина Соколова', iso(-120, 10),
  ).lastInsertRowid;
  const adminCode = generateAdminCode(adminId, null);
  const secondAdminCode = generateAdminCode(secondAdminId, adminId);

  const guestIds: number[] = [];
  for (const [i, name] of ['Илья Болельщик', 'Ольга Северова', 'Кирилл Зритель'].entries()) {
    guestIds.push(run(
      "INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES (?, ?, 'guest', ?, ?)",
      i === 0 ? 'guest@timewrest.ru' : `guest${i + 1}@timewrest.ru`, pwGuest, name, iso(-60 + i, 12),
    ).lastInsertRowid);
  }

  interface SeedPlayer { userId: number; playerId: number; name: string; position: string; number: number; starter: boolean; isCaptain: boolean; }
  const rosters: SeedPlayer[][] = [];
  const teamIds: number[] = [];
  const usedNumbers = new Map<number, Set<number>>();

  for (let t = 0; t < TEAMS.length; t++) {
    const spec = TEAMS[t];
    const teamRoster: SeedPlayer[] = [];
    for (let s = 0; s < 8; s++) {
      const name = PLAYER_NAMES[t][s];
      const email = t === 0 && s === 0 ? 'player@timewrest.ru' : `p${String(t * 8 + s + 1).padStart(2, '0')}@timewrest.ru`;
      const userId = run(
        "INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES (?, ?, 'player', ?, ?)",
        email, pwPlayer, name, iso(-130 + t + s, 11),
      ).lastInsertRowid;
      const posTemplate = POSITION_TEMPLATES[s === 0 ? (t === 4 ? 'GK' : t === 6 ? 'DEF' : t === 2 || t === 5 ? 'MID' : 'FWD') : 'FWD'];
      const position = posTemplate[s];
      let number: number;
      if (s === 0) number = spec.captainNumber;
      else {
        const used = usedNumbers.get(t) ?? new Set<number>([spec.captainNumber]);
        number = NUMBER_POOL.find((n) => !used.has(n)) ?? 50 + s;
        used.add(number);
        usedNumbers.set(t, used);
      }
      const playerId = run(
        'INSERT INTO players (user_id, display_name, position, number, created_at) VALUES (?, ?, ?, ?, ?)',
        userId, name, position, number, iso(-130 + t + s, 11),
      ).lastInsertRowid;
      teamRoster.push({ userId, playerId, name, position, number, starter: s < 6, isCaptain: s === 0 });
    }
    rosters.push(teamRoster);
  }

  // Свободный агент (для демонстрации заявки в команду) и ещё один запасной игрок для приглашений
  const freeAgentUserId = run(
    "INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES (?, ?, 'player', ?, ?)",
    'free@timewrest.ru', pwPlayer, 'Артём Лебедев', iso(-3, 14),
  ).lastInsertRowid;
  const freeAgentPlayerId = run(
    "INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, 'Артём Лебедев', 'MID', ?)",
    freeAgentUserId, iso(-3, 14),
  ).lastInsertRowid;

  for (let t = 0; t < TEAMS.length; t++) {
    const spec = TEAMS[t];
    const teamId = run(
      "INSERT INTO teams (name, city, description, logo_url, created_by, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)",
      spec.name, spec.city, spec.description, `/media/teams/${spec.slug}.svg`, rosters[t][0].userId, iso(-130 + t, 12),
    ).lastInsertRowid;
    teamIds.push(teamId);
    for (const p of rosters[t]) {
      run(
        'INSERT INTO team_members (team_id, player_id, roster_role, is_captain, joined_at) VALUES (?, ?, ?, ?, ?)',
        teamId, p.playerId, p.starter ? 'starter' : 'sub', p.isCaptain ? 1 : 0, iso(-130 + t, 13),
      );
    }
    run('UPDATE teams SET captain_player_id = ? WHERE id = ?', rosters[t][0].playerId, teamId);
  }
  // Пара «висящих» приглашений и заявок для демонстрации интерфейса капитана
  run("INSERT INTO team_join_requests (team_id, player_id, message, status, created_at) VALUES (?, ?, ?, 'pending', ?)", teamIds[0], freeAgentPlayerId, 'Готов усилить midfield и выкладываться в каждом матче. Есть опыт 6×6.', iso(-2, 15));
  run("INSERT INTO team_join_requests (team_id, player_id, message, status, created_at) VALUES (?, ?, ?, 'pending', ?)", teamIds[5], freeAgentPlayerId, 'Хочу попробовать силы в «Соколе».', iso(-1, 16));

  // ── 4. Сезоны и режимы ──
  const archiveStart = addDays(now, -135);
  const archiveEnd = addDays(now, -47);
  const archiveYear = archiveStart.getUTCFullYear();
  const season1Id = run(
    "INSERT INTO seasons (name, slug, starts_at, ends_at, status, archived_at, created_at) VALUES (?, 'season-1', ?, ?, 'archived', ?, ?)",
    `Сезон 1 · Осень ${archiveYear}`, archiveStart.toISOString(), archiveEnd.toISOString(), archiveEnd.toISOString(), archiveStart.toISOString(),
  ).lastInsertRowid;

  const season2Start = addDays(now, -45);
  const season2End = addDays(now, 45);
  const season2Name = seasonNameFor(season2Start, 2);
  const season2Id = run(
    "INSERT INTO seasons (name, slug, starts_at, ends_at, status, created_at) VALUES (?, 'season-2', ?, ?, 'active', ?)",
    season2Name, season2Start.toISOString(), season2End.toISOString(), season2Start.toISOString(),
  ).lastInsertRowid;

  const MODES = [
    {
      slug: 'game', name: 'Игра', tagline: 'Классика 6×6',
      description: 'Стандартный матч 6 на 6 с двумя запасными. Победа — 5 очков команде и по 3 каждому игроку стартовой шестёрки. Ничья — 2 очка команде и по 1 игрокам основы. Сухой матч — ещё по 2 очка команде и вратарям/защитникам.',
      schedule: 'Каждую субботу и воскресенье · 18:00–22:00 · Арена 6×6',
      slot_limit: 8, registration_deadline: iso(25, 23, 59), prize_info: 'Победа: +5 команде, +3 игрокам основы · Ничья: +2 / +1 · Сухой матч: +2', sort: 1,
    },
    {
      slug: 'rating', name: 'Рейтинговый', tagline: 'Каждая игра на вес золота',
      description: 'Очки не начисляются из воздуха: при победе часть очков переходит от проигравшей команды к победителю. Формула переноса: 5 + 2 × разница мячей, но не более 25 очков за матч. Проигравший не может уйти в минус. При ничьей переноса нет — команды получают по 2 очка.',
      schedule: 'По договорённости капитанов · среда и четверг · 19:00–22:00',
      slot_limit: 8, registration_deadline: iso(25, 23, 59), prize_info: 'Перенос очков: 5 + 2 × разница мячей (максимум 25) от проигравшего к победителю', sort: 2,
    },
    {
      slug: 'tournament', name: 'Турнир', tagline: 'Кубок каждый месяц',
      description: 'Ежемесячный турнир на выбывание. Первые три команды получают очки в общий зачёт сезона: команды +100/+60/+30, игроки +10/+6/+3. Чемпион забирает трофей: +15 очков команде и +10 каждому игроку состава. Запись открывается в начале месяца.',
      schedule: 'Каждый месяц · финальный день — последняя суббота · 12:00–20:00',
      slot_limit: 8, registration_deadline: null, prize_info: '1 место: +100 команде, +10 игрокам и трофей · 2 место: +60 / +6 · 3 место: +30 / +3', sort: 3,
    },
  ];
  for (const m of MODES) {
    run(
      'INSERT INTO modes (slug, name, tagline, description, schedule, slot_limit, registration_deadline, prize_info, sort, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
      m.slug, m.name, m.tagline, m.description, m.schedule, m.slot_limit, m.registration_deadline, m.prize_info, m.sort,
    );
  }
  const modeIds = { game: 1, rating: 2, tournament: 3 };

  // ── 5. Турниры ──
  const monthGenitive: Record<string, string> = {
    '01': 'января', '02': 'февраля', '03': 'марта', '04': 'апреля', '05': 'мая', '06': 'июня',
    '07': 'июля', '08': 'августа', '09': 'сентября', '10': 'октября', '11': 'ноября', '12': 'декабря',
  };
  const decMonth = new Date(now.getTime() - 12 * 86400000).toISOString().slice(0, 7);
  const janMonth = new Date(now.getTime() + 12 * 86400000).toISOString().slice(0, 7);
  const decMonthNum = decMonth.slice(5, 7);
  const janMonthNum = janMonth.slice(5, 7);
  const decTitle = `Кубок ${monthGenitive[decMonthNum] ?? 'месяца'}`;
  const janTitle = `Кубок ${monthGenitive[janMonthNum] ?? 'месяца'}`;
  const tournamentDecId = run(
    `INSERT INTO tournaments (season_id, title, month, description, registration_deadline, slot_limit, status, prize_info, created_at)
     VALUES (?, ?, ?, ?, ?, 8, 'completed', ?, ?)`,
    season2Id, decTitle, decMonth,
    'Зимний кубок на выбывание: два полуфинала, матч за третье место и финал в один игровой день.',
    iso(-20, 23, 59), '1 место: +100 команде, +10 игрокам и трофей · 2 место: +60 / +6 · 3 место: +30 / +3', iso(-25, 12),
  ).lastInsertRowid;

  const tournamentJanId = run(
    `INSERT INTO tournaments (season_id, title, month, description, registration_deadline, slot_limit, status, prize_info, created_at)
     VALUES (?, ?, ?, ?, ?, 8, 'registration', ?, ?)`,
    season2Id, janTitle, janMonth,
    'Первый кубок нового месяца. Восемь команд, плей-офф в один день, трофей и весомый бонус в общий зачёт сезона.',
    iso(11, 23, 59), '1 место: +100 команде, +10 игрокам и трофей · 2 место: +60 / +6 · 3 место: +30 / +3', iso(-2, 12),
  ).lastInsertRowid;

  // ── 6. Архивный сезон 1: рейтинги, турниры, снимок, награды ──
  const archivedTournaments = [
    { title: `Кубок ${monthGenitive[new Date(archiveStart.getTime() + 5 * 86400000).toISOString().slice(5, 7)]}`, month: new Date(archiveStart.getTime() + 5 * 86400000).toISOString().slice(0, 7), order: [2, 1, 0] },
    { title: `Кубок ${monthGenitive[new Date(archiveStart.getTime() + 35 * 86400000).toISOString().slice(5, 7)]}`, month: new Date(archiveStart.getTime() + 35 * 86400000).toISOString().slice(0, 7), order: [1, 0, 2] },
  ];
  const archivedTournamentIds: number[] = [];
  archivedTournaments.forEach((at, idx) => {
    const tid = run(
      `INSERT INTO tournaments (season_id, title, month, description, registration_deadline, slot_limit, status, prize_info, created_at)
       VALUES (?, ?, ?, ?, ?, 8, 'completed', ?, ?)`,
      season1Id, at.title, at.month, 'Турнир архивного сезона.', iso(-135 + idx * 30, 23, 59), 'Топ-3: 100/60/30 очков командам', iso(-135 + idx * 30, 10),
    ).lastInsertRowid;
    archivedTournamentIds.push(tid);
    at.order.forEach((teamIdx, placeIdx) => {
      const place = placeIdx + 1;
      const roster = rosters[teamIdx].map((p) => p.playerId);
      run('INSERT INTO tournament_results (tournament_id, place, team_id, roster_json, created_at) VALUES (?, ?, ?, ?, ?)', tid, place, teamIds[teamIdx], JSON.stringify(roster), iso(-135 + idx * 30 + 10, 20));
      if (place === 1) {
        run("INSERT INTO trophies (kind, title, season_id, tournament_id, team_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)", `Обладатель трофея «${at.title}»`, season1Id, tid, teamIds[teamIdx], iso(-135 + idx * 30 + 10, 20));
        for (const pid of roster) {
          run("INSERT INTO trophies (kind, title, season_id, tournament_id, player_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)", `Победитель «${at.title}»`, season1Id, tid, pid, iso(-135 + idx * 30 + 10, 20));
        }
      }
    });
  });

  const archivedTeamStats = [
    { idx: 0, points: 368, bonus: 0, m: 16, w: 10, d: 4, l: 2, gf: 41, ga: 21, cs: 4, tr: 0 },
    { idx: 1, points: 412, bonus: 115, m: 16, w: 12, d: 3, l: 1, gf: 44, ga: 17, cs: 6, tr: 1 },
    { idx: 2, points: 341, bonus: 115, m: 16, w: 9, d: 3, l: 4, gf: 36, ga: 25, cs: 3, tr: 1 },
    { idx: 3, points: 298, bonus: 0, m: 16, w: 8, d: 3, l: 5, gf: 33, ga: 28, cs: 2, tr: 0 },
    { idx: 4, points: 270, bonus: 0, m: 16, w: 7, d: 3, l: 6, gf: 29, ga: 27, cs: 3, tr: 0 },
    { idx: 5, points: 251, bonus: 0, m: 16, w: 6, d: 4, l: 6, gf: 27, ga: 30, cs: 2, tr: 0 },
    { idx: 6, points: 214, bonus: 0, m: 16, w: 5, d: 2, l: 9, gf: 21, ga: 34, cs: 1, tr: 0 },
    { idx: 7, points: 190, bonus: 0, m: 16, w: 4, d: 2, l: 10, gf: 19, ga: 39, cs: 0, tr: 0 },
  ];
  for (const ts of archivedTeamStats) {
    run(
      `INSERT INTO team_ratings (season_id, team_id, points, match_points, bonus_points, matches, wins, draws, losses, goals_for, goals_against, clean_sheets, trophies)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      season1Id, teamIds[ts.idx], ts.points, ts.points - ts.bonus, ts.bonus, ts.m, ts.w, ts.d, ts.l, ts.gf, ts.ga, ts.cs, ts.tr,
    );
  }

  const archivedOverrides: Record<string, { points: number; goals: number; assists: number; matches: number; wins: number; draws: number; losses: number; mvp: number; bonus: number; trophies: number; yellow: number }> = {
    '0-0': { points: 88, goals: 19, assists: 10, matches: 16, wins: 10, draws: 4, losses: 2, mvp: 4, bonus: 0, trophies: 0, yellow: 2 },
    '1-0': { points: 96, goals: 21, assists: 9, matches: 16, wins: 12, draws: 3, losses: 1, mvp: 6, bonus: 20, trophies: 1, yellow: 1 },
    '2-0': { points: 81, goals: 12, assists: 16, matches: 16, wins: 9, draws: 3, losses: 4, mvp: 3, bonus: 20, trophies: 1, yellow: 3 },
  };
  for (let t = 0; t < TEAMS.length; t++) {
    const ts = archivedTeamStats[t];
    for (let s = 0; s < 8; s++) {
      const p = rosters[t][s];
      const override = archivedOverrides[`${t}-${s}`];
      let goals = 0, assists = 0, matches = 14, mvp = 0, clean = 0, yellow = 0, red = 0, bonus = 0, trophies = 0;
      let wins = Math.round((ts.w * 14) / 16);
      const draws = Math.round((ts.d * 14) / 16);
      const losses = Math.max(0, matches - wins - draws);
      if (s === 1) { matches = 15; wins = Math.round((ts.w * 15) / 16); goals = 0; assists = 1; clean = ts.cs; }
      else if (s === 2) { matches = 15; goals = 2; assists = 2; clean = Math.max(1, ts.cs - 1); }
      else if (s === 3) { matches = 14; goals = 3; assists = 5; }
      else if (s === 4) { matches = 15; goals = 4 + (t % 2); assists = 6; mvp = 1; }
      else if (s === 5) { matches = 15; goals = 7 + (t % 3); assists = 3; mvp = 1; }
      else if (s === 6) { matches = 10; wins = Math.round((ts.w * 10) / 16); goals = 1; assists = 1; }
      else if (s === 7) { matches = 11; wins = Math.round((ts.w * 11) / 16); goals = 4; assists = 2; }
      yellow = (t + s) % 4 === 0 ? 2 : 1;
      const d2 = Math.max(0, matches - wins - draws);
      let points = override ? override.points : goals * 3 + assists * 2 + matches + wins * 3 + mvp * 3 + clean * 2 - yellow;
      if (!override && (t === 1 || t === 2) && s >= 3) { bonus = 20; trophies = 1; }
      if (override) {
        goals = override.goals; assists = override.assists; matches = override.matches; wins = override.wins;
        mvp = override.mvp; bonus = override.bonus; trophies = override.trophies; yellow = override.yellow;
        points = override.points;
      }
      const finalLosses = override ? override.losses : d2;
      run(
        `INSERT INTO player_ratings (season_id, player_id, points, match_points, bonus_points, matches, wins, draws, losses, goals, assists, mvp, clean_sheets, yellow_cards, red_cards, trophies)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        season1Id, p.playerId, points, points - bonus, bonus, matches, wins, override ? override.draws : draws, finalLosses,
        goals, assists, mvp, clean, yellow, red, trophies,
      );
    }
  }
  // Снимок сезона 1 в архив + награды
  const snapshot1 = buildSeasonSnapshot(season1Id);
  run(
    'INSERT INTO season_archives (season_id, name, starts_at, ends_at, archived_at, snapshot_json) VALUES (?, ?, ?, ?, ?, ?)',
    season1Id, `Сезон 1 · Осень ${archiveYear}`, archiveStart.toISOString(), archiveEnd.toISOString(), archiveEnd.toISOString(), JSON.stringify(snapshot1),
  );
  const teamAwardTitles: Record<number, string> = { 1: 'Чемпион сезона', 2: 'Серебряный призёр сезона', 3: 'Бронзовый призёр сезона' };
  const playerAwardTitles: Record<number, string> = { 1: 'Лучший игрок сезона', 2: 'Второй игрок сезона', 3: 'Третий игрок сезона' };
  for (const t of snapshot1.awards.teams) {
    run("INSERT INTO trophies (kind, title, season_id, team_id, place, awarded_at) VALUES ('season_award', ?, ?, ?, ?, ?)", `${teamAwardTitles[t.rank]} · Сезон 1`, season1Id, t.teamId, t.rank, archiveEnd.toISOString());
  }
  for (const p of snapshot1.awards.players) {
    run("INSERT INTO trophies (kind, title, season_id, player_id, place, awarded_at) VALUES ('season_award', ?, ?, ?, ?, ?)", `${playerAwardTitles[p.rank]} · Сезон 1`, season1Id, p.playerId, p.rank, archiveEnd.toISOString());
  }

  // ── 7. Матчи активного сезона ──
  interface MatchSpec {
    key: string; day: number; hour: number; minute?: number; mode: 'game' | 'rating' | 'tournament';
    tournamentId?: number; home: number; away: number; hs: number; as: number; status?: 'completed' | 'scheduled';
    venue?: string; videoUrl?: string | null;
  }
  const matchSpecs: MatchSpec[] = [
    { key: 'G1', day: -40, hour: 18, mode: 'game', home: 4, away: 6, hs: 2, as: 1 },
    { key: 'G2', day: -38, hour: 19, mode: 'game', home: 5, away: 7, hs: 3, as: 3 },
    { key: 'R1', day: -36, hour: 20, mode: 'rating', home: 0, away: 3, hs: 2, as: 0 },
    { key: 'G3', day: -35, hour: 18, mode: 'game', home: 0, away: 5, hs: 4, as: 1 },
    { key: 'G4', day: -33, hour: 19, mode: 'game', home: 1, away: 6, hs: 2, as: 0 },
    { key: 'G5', day: -31, hour: 18, mode: 'game', home: 2, away: 4, hs: 3, as: 2 },
    { key: 'R2', day: -30, hour: 20, mode: 'rating', home: 2, away: 1, hs: 1, as: 3 },
    { key: 'G6', day: -28, hour: 19, mode: 'game', home: 3, away: 0, hs: 1, as: 1 },
    { key: 'G7', day: -26, hour: 18, mode: 'game', home: 7, away: 2, hs: 2, as: 4 },
    { key: 'G8', day: -24, hour: 19, mode: 'game', home: 6, away: 0, hs: 0, as: 3 },
    { key: 'R3', day: -23, hour: 20, mode: 'rating', home: 4, away: 5, hs: 1, as: 1 },
    { key: 'G9', day: -21, hour: 18, mode: 'game', home: 1, away: 3, hs: 3, as: 1 },
    { key: 'G10', day: -19, hour: 19, mode: 'game', home: 5, away: 4, hs: 2, as: 1 },
    { key: 'G11', day: -17, hour: 18, mode: 'game', home: 7, away: 1, hs: 1, as: 3 },
    { key: 'G12', day: -15, hour: 19, mode: 'game', home: 0, away: 2, hs: 2, as: 2 },
    { key: 'R4', day: -14, hour: 20, mode: 'rating', home: 1, away: 0, hs: 0, as: 1, videoUrl: 'https://www.youtube.com/results?search_query=time+wrest+league' },
    { key: 'T1', day: -13, hour: 17, mode: 'tournament', tournamentId: tournamentDecId, home: 0, away: 2, hs: 3, as: 1 },
    { key: 'T2', day: -13, hour: 19, minute: 30, mode: 'tournament', tournamentId: tournamentDecId, home: 1, away: 3, hs: 3, as: 2 },
    { key: 'T3', day: -11, hour: 17, mode: 'tournament', tournamentId: tournamentDecId, home: 2, away: 3, hs: 4, as: 2 },
    { key: 'T4', day: -11, hour: 19, minute: 30, mode: 'tournament', tournamentId: tournamentDecId, home: 1, away: 0, hs: 3, as: 1, videoUrl: 'https://www.youtube.com/results?search_query=time+wrest+league' },
    { key: 'R5', day: -10, hour: 20, mode: 'rating', home: 5, away: 6, hs: 2, as: 0 },
    { key: 'G13', day: -6, hour: 18, mode: 'game', home: 3, away: 6, hs: 3, as: 2 },
    { key: 'R6', day: -5, hour: 20, mode: 'rating', home: 3, away: 2, hs: 2, as: 1 },
    { key: 'G14', day: -4, hour: 19, mode: 'game', home: 0, away: 7, hs: 3, as: 1 },
    { key: 'R7', day: -3, hour: 20, mode: 'rating', home: 4, away: 1, hs: 0, as: 2 },
    // Запланированные матчи
    { key: 'S1', day: 4, hour: 19, mode: 'game', home: 0, away: 2, hs: 0, as: 0, status: 'scheduled' },
    { key: 'S2', day: 6, hour: 20, mode: 'rating', home: 1, away: 4, hs: 0, as: 0, status: 'scheduled' },
    { key: 'S3', day: 8, hour: 18, minute: 30, mode: 'game', home: 3, away: 5, hs: 0, as: 0, status: 'scheduled' },
    { key: 'S4', day: 12, hour: 19, mode: 'game', home: 0, away: 7, hs: 0, as: 0, status: 'scheduled' },
  ];
  matchSpecs.sort((a, b) => a.day - b.day || a.hour - b.hour || (a.minute ?? 0) - (b.minute ?? 0));

  const rng = mulberry32(20261230);
  const matchIds: Record<string, number> = {};

  function pickWeighted<T>(items: T[], weights: number[], r: () => number): T {
    const total = weights.reduce((a, b) => a + b, 0);
    let x = r() * total;
    for (let i = 0; i < items.length; i++) {
      x -= weights[i];
      if (x <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function posWeight(pos: string, slot: number, starter: boolean): number {
    let w = pos === 'FWD' ? 6 : pos === 'MID' ? 3.2 : pos === 'DEF' ? 1.3 : 0.04;
    if (slot === 0) w *= 2.6; // капитаны — звёзды атаки
    if (!starter) w *= 0.55;
    return w;
  }

  for (const ms of matchSpecs) {
    const playedAt = iso(ms.day, ms.hour, ms.minute ?? 0);
    const modeId = modeIds[ms.mode];
    const status = ms.status ?? 'completed';
    const homeId = teamIds[ms.home];
    const awayId = teamIds[ms.away];
    const tournamentId = ms.mode === 'tournament' ? ms.tournamentId ?? null : null;
    const matchId = run(
      `INSERT INTO matches (season_id, mode_id, tournament_id, home_team_id, away_team_id, home_score, away_score, played_at, venue, video_url, note, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      season2Id, modeId, tournamentId, homeId, awayId,
      status === 'completed' ? ms.hs : 0, status === 'completed' ? ms.as : 0,
      playedAt, 'Арена 6×6, Москва', ms.videoUrl ?? null,
      ms.mode === 'tournament' ? `Кубок: ${ms.key.startsWith('T') ? 'плей-офф' : 'групповой этап'}` : null,
      status, adminId, playedAt, playedAt,
    ).lastInsertRowid;
    matchIds[ms.key] = matchId;

    // Ревизия создания (как будто матч внёс администратор)
    run(
      "INSERT INTO match_revisions (match_id, version, action, snapshot, created_by, created_at) VALUES (?, 1, 'create', '{}', ?, ?)",
      matchId, adminId, playedAt,
    );

    if (status !== 'completed') continue;

    const lineups: Array<{ playerId: number; teamId: number; starter: boolean; slot: number; teamIdx: number }> = [];
    for (const [teamIdx, teamId] of [[ms.home, homeId], [ms.away, awayId]] as Array<[number, number]>) {
      rosters[teamIdx].forEach((p, slot) => {
        const starter = slot < 6;
        run('INSERT INTO match_lineups (match_id, team_id, player_id, is_starter) VALUES (?, ?, ?, ?)', matchId, teamId, p.playerId, starter ? 1 : 0);
        lineups.push({ playerId: p.playerId, teamId, starter, slot, teamIdx });
      });
    }

    const goalsByTeam = new Map<number, number>([[homeId, ms.hs], [awayId, ms.as]]);
    const goalRec: Array<{ teamId: number; playerId: number; goals: number; assists: number }> = [];
    const getRec = (teamId: number, playerId: number) => {
      let r = goalRec.find((x) => x.teamId === teamId && x.playerId === playerId);
      if (!r) { r = { teamId, playerId, goals: 0, assists: 0 }; goalRec.push(r); }
      return r;
    };

    for (const [teamIdx, teamId] of [[ms.home, homeId], [ms.away, awayId]] as Array<[number, number]>) {
      const teamPlayers = lineups.filter((l) => l.teamId === teamId);
      const score = goalsByTeam.get(teamId) ?? 0;
      for (let g = 0; g < score; g++) {
        const scorer = pickWeighted(teamPlayers, teamPlayers.map((p) => posWeight(rosters[teamIdx][p.slot].position, p.slot, p.starter)), rng);
        const scorerPos = rosters[teamIdx][scorer.slot].position;
        run("INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, 'goal')", matchId, teamId, scorer.playerId);
        getRec(teamId, scorer.playerId).goals++;
        if (rng() < 0.72) {
          const others = teamPlayers.filter((p) => p.playerId !== scorer.playerId);
          const assistWeights = others.map((p) => {
            const pos = rosters[teamIdx][p.slot].position;
            let w = pos === 'MID' ? 5 : pos === 'FWD' ? 3.4 : pos === 'DEF' ? 2.2 : 0.25;
            if (p.slot === 0) w *= 1.4;
            if (!p.starter) w *= 0.5;
            return w;
          });
          const assister = pickWeighted(others, assistWeights, rng);
          // не даём одному игроку отдавать больше передач, чем голов у команды
          if (assister && scorerPos !== 'GK') {
            run("INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, 'assist')", matchId, teamId, assister.playerId);
            getRec(teamId, assister.playerId).assists++;
          }
        }
      }
      // карточки
      const starters = teamPlayers.filter((p) => p.starter);
      if (rng() < 0.5) {
        const p = pickWeighted(starters, starters.map(() => 1), rng);
        run("INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, 'yellow')", matchId, teamId, p.playerId);
        if (rng() < 0.14) {
          const p2 = pickWeighted(starters.filter((x) => x.playerId !== p.playerId), starters.filter((x) => x.playerId !== p.playerId).map(() => 1), rng);
          run("INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, 'yellow')", matchId, teamId, p2.playerId);
        }
      }
      if (rng() < 0.05) {
        const p = pickWeighted(starters, starters.map(() => 1), rng);
        run("INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, 'red')", matchId, teamId, p.playerId);
      }
    }

    // MVP: из игроков заявки, с весом за голы/ассисты и победу
    const homeWon = ms.hs > ms.as;
    const awayWon = ms.as > ms.hs;
    const mvpCandidates = lineups.filter((l) => l.starter);
    const mvpWeights = mvpCandidates.map((l) => {
      const rec = goalRec.find((r) => r.playerId === l.playerId && r.teamId === l.teamId);
      const teamWon = l.teamId === homeId ? homeWon : awayWon;
      let w = 1 + (rec?.goals ?? 0) * 5 + (rec?.assists ?? 0) * 3 + (teamWon ? 4 : 0);
      if (!rec) w *= 0.5;
      return w;
    });
    const mvp = pickWeighted(mvpCandidates, mvpWeights, rng);
    run('UPDATE matches SET mvp_player_id = ? WHERE id = ?', mvp.playerId, matchId);
  }

  // Результаты Кубка (турнир завершён): 1 Титан, 2 Шторм, 3 Вектор
  const podium: Array<[number, number]> = [[1, 1], [2, 0], [3, 2]];
  for (const [place, teamIdx] of podium) {
    const roster = rosters[teamIdx].map((p) => p.playerId);
    run('INSERT INTO tournament_results (tournament_id, place, team_id, roster_json, created_at) VALUES (?, ?, ?, ?, ?)', tournamentDecId, place, teamIds[teamIdx], JSON.stringify(roster), iso(-11, 22));
    if (place === 1) {
      run("INSERT INTO trophies (kind, title, season_id, tournament_id, team_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)", `Обладатель трофея «${decTitle}»`, season2Id, tournamentDecId, teamIds[teamIdx], iso(-11, 22));
      for (const pid of roster) {
        run("INSERT INTO trophies (kind, title, season_id, tournament_id, player_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)", `Победитель «${decTitle}»`, season2Id, tournamentDecId, pid, iso(-11, 22));
      }
    }
  }

  // ── 8. Записи команд в режимы ──
  const reg = (modeId: number, teamIdx: number, tournamentId: number | null, daysAgo: number) => {
    run(
      "INSERT INTO registrations (mode_id, season_id, tournament_id, team_id, status, registered_by, created_at) VALUES (?, ?, ?, ?, 'active', ?, ?)",
      modeId, season2Id, tournamentId, teamIds[teamIdx], rosters[teamIdx][0].userId, iso(daysAgo, 12),
    );
  };
  for (let t = 0; t < 8; t++) reg(modeIds.game, t, null, -30 + t);
  for (const t of [0, 1, 2, 3, 5, 6]) reg(modeIds.rating, t, null, -29 + t);
  // Кубок декабря (завершён): полуфиналисты
  for (const t of [0, 1, 2, 3]) reg(modeIds.tournament, t, tournamentDecId, -22 + t);
  // Кубок января (открытая запись): 5 команд
  for (const t of [0, 1, 2, 4, 7]) reg(modeIds.tournament, t, tournamentJanId, -1);

  // Пересчёт активного сезона (очки, агрегаты, топы)
  const recalc = recalculateSeason(season2Id);

  // ── 9. Новости и лайки ──
  const newsItems: Array<{
    slug: string; title: string; category: string; excerpt: string; body: string; image: string;
    link?: string | null; linkLabel?: string | null; daysAgo: number; published: boolean;
  }> = [
    {
      slug: 'kubok-yanvarya', title: `«${janTitle}»: запись открыта — успейте до ${addDays(now, 11).getUTCDate()} ${monthGenitive[janMonthNum]}`,
      category: 'announcement',
      excerpt: 'Первый турнир нового месяца соберёт восемь команд. Капитан, собирай состав: в заявке должно быть минимум 6 игроков.',
      body: `Организаторы лиги открывают запись на «${janTitle}». Турнир пройдёт в формате плей-офф в один игровой день: четвертьфиналы, полуфиналы, матч за третье место и финал.\n\nК участию приглашаются команды, в составе которых не менее 6 игроков. Запись доступна капитанам в разделе «Режимы»: выберите «Турнир» и нажмите «Подать заявку». Количество мест ограничено: всего 8 слотов, свободные места разлетаются быстро.\n\nПризовой фонд в зачёт сезона: команда-победитель получает +100 очков, серебряный призёр — +60, бронзовый — +30. Игроки призёров получают +10/+6/+3 соответственно. Чемпион дополнительно забирает трофей: +15 очков команде и +10 каждому игроку состава.\n\nДедлайн заявок — ${addDays(now, 11).getUTCDate()} ${monthGenitive[janMonthNum]} включительно. Жеребьёвка — сразу после закрытия записи.`,
      image: '/media/news/kubok-yanvarya.svg', link: '/modes#tournament', linkLabel: 'Подать заявку', daysAgo: 1, published: true,
    },
    {
      slug: 'shtorm-titan-match-tura', title: '«Шторм» вырвал победу у «Титана» в рейтинговом матче тура',
      category: 'match',
      excerpt: 'Единственный гол решил судьбу центральной встречи: «Шторм» обыграл «Титан» 1:0 и забрал 7 рейтинговых очков у прямого конкурента.',
      body: `Центральный матч тура в рейтинговом режиме прошёл в напряжённой борьбе. «Шторм» на выезде оказался точнее: единственный мяч во втором тайме принёс гостям победу 1:0.\n\nПо правилам рейтингового режима победитель забирает у проигравшего 5 очков плюс 2 за каждый мяч разницы. Итог матча: перенос 7 очков в пользу «Шторма». «Титан» сохранил очки за участие в матче и не ушёл в минус.\n\nВстреча заметно обострила борьбу за первое место в общем зачёте. Следующий рейтинговый матч тура — «Титан» против «Атланта» — уже в расписании.`,
      image: '/media/news/match-tura.svg', link: `/matches/${matchIds.R4}`, linkLabel: 'Смотреть матч и статистику', daysAgo: 13, published: true,
    },
    {
      slug: 'kubok-dekabrya-itogi', title: `«Титан» — обладатель «${decTitle}»`,
      category: 'event',
      excerpt: `В финале казанцы обыграли «Шторм» со счётом 3:1, забрали трофей и 115 очков в зачёт сезона. «Вектор» стал бронзовым призёром.`,
      body: `Финал «${decTitle}» оправдал ожидания: «Титан» и «Шторм» выдали открытый матч с обилием моментов. Сильнее оказались казанцы — 3:1.\n\n«Титан» получает +100 очков как победитель турнира, ещё +15 — за трофей. Каждый игрок чемпионского состава заработал +10 за первое место и +10 за трофей.\n\nВ матче за третье место «Вектор» уверенно переиграл «Импульс» — 4:2. Бронзовый призёр пополнил копилку на 30 командных и 3 индивидуальных очка.\n\nВсе результаты, составы и начисления уже отражены в рейтинге сезона. Следующий шанс побороться за трофей — «${janTitle}».`,
      image: '/media/news/kubok-dekabrya.svg', link: `/matches/${matchIds.T4}`, linkLabel: 'Смотреть финал', daysAgo: 10, published: true,
    },
    {
      slug: 'reytingovyy-rezhim-kak-rabotaet-perenos', title: 'Рейтинговый режим: как перенос очков меняет таблицу',
      category: 'news',
      excerpt: '5 очков плюс 2 за каждый мяч разницы — максимум 25. Разбираем формулу на примерах и объясняем, почему проигравший не уходит в минус.',
      body: `Главная интрига рейтингового режима — очки не появляются из воздуха, а переходят от проигравшего к победителю. Формула простая: 5 + 2 × разница мячей, но не более 25 очков за один матч.\n\nПример: победа 1:0 приносит победителю 7 очков (5 + 2×1), победа 3:0 — 11 очков, а разгром 10:0 упрётся в потолок 25 очков. При ничьей переноса нет: обе команды получают по 2 очка.\n\nВажная деталь: команда не может уйти в минус. Если у проигравшего перед матчем 0 очков, он отдаст максимум то, что заработал за участие во встрече.\n\nИгроки в рейтинговом матче получают очки по общим правилам: гол +3, ассист +2, участие +1, победа +3 каждому игроку основы, MVP +3, сухой матч +2 вратарям и защитникам. Полная таблица коэффициентов — в разделе «Правила» и в «Досье» лиги.`,
      image: '/media/news/rating-rezhim.svg', link: '/rules#scoring', linkLabel: 'Таблица коэффициентов', daysAgo: 7, published: true,
    },
    {
      slug: 'orion-otkryl-nabor', title: '«Орион» открыл набор: команде нужны защитник и нападающий',
      category: 'announcement',
      excerpt: 'Новосибирская команда ищет усиление перед «Кубком месяца». Свободные агенты могут подать заявку из аккаунта игрока.',
      body: `«Орион» объявил о наборе двух игроков: защитника и нападающего. Команда выступает в лиге с первого сезона и сейчас строит молодой состав вокруг капитана Павла Комарова.\n\nЧтобы попробовать силы, зарегистрируйтесь как игрок, откройте вкладку «Команда» и подайте заявку в «Орион». Капитан подтвердит вступление — и вы в составе!\n\nНапомним: в заявке команды 8 человек — 6 игроков основы и 2 запасных. Один игрок может состоять только в одной команде одновременно.`,
      image: '/media/news/orion-nabor.svg', link: `/teams/${teamIds[7]}`, linkLabel: 'Карточка «Ориона»', daysAgo: 4, published: true,
    },
    {
      slug: 'sezon-2-v-razgare', title: 'Сезон 2 в разгаре: как устроена борьба за очки и трофеи',
      category: 'news',
      excerpt: 'Сезон длится три месяца, после чего очки обнуляются, а победители попадают в архив сезонов. Рассказываем, как не потерять место в топе.',
      body: `Каждый сезон в «TIME WREST» длится ровно три месяца. По его окончании все показатели игроков и команд обнуляются: итоги сохраняются в архиве сезонов, победители получают награды и трофеи, а лига автоматически запускает новый сезон.\n\nОчки игрокам и командам начисляются автоматически после сохранения статистики матча администратором. Пересчёт происходит в момент сохранения — таблица обновляется мгновенно. При равенстве очков работают тай-брейки: у игроков — больше голов, затем ассистов и меньше матчей; у команд — трофеи месячных турниров, разница мячей и забитые голы.\n\nВ топ-3 сезона попадают самые стабильные. Именно они получают призы и награды от организаторов. Не забывайте: помимо личных очков, важны командные результаты в «Игре», «Рейтинге» и ежемесячных турнирах.`,
      image: '/media/news/sezon-2.svg', link: '/top', linkLabel: 'Открыть топы', daysAgo: 2, published: true,
    },
    {
      slug: 'novogodniy-match-zvezd', title: 'Черновик: анонс новогоднего матча звёзд',
      category: 'event', excerpt: 'Черновик новости — виден только в админ-панели.',
      body: 'Текст черновика. Опубликуйте новость, чтобы она появилась в ленте.', image: '/media/news/novogodniy.svg',
      link: null, linkLabel: null, daysAgo: 0, published: false,
    },
  ];
  const newsIds: Record<string, number> = {};
  for (const n of newsItems) {
    const pid = run(
      `INSERT INTO news (slug, title, category, excerpt, body, image_url, link_url, link_label, is_published, published_at, author_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      n.slug, n.title, n.category, n.excerpt, n.body, n.image, n.link ?? null, n.linkLabel ?? null, n.published ? 1 : 0,
      iso(-n.daysAgo, 11), n.slug.includes('kubok-dekabrya') || n.slug.includes('reytingovyy') ? secondAdminId : adminId, iso(-n.daysAgo, 11),
    ).lastInsertRowid;
    newsIds[n.slug] = pid;
  }
  // Лайки: детерминированно распределяем по пользователям
  const allUsers = allUserIds();
  const likeTargets: Record<string, number> = {
    'kubok-yanvarya': 23, 'shtorm-titan-match-tura': 31, 'kubok-dekabrya-itogi': 38,
    'reytingovyy-rezhim-kak-rabotaet-perenos': 17, 'orion-otkryl-nabor': 12, 'sezon-2-v-razgare': 20,
  };
  let likeSeed = 0;
  // Шаг 3 взаимно прост с числом пользователей (70), поэтому лайки распределяются без повторов
  for (const [slug, count] of Object.entries(likeTargets)) {
    for (let i = 0; i < count; i++) {
      const uid = allUsers[(i * 3 + likeSeed * 11) % allUsers.length];
      run('INSERT OR IGNORE INTO news_likes (news_id, user_id, created_at) VALUES (?, ?, ?)', newsIds[slug], uid, iso(-newsItems.find((n) => n.slug === slug)!.daysAgo + 1, 12));
    }
    likeSeed++;
  }

  // ── 10. Спонсоры, заявки, донаты ──
  const sponsorsData: Array<{
    name: string; kind: 'company' | 'person'; entityType: 'team' | 'player'; teamIdx?: number; playerRef?: [number, number];
    logo: string | null; amount: number; startDay: number; endDay: number; status: 'active' | 'completed' | 'hidden'; notes: string;
  }> = [
    { name: 'Nord Energy', kind: 'company', entityType: 'team', teamIdx: 0, logo: '/media/sponsors/nord-energy.svg', amount: 120000, startDay: -20, endDay: 70, status: 'active', notes: 'Энергетический напиток — титульный партнёр «Шторма».' },
    { name: 'Волга Моторс', kind: 'company', entityType: 'team', teamIdx: 1, logo: '/media/sponsors/volga-motors.svg', amount: 95000, startDay: -15, endDay: 60, status: 'active', notes: 'Автосалон, партнёр «Титана».' },
    { name: 'Анна Смирнова', kind: 'person', entityType: 'player', playerRef: [0, 0], logo: '/media/sponsors/anna-smirnova.svg', amount: 20000, startDay: -10, endDay: 50, status: 'active', notes: 'Частное лицо, поддерживает Максима Волкова.' },
    { name: 'ProForma Sport', kind: 'company', entityType: 'player', playerRef: [1, 0], logo: '/media/sponsors/proforma-sport.svg', amount: 18000, startDay: -5, endDay: 85, status: 'active', notes: 'Бренд спортивной экипировки, спонсор Даниила Орлова.' },
    { name: 'Гранит Банк', kind: 'company', entityType: 'team', teamIdx: 2, logo: '/media/sponsors/granit-bank.svg', amount: 80000, startDay: -120, endDay: -30, status: 'completed', notes: 'Контракт завершён, логотип скрыт автоматически.' },
  ];
  for (const s of sponsorsData) {
    run(
      `INSERT INTO sponsors (name, kind, entity_type, team_id, player_id, logo_url, amount, currency, starts_at, ends_at, status, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'RUB', ?, ?, ?, ?, ?, ?)`,
      s.name, s.kind, s.entityType,
      s.entityType === 'team' ? teamIds[s.teamIdx!] : null,
      s.entityType === 'player' && s.playerRef ? rosters[s.playerRef[0]][s.playerRef[1]].playerId : null,
      s.logo, s.amount, iso(s.startDay, 10), iso(s.endDay, 23), s.status, s.notes, adminId, iso(s.startDay, 10),
    );
  }
  const apps = [
    { name: 'Кофейня «Темп»', company: 'ИП Соколова', email: 'hello@temp-coffee.ru', phone: '+7 900 111-22-33', tt: 'team', teamIdx: 0, amount: 90000, months: 3, status: 'new', msg: 'Хотим поддерживать «Шторм» и угощать болельщиков кофе на матчах.', notes: null, daysAgo: 1 },
    { name: 'Сергей Ковалёв', company: null, email: 's.kovalev@example.com', phone: '+7 900 222-33-44', tt: 'player', playerRef: [0, 0] as [number, number], amount: 15000, months: 2, status: 'new', msg: 'Личная поддержка Максима Волкова.', notes: null, daysAgo: 2 },
    { name: 'СтройДом', company: 'ООО «СтройДом»', email: 'partners@stroydom.ru', phone: '+7 900 333-44-55', tt: 'team', teamIdx: 1, amount: 110000, months: 6, status: 'negotiating', msg: 'Обсуждаем размещение логотипа на форме и в соцсетях.', notes: 'Созвон в пятницу, уточнить макет логотипа.', daysAgo: 4 },
    { name: 'Nord Energy', company: 'ООО «Норд Энерджи»', email: 'marketing@nord-energy.ru', phone: '+7 900 444-55-66', tt: 'team', teamIdx: 0, amount: 120000, months: 3, status: 'active', msg: 'Титульное партнёрство «Шторма».', notes: 'Договор подписан, логотип загружен.', daysAgo: 21 },
    { name: 'Гранит Банк', company: 'ПАО «Гранит Банк»', email: 'pr@granit-bank.ru', phone: '+7 900 555-66-77', tt: 'team', teamIdx: 2, amount: 80000, months: 3, status: 'completed', msg: 'Сезонное партнёрство с «Вектором».', notes: 'Контракт завершён.', daysAgo: 121 },
  ];
  for (const a of apps) {
    run(
      `INSERT INTO sponsorship_applications (applicant_name, company, contact_email, contact_phone, target_type, target_team_id, target_player_id, amount, duration_months, message, status, admin_notes, created_at, updated_at, processed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      a.name, a.company, a.email, a.phone, a.tt,
      a.tt === 'team' ? teamIds[a.teamIdx!] : null,
      a.tt === 'player' && a.playerRef ? rosters[a.playerRef[0]][a.playerRef[1]].playerId : null,
      a.amount, a.months, a.msg, a.status, a.notes, iso(-a.daysAgo, 13), a.status === 'new' ? null : iso(-a.daysAgo + 1, 15), a.status === 'new' ? null : adminId,
    );
  }

  // Демо-заявки на вступление в лигу (публичная форма /join → админка «Заявки в лигу»)
  const leagueApps = [
    { name: 'Кирилл Волков', contact: '+7 900 123-45-67', email: 'kirill.volkov@example.com', goal: 'player', position: 'MID', msg: 'Играю в мини-футбол 4 года, ищу команду на сезон. Удобно по будням после 19:00.', status: 'new', note: null, daysAgo: 0 },
    { name: 'Анна и Максим', contact: 'https://vk.com/id104427143', email: null, goal: 'team', position: null, msg: 'Хотим заявить свою команду 6×6, в составе уже 7 человек. Нужна помощь с регистрацией.', status: 'in_progress', note: 'Созвонились, ждём заявку на сайте.', daysAgo: 2 },
    { name: 'Дмитрий Крылов', contact: '@dkrylov', email: 'dkrylov@example.com', goal: 'player', position: 'GK', msg: 'Вратарь, готов играть по выходным. Есть опыт турниров 6×6.', status: 'accepted', note: 'Приглашён в «Импульс».', daysAgo: 5 },
  ];
  for (const a of leagueApps) {
    const processed = a.status !== 'new';
    run(
      `INSERT INTO league_applications (name, contact, email, goal, position, message, source, consent_at, status, admin_note, processed_by, processed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'site', ?, ?, ?, ?, ?, ?)`,
      a.name, a.contact, a.email, a.goal, a.position, a.msg,
      iso(-a.daysAgo, 12), a.status, a.note,
      processed ? adminId : null, processed ? iso(-a.daysAgo + 1, 15) : null, iso(-a.daysAgo, 12),
    );
  }

  const donations = [
    { name: 'Илья Болельщик', email: 'guest@timewrest.ru', anon: 0, amount: 5000, msg: 'За лучшую лигу 6×6!', status: 'paid', daysAgo: 6, target: 'league' as const },
    { name: null, email: 'anonymous@example.com', anon: 1, amount: 15000, msg: 'Пусть борьба будет яркой', status: 'paid', daysAgo: 3, target: 'league' as const },
    { name: 'Ольга Северова', email: 'guest2@timewrest.ru', anon: 0, amount: 3000, msg: 'На развитие детских секций при лиге', status: 'pending', daysAgo: 0, target: 'league' as const },
  ];
  for (const d of donations) {
    const pid = publicId('don');
    const paidAt = d.status === 'paid' ? iso(-d.daysAgo, 15) : null;
    const r = run(
      `INSERT INTO donations (public_id, donor_name, donor_email, is_anonymous, amount, currency, message, target_type, status, provider, receipt_sent_at, created_at, paid_at)
       VALUES (?, ?, ?, ?, ?, 'RUB', ?, ?, ?, 'demo', ?, ?, ?)`,
      pid, d.name, d.email, d.anon, d.amount, d.msg, d.target, d.status, paidAt, iso(-d.daysAgo, 14, 30), paidAt,
    );
    if (d.status === 'paid') {
      run(
        "INSERT INTO emails (to_email, subject, body, kind, created_at) VALUES (?, ?, ?, 'receipt', ?)",
        d.email, `Чек об оплате доната · ${pid}`,
        `Чек об оплате доната\nНомер операции: ${pid}\nСумма: ${d.amount} ₽\nДата: ${iso(-d.daysAgo, 15)}\nСпасибо за поддержку лиги!`,
        paidAt,
      );
      void r;
    }
  }

  // ── 11. Журнал аудита (демо-записи) ──
  const auditSeeds: Array<{ admin: number; adminName: string; action: string; entityType: string; entityId: number | null; summary: string; details: unknown; daysAgo: number }> = [
    { admin: adminId, adminName: 'Александр Громов', action: 'season.rollover', entityType: 'season', entityId: season1Id, summary: `Сезон «Сезон 1 · Осень ${archiveYear}» завершён и архивирован. Запущен «${season2Name}»`, details: { archivedSeasonId: season1Id, newSeasonId: season2Id, championTeam: 'Титан' }, daysAgo: 46 },
    { admin: adminId, adminName: 'Александр Громов', action: 'match.create', entityType: 'match', entityId: matchIds.T4, summary: `Создан матч #${matchIds.T4}: Титан 3:1 Шторм`, details: { matchId: matchIds.T4, version: 1 }, daysAgo: 11 },
    { admin: secondAdminId, adminName: 'Марина Соколова', action: 'news.publish', entityType: 'news', entityId: newsIds['kubok-dekabrya-itogi'], summary: `Опубликована новость «${newsItems[2].title}»`, details: { slug: 'kubok-dekabrya-itogi' }, daysAgo: 10 },
    { admin: adminId, adminName: 'Александр Громов', action: 'tournament.finalize', entityType: 'tournament', entityId: tournamentDecId, summary: `Турнир «${decTitle}» завершён, итоги внесены и очки пересчитаны`, details: { tournamentId: tournamentDecId, results: [{ place: 1, team: 'Титан' }, { place: 2, team: 'Шторм' }, { place: 3, team: 'Вектор' }] }, daysAgo: 11 },
    { admin: adminId, adminName: 'Александр Громов', action: 'sponsor.create', entityType: 'sponsor', entityId: 1, summary: 'Добавлен спонсор Nord Energy (команда «Шторм»)', details: { amount: 120000 }, daysAgo: 20 },
  ];
  for (const a of auditSeeds) {
    run(
      'INSERT INTO audit_log (admin_id, admin_name, action, entity_type, entity_id, summary, details_json, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      a.admin, a.adminName, a.action, a.entityType, a.entityId, a.summary, JSON.stringify(a.details), '127.0.0.1', iso(-a.daysAgo, 16),
    );
  }

  // Актуализируем JSON-снимки ревизий для сид-матчей (полные данные, чтобы работал откат)
  refreshSeedRevisions();

  // ── 12. Файл с демо-доступами ──
  const lines = [
    '╔══════════════════════════════════════════════════════════════════════╗',
    '║              TIME WREST · демо-доступы (локальный запуск)            ║',
    '╚══════════════════════════════════════════════════════════════════════╝',
    '',
    'ГОСТЬ (лайки, донаты, спонсорство):',
    '  email: guest@timewrest.ru      пароль: Guest123!',
    '',
    'ИГРОК / КАПИТАН «Шторма» (полный доступ к аккаунту и команде):',
    '  email: player@timewrest.ru     пароль: Player123!   (Максим Волков, капитан «Шторма»)',
    '',
    'СВОБОДНЫЙ АГЕНТ (заявка в команду, создание своей команды):',
    '  email: free@timewrest.ru       пароль: Player123!   (Артём Лебедев, без команды)',
    '',
    'Другие игроки: p02@timewrest.ru … p64@timewrest.ru, пароль Player123!',
    '',
    'АДМИНИСТРАТОР (вход через «Работник»: сначала одноразовый код, затем логин и пароль):',
    '  код:    ' + adminCode,
    '  логин:  admin',
    '  пароль: Admin123!',
    '',
    'ВТОРОЙ АДМИНИСТРАТОР (тот же уровень доступа — полные права):',
    '  код:    ' + secondAdminCode,
    '  логин:  admin2',
    '  пароль: Admin123!',
    '',
    'Коды одноразовые: после успешного входа код погашается. Новый код можно сгенерировать',
    'в аккаунте сотрудника («Сгенерировать новый код входа») или командой: npm run admin:code -- admin',
    '',
  ];
  const credText = lines.join('\n');
  try {
    const dir = getDataDir();
    fs.writeFileSync(path.join(dir, 'seed-credentials.txt'), credText, 'utf8');
  } catch {
    /* ignore */
  }
  log(credText);
  log(`[seed] готово: сезон «${season2Name}», матчей в пересчёте: ${recalc.matches}, игроков в рейтинге: ${recalc.ratedPlayers}, команд: ${recalc.ratedTeams}`);
  log(`[seed] активный сезон: ${season2Name} (${dayOnly(0)}), турнир декабря: «${decTitle}», открытый турнир: «${janTitle}» (дедлайн ${dayOnly(11)})`);

  return {
    adminCode,
    secondAdminCode,
    credentials: lines,
    summary: { season2Name, decTitle, janTitle, recalc, adminCode, secondAdminCode, adminId, secondAdminId, season2Id, season1Id, tournamentDecId, tournamentJanId, matchIds, teamIds, newsIds, freeAgentPlayerId, freeAgentUserId, guestIds },
  };

  function allUserIds(): number[] {
    return (getAll('SELECT id FROM users ORDER BY id') as Array<{ id: number }>).map((r) => r.id);
  }
}

function refreshSeedRevisions(): void {
  const rows = dbAll<{ id: number }>('SELECT id FROM matches');
  for (const r of rows) {
    const snap = getMatchSnapshot(r.id);
    if (!snap) continue;
    run("UPDATE match_revisions SET snapshot = ? WHERE match_id = ? AND action = 'create'", JSON.stringify(snap), r.id);
  }
}
