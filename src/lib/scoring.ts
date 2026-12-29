/**
 * Чистый движок начисления очков (без обращений к БД — используется и на сервере, и в UI).
 * Все коэффициенты берутся из «досье» (таблица scoring_rules), см. DEFAULT_RULES.
 */

export type RulesMap = Record<string, number>;

export interface RuleDefinition {
  key: string;
  value: number;
  label: string;
  description: string;
  category: 'player' | 'team' | 'match' | 'tournament' | 'rating';
  sort: number;
}

/** Значения по умолчанию — точно по таблице из ТЗ (раздел 5.1). */
export const DEFAULT_RULES: RuleDefinition[] = [
  { key: 'goal_player', value: 3, label: 'Гол', description: 'Начисляется автору гола', category: 'player', sort: 10 },
  { key: 'assist_player', value: 2, label: 'Ассист', description: 'Начисляется отдавшему голевую передачу', category: 'player', sort: 20 },
  { key: 'appearance_player', value: 1, label: 'Участие в матче — игрок', description: 'Каждому игроку из заявки на матч (основа и запасные)', category: 'player', sort: 30 },
  { key: 'appearance_team', value: 1, label: 'Участие в матче — команда', description: 'Команде за сыгранный матч', category: 'team', sort: 40 },
  { key: 'win_player', value: 3, label: 'Победа — игрок основы', description: 'Каждому игроку стартовой шестёрки победившей команды', category: 'match', sort: 50 },
  { key: 'win_team', value: 5, label: 'Победа — команда (обычная игра)', description: 'Команде-победителю в режимах «Игра» и «Турнир»', category: 'team', sort: 60 },
  { key: 'draw_player', value: 1, label: 'Ничья — игрок основы', description: 'Каждому игроку стартовой шестёрки при ничьей', category: 'match', sort: 70 },
  { key: 'draw_team', value: 2, label: 'Ничья — команда', description: 'Команде за ничью', category: 'team', sort: 80 },
  { key: 'loss_player', value: 0, label: 'Поражение — игрок', description: 'Обычно 0', category: 'match', sort: 90 },
  { key: 'loss_team', value: 0, label: 'Поражение — команда', description: 'Обычно 0', category: 'team', sort: 100 },
  { key: 'mvp_player', value: 3, label: 'MVP матча', description: 'Лучшему игроку матча', category: 'match', sort: 110 },
  { key: 'clean_sheet_player', value: 2, label: 'Сухой матч — вратарь/защитники', description: 'Игрокам позиций GK и DEF, если команда не пропустила', category: 'player', sort: 120 },
  { key: 'clean_sheet_team', value: 2, label: 'Сухой матч — команда', description: 'Команде, не пропустившей ни одного мяча', category: 'team', sort: 130 },
  { key: 'yellow_card_player', value: -1, label: 'Жёлтая карточка', description: 'Штраф игроку', category: 'player', sort: 140 },
  { key: 'red_card_player', value: -3, label: 'Красная карточка', description: 'Штраф игроку', category: 'player', sort: 150 },
  { key: 'trophy_player', value: 10, label: 'Трофей месячного турнира — игроки', description: 'Каждому игроку команды-чемпиона месячного турнира', category: 'tournament', sort: 160 },
  { key: 'trophy_team', value: 15, label: 'Трофей месячного турнира — команда', description: 'Команде-чемпиону месячного турнира', category: 'tournament', sort: 170 },
  { key: 'tournament_place_1_player', value: 10, label: 'Турнир: 1 место — игрокам', description: 'Игрокам команды-победителя', category: 'tournament', sort: 180 },
  { key: 'tournament_place_2_player', value: 6, label: 'Турнир: 2 место — игрокам', description: 'Игрокам серебряного призёра', category: 'tournament', sort: 181 },
  { key: 'tournament_place_3_player', value: 3, label: 'Турнир: 3 место — игрокам', description: 'Игрокам бронзового призёра', category: 'tournament', sort: 182 },
  { key: 'tournament_place_1_team', value: 100, label: 'Турнир: 1 место — команде', description: 'Команде-победителю', category: 'tournament', sort: 190 },
  { key: 'tournament_place_2_team', value: 60, label: 'Турнир: 2 место — команде', description: 'Серебряному призёру', category: 'tournament', sort: 191 },
  { key: 'tournament_place_3_team', value: 30, label: 'Турнир: 3 место — команде', description: 'Бронзовому призёру', category: 'tournament', sort: 192 },
  { key: 'rating_transfer_base', value: 5, label: 'Рейтинговый матч: база переноса', description: 'Базовая величина переноса очков от проигравшего к победителю', category: 'rating', sort: 200 },
  { key: 'rating_transfer_per_goal', value: 2, label: 'Рейтинговый матч: за каждый мяч разницы', description: 'Добавка к переносу за каждый мяч разницы в счёте', category: 'rating', sort: 210 },
  { key: 'rating_transfer_max', value: 25, label: 'Рейтинговый матч: максимум переноса', description: 'Потолок переноса очков за один матч', category: 'rating', sort: 220 },
];

export function defaultRulesMap(): RulesMap {
  const map: RulesMap = {};
  for (const r of DEFAULT_RULES) map[r.key] = r.value;
  return map;
}

export type EventType = 'goal' | 'assist' | 'yellow' | 'red';

export interface LineupEntry {
  playerId: number;
  teamId: number;
  isStarter: boolean;
  position?: string | null;
}

export interface EventEntry {
  teamId: number;
  playerId: number;
  type: EventType;
}

export interface ScoringMatch {
  id: number;
  modeSlug: string;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  mvpPlayerId: number | null;
  lineups: LineupEntry[];
  events: EventEntry[];
}

export interface PlayerPointResult {
  playerId: number;
  teamId: number;
  points: number;
  breakdown: Record<string, number>;
}

export interface TeamPointResult {
  teamId: number;
  opponentId: number;
  points: number;
  breakdown: Record<string, number>;
}

export interface MatchPointsResult {
  home: TeamPointResult;
  away: TeamPointResult;
  players: PlayerPointResult[];
}

function add(breakdown: Record<string, number>, key: string, value: number): void {
  if (!value) return;
  breakdown[key] = (breakdown[key] ?? 0) + value;
}

function sum(breakdown: Record<string, number>): number {
  return Object.values(breakdown).reduce((a, b) => a + b, 0);
}

/**
 * Очки игроков за матч (не зависят от порядка матчей).
 * Состав: стартовая шестёрка + до 2 запасных. Очки за победу/ничью получают только игроки основы
 * (как в ТЗ: «Победа +3 каждому игроку основы»), за участие — все заявленные.
 */
export function computePlayerPoints(match: ScoringMatch, rules: RulesMap): PlayerPointResult[] {
  const homeWon = match.homeScore > match.awayScore;
  const awayWon = match.awayScore > match.homeScore;
  const isDraw = match.homeScore === match.awayScore;

  interface Acc {
    teamId: number;
    isStarter: boolean;
    position: string;
    goals: number;
    assists: number;
    yellow: number;
    red: number;
    inLineup: boolean;
  }
  const acc = new Map<number, Acc>();
  for (const l of match.lineups) {
    acc.set(l.playerId, {
      teamId: l.teamId,
      isStarter: l.isStarter,
      position: (l.position ?? 'MID').toUpperCase(),
      goals: 0,
      assists: 0,
      yellow: 0,
      red: 0,
      inLineup: true,
    });
  }
  for (const e of match.events) {
    let a = acc.get(e.playerId);
    if (!a) {
      a = { teamId: e.teamId, isStarter: false, position: 'MID', goals: 0, assists: 0, yellow: 0, red: 0, inLineup: false };
      acc.set(e.playerId, a);
    }
    if (e.type === 'goal') a.goals++;
    else if (e.type === 'assist') a.assists++;
    else if (e.type === 'yellow') a.yellow++;
    else if (e.type === 'red') a.red++;
  }

  const results: PlayerPointResult[] = [];
  for (const [playerId, a] of acc) {
    const b: Record<string, number> = {};
    const isHome = a.teamId === match.homeTeamId;
    const teamConceded = isHome ? match.awayScore : match.homeScore;
    const teamWon = isHome ? homeWon : awayWon;
    const teamLost = isHome ? awayWon : homeWon;

    if (a.inLineup) add(b, 'appearance_player', rules.appearance_player);
    if (a.goals) add(b, 'goal_player', a.goals * rules.goal_player);
    if (a.assists) add(b, 'assist_player', a.assists * rules.assist_player);
    if (a.isStarter) {
      if (teamWon) add(b, 'win_player', rules.win_player);
      else if (isDraw) add(b, 'draw_player', rules.draw_player);
      else if (teamLost) add(b, 'loss_player', rules.loss_player);
    }
    if (match.mvpPlayerId === playerId) add(b, 'mvp_player', rules.mvp_player);
    if (a.inLineup && teamConceded === 0 && (a.position === 'GK' || a.position === 'DEF')) {
      add(b, 'clean_sheet_player', rules.clean_sheet_player);
    }
    if (a.yellow) add(b, 'yellow_card_player', a.yellow * rules.yellow_card_player);
    if (a.red) add(b, 'red_card_player', a.red * rules.red_card_player);

    results.push({ playerId, teamId: a.teamId, points: sum(b), breakdown: b });
  }
  return results;
}

/** Очки команд в обычной игре / турнире. */
export function computeStandardTeamPoints(match: ScoringMatch, rules: RulesMap): { home: TeamPointResult; away: TeamPointResult } {
  const build = (teamId: number, own: number, opp: number, opponentId: number): TeamPointResult => {
    const b: Record<string, number> = {};
    add(b, 'appearance_team', rules.appearance_team);
    if (own > opp) add(b, 'win_team', rules.win_team);
    else if (own === opp) add(b, 'draw_team', rules.draw_team);
    else add(b, 'loss_team', rules.loss_team);
    if (opp === 0) add(b, 'clean_sheet_team', rules.clean_sheet_team);
    return { teamId, opponentId, points: sum(b), breakdown: b };
  };
  return {
    home: build(match.homeTeamId, match.homeScore, match.awayScore, match.awayTeamId),
    away: build(match.awayTeamId, match.awayScore, match.homeScore, match.homeTeamId),
  };
}

/**
 * Очки команд в рейтинговом матче: перенос 5 + 2×разница мячей (макс. 25)
 * от проигравшего к победителю. Проигравший не может уйти в минус.
 * При ничьей переноса нет — обе команды получают обычные очки за ничью.
 */
export function computeRatingTeamPoints(
  match: ScoringMatch,
  rules: RulesMap,
  running: Record<number, number>,
): { home: TeamPointResult; away: TeamPointResult } {
  const home = match.homeTeamId;
  const away = match.awayTeamId;
  const app = rules.appearance_team;
  const base = (teamId: number, opponentId: number): TeamPointResult => {
    const b: Record<string, number> = {};
    add(b, 'appearance_team', app);
    return { teamId, opponentId, points: app, breakdown: b };
  };
  const h = base(home, away);
  const a = base(away, home);

  if (match.homeScore === match.awayScore) {
    add(h.breakdown, 'draw_team', rules.draw_team);
    add(a.breakdown, 'draw_team', rules.draw_team);
  } else {
    const winner = match.homeScore > match.awayScore ? h : a;
    const loser = winner === h ? a : h;
    const diff = Math.abs(match.homeScore - match.awayScore);
    const desired = Math.min(
      Math.max(0, rules.rating_transfer_max),
      Math.max(0, rules.rating_transfer_base + rules.rating_transfer_per_goal * diff),
    );
    const loserAvailable = Math.max(0, (running[loser.teamId] ?? 0) + loser.points);
    const actual = Math.min(desired, loserAvailable);
    if (actual > 0) {
      add(winner.breakdown, 'rating_transfer_in', actual);
      add(loser.breakdown, 'rating_transfer_out', -actual);
    }
  }
  h.points = sum(h.breakdown);
  a.points = sum(a.breakdown);
  return { home: h, away: a };
}

export interface ReplayResult {
  points: Map<number, { home: TeamPointResult; away: TeamPointResult; playerPoints: PlayerPointResult[] }>;
  finalRunning: Record<number, number>;
}

/**
 * Хронологический пересчёт очков команды за все матчи (нужен из-за переноса очков
 * в рейтинговом режиме и правила «команда не уходит в минус»).
 * Матчи должны быть отсортированы по времени проведения (played_at, id).
 */
export function replayTeamPoints(matches: ScoringMatch[], rules: RulesMap): ReplayResult {
  const running: Record<number, number> = {};
  const points = new Map<number, { home: TeamPointResult; away: TeamPointResult; playerPoints: PlayerPointResult[] }>();
  // Порядок массива = хронологический порядок (played_at, id) — задаётся вызывающей стороной.
  for (const m of matches) {
    const teamPts = m.modeSlug === 'rating' ? computeRatingTeamPoints(m, rules, running) : computeStandardTeamPoints(m, rules);
    const playerPoints = computePlayerPoints(m, rules);
    points.set(m.id, { ...teamPts, playerPoints });
    running[teamPts.home.teamId] = Math.max(0, (running[teamPts.home.teamId] ?? 0) + teamPts.home.points);
    running[teamPts.away.teamId] = Math.max(0, (running[teamPts.away.teamId] ?? 0) + teamPts.away.points);
  }
  return { points, finalRunning: running };
}

/** Бонусы за призовые места завершённого месячного турнира. */
export function tournamentBonuses(place: number, rules: RulesMap): { team: number; player: number; trophyTeam: number; trophyPlayer: number } {
  const p = Math.min(3, Math.max(1, place));
  const team = rules[`tournament_place_${p}_team`] ?? 0;
  const player = rules[`tournament_place_${p}_player`] ?? 0;
  const trophyTeam = p === 1 ? (rules.trophy_team ?? 0) : 0;
  const trophyPlayer = p === 1 ? (rules.trophy_player ?? 0) : 0;
  return { team, player, trophyTeam, trophyPlayer };
}

// ── Сортировки и тай-брейки ──────────────────────────────────────────────────

export interface PlayerStandingLike {
  points: number;
  goals: number;
  assists: number;
  matches: number;
  displayName: string;
}

/** Тай-брейк игроков: очки → голы → ассисты → меньше матчей → имя. */
export function comparePlayers(a: PlayerStandingLike, b: PlayerStandingLike): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.goals !== a.goals) return b.goals - a.goals;
  if (b.assists !== a.assists) return b.assists - a.assists;
  if (a.matches !== b.matches) return a.matches - b.matches;
  return a.displayName.localeCompare(b.displayName, 'ru');
}

export interface TeamStandingLike {
  points: number;
  trophies: number;
  goalsFor: number;
  goalsAgainst: number;
  name: string;
}

/** Тай-брейк команд: очки → трофеи месячных турниров → разница мячей → забитые мячи → имя. */
export function compareTeams(a: TeamStandingLike, b: TeamStandingLike): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.trophies !== a.trophies) return b.trophies - a.trophies;
  const da = a.goalsFor - a.goalsAgainst;
  const db = b.goalsFor - b.goalsAgainst;
  if (db !== da) return db - da;
  if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
  return a.name.localeCompare(b.name, 'ru');
}

// ── Валидация матча (одинаково на клиенте и сервере) ─────────────────────────

export interface MatchValidationInput {
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  mvpPlayerId: number | null;
  lineups: Array<{ playerId: number; teamId: number; isStarter: boolean }>;
  events: Array<{ playerId: number; teamId: number; type: EventType }>;
}

export function validateMatch(input: MatchValidationInput): string[] {
  const errors: string[] = [];
  if (input.homeTeamId === input.awayTeamId) errors.push('Команды в матче должны быть разными.');
  if (input.homeScore < 0 || input.awayScore < 0) errors.push('Счёт не может быть отрицательным.');
  if (input.homeScore > 99 || input.awayScore > 99) errors.push('Слишком большой счёт.');

  for (const side of ['home', 'away'] as const) {
    const teamId = side === 'home' ? input.homeTeamId : input.awayTeamId;
    const score = side === 'home' ? input.homeScore : input.awayScore;
    const teamName = side === 'home' ? 'хозяев' : 'гостей';
    const players = input.lineups.filter((l) => l.teamId === teamId);
    const starters = players.filter((p) => p.isStarter).length;
    const subs = players.length - starters;
    if (starters > 6) errors.push(`У ${teamName} больше 6 игроков в основе (${starters}).`);
    if (subs > 2) errors.push(`У ${teamName} больше 2 запасных (${subs}).`);
    if (new Set(players.map((p) => p.playerId)).size !== players.length) errors.push(`Игрок указан дважды в составе (${teamName}).`);
    const goals = input.events.filter((e) => e.teamId === teamId && e.type === 'goal').length;
    const assists = input.events.filter((e) => e.teamId === teamId && e.type === 'assist').length;
    if (goals !== score) errors.push(`Голы (${goals}) не совпадают со счётом команды ${teamName} (${score}).`);
    if (assists > goals) errors.push(`Ассистов у команды ${teamName} больше, чем голов.`);
  }
  if (input.lineups.length > 16) errors.push('В заявке слишком много игроков.');
  const mvp = input.mvpPlayerId;
  if (mvp != null) {
    const inLineup = input.lineups.some((l) => l.playerId === mvp);
    if (!inLineup) errors.push('MVP матча должен быть из заявки на матч.');
  } else {
    errors.push('Выберите MVP матча.');
  }
  return errors;
}
