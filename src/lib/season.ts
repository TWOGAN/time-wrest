import { all, get, run, withTx } from './db';
import { recalculateSeason } from './ratings';
import { comparePlayers, compareTeams } from './scoring';
import { logAudit } from './audit';
import { addDays, addMonths, formatDate, nowIso } from './utils';
import { conflict, notFound } from './errors';

export interface SeasonRow {
  id: number;
  name: string;
  slug: string;
  startsAt: string;
  endsAt: string;
  status: 'upcoming' | 'active' | 'archived';
  archivedAt: string | null;
  createdAt: string;
}

interface RawSeason {
  id: number; name: string; slug: string; starts_at: string; ends_at: string;
  status: string; archived_at: string | null; created_at: string;
}

function mapSeason(r: RawSeason): SeasonRow {
  return {
    id: r.id, name: r.name, slug: r.slug, startsAt: r.starts_at, endsAt: r.ends_at,
    status: r.status as SeasonRow['status'], archivedAt: r.archived_at, createdAt: r.created_at,
  };
}

export function getCurrentSeason(): SeasonRow | null {
  const r = get<RawSeason>("SELECT * FROM seasons WHERE status = 'active' ORDER BY starts_at DESC, id DESC LIMIT 1");
  return r ? mapSeason(r) : null;
}

/** Сезон, созданный и ожидающий запуска администратором. */
export function getUpcomingSeason(): SeasonRow | null {
  const r = get<RawSeason>("SELECT * FROM seasons WHERE status = 'upcoming' ORDER BY id DESC LIMIT 1");
  return r ? mapSeason(r) : null;
}

export function getSeasonById(id: number): SeasonRow | null {
  const r = get<RawSeason>('SELECT * FROM seasons WHERE id = ?', id);
  return r ? mapSeason(r) : null;
}

export function getSeasonBySlug(slug: string): SeasonRow | null {
  const r = get<RawSeason>('SELECT * FROM seasons WHERE slug = ?', slug);
  return r ? mapSeason(r) : null;
}

export function listSeasons(): SeasonRow[] {
  return all<RawSeason>('SELECT * FROM seasons ORDER BY starts_at DESC, id DESC').map(mapSeason);
}

const SEASON_LENGTH_MONTHS = 3;

/** «Сезон 3 · Зима 2026/27» — по календарному кварталу старта. */
export function seasonNameFor(start: Date, number: number): string {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth(); // 0..11
  // Ноябрь–февраль — зимний сезон (переходит через Новый год), март–май — весна, июнь–август — лето, сентябрь–октябрь — осень.
  if (m === 10 || m === 11 || m === 0 || m === 1) {
    const winterStart = m >= 10 ? y : y - 1;
    const yy = `${winterStart}/${String((winterStart + 1) % 100).padStart(2, '0')}`;
    return `Сезон ${number} · Зима ${yy}`;
  }
  if (m >= 2 && m <= 4) return `Сезон ${number} · Весна ${y}`;
  if (m >= 5 && m <= 7) return `Сезон ${number} · Лето ${y}`;
  return `Сезон ${number} · Осень ${y}`;
}

function uniqueSeasonSlug(base: string): string {
  let slug = base;
  let i = 2;
  while (get('SELECT id FROM seasons WHERE slug = ?', slug)) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export function createSeasonRecord(
  name: string,
  startsAt: Date,
  endsAt: Date,
  slugBase?: string,
  status: 'active' | 'upcoming' = 'active',
): SeasonRow {
  const count = get<{ c: number }>('SELECT COUNT(*) AS c FROM seasons')?.c ?? 0;
  const slug = uniqueSeasonSlug(slugBase ?? `season-${count + 1}`);
  const r = run(
    'INSERT INTO seasons (name, slug, starts_at, ends_at, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    name, slug, startsAt.toISOString(), endsAt.toISOString(), status, nowIso(),
  );
  return getSeasonById(r.lastInsertRowid)!;
}

// ── Снимок сезона (архив / зал славы) ────────────────────────────────────────

export interface SnapshotPlayer {
  rank: number;
  playerId: number;
  name: string;
  teamId: number | null;
  teamName: string | null;
  avatarUrl: string | null;
  position: string;
  points: number;
  matchPoints: number;
  bonusPoints: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  assists: number;
  mvp: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  trophies: number;
}

export interface SnapshotTeam {
  rank: number;
  teamId: number;
  name: string;
  logoUrl: string | null;
  city: string | null;
  points: number;
  matchPoints: number;
  bonusPoints: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheets: number;
  trophies: number;
}

export interface SnapshotTournamentResult {
  place: number;
  teamId: number;
  teamName: string;
  roster: Array<{ playerId: number; name: string }>;
}

export interface SnapshotTournament {
  id: number;
  title: string;
  month: string;
  results: SnapshotTournamentResult[];
}

export interface SeasonSnapshot {
  seasonId: number;
  name: string;
  startsAt: string;
  endsAt: string;
  generatedAt: string;
  players: SnapshotPlayer[];
  teams: SnapshotTeam[];
  tournaments: SnapshotTournament[];
  awards: { teams: SnapshotTeam[]; players: SnapshotPlayer[] };
}

interface RawPlayerStanding {
  player_id: number; display_name: string; avatar_url: string | null; position: string;
  team_id: number | null; team_name: string | null;
  points: number; match_points: number; bonus_points: number; matches: number; wins: number; draws: number;
  losses: number; goals: number; assists: number; mvp: number; clean_sheets: number;
  yellow_cards: number; red_cards: number; trophies: number;
}

interface RawTeamStanding {
  team_id: number; name: string; logo_url: string | null; city: string | null;
  points: number; match_points: number; bonus_points: number; matches: number; wins: number; draws: number;
  losses: number; goals_for: number; goals_against: number; clean_sheets: number; trophies: number;
}

export function getActivePlayerStandings(seasonId: number): SnapshotPlayer[] {
  const rows = all<RawPlayerStanding>(
    `SELECT pr.player_id, p.display_name, p.avatar_url, p.position,
            tm.team_id AS team_id, t.name AS team_name,
            pr.points, pr.match_points, pr.bonus_points, pr.matches, pr.wins, pr.draws, pr.losses,
            pr.goals, pr.assists, pr.mvp, pr.clean_sheets, pr.yellow_cards, pr.red_cards, pr.trophies
     FROM player_ratings pr
     JOIN players p ON p.id = pr.player_id
     LEFT JOIN team_members tm ON tm.player_id = pr.player_id AND tm.left_at IS NULL
     LEFT JOIN teams t ON t.id = tm.team_id
     WHERE pr.season_id = ?`,
    seasonId,
  );
  const mapped: Omit<SnapshotPlayer, 'rank'>[] = rows.map((r) => ({
    playerId: r.player_id,
    name: r.display_name,
    teamId: r.team_id,
    teamName: r.team_name,
    avatarUrl: r.avatar_url,
    position: r.position,
    points: r.points,
    matchPoints: r.match_points,
    bonusPoints: r.bonus_points,
    matches: r.matches,
    wins: r.wins,
    draws: r.draws,
    losses: r.losses,
    goals: r.goals,
    assists: r.assists,
    mvp: r.mvp,
    cleanSheets: r.clean_sheets,
    yellowCards: r.yellow_cards,
    redCards: r.red_cards,
    trophies: r.trophies,
  }));
  mapped.sort((a, b) =>
    comparePlayers(
      { points: a.points, goals: a.goals, assists: a.assists, matches: a.matches, displayName: a.name },
      { points: b.points, goals: b.goals, assists: b.assists, matches: b.matches, displayName: b.name },
    ),
  );
  return mapped.map((p, i) => ({ ...p, rank: i + 1 }));
}

export function getActiveTeamStandings(seasonId: number): SnapshotTeam[] {
  const rows = all<RawTeamStanding>(
    `SELECT tr.team_id, t.name, t.logo_url, t.city,
            tr.points, tr.match_points, tr.bonus_points, tr.matches, tr.wins, tr.draws, tr.losses,
            tr.goals_for, tr.goals_against, tr.clean_sheets, tr.trophies
     FROM team_ratings tr JOIN teams t ON t.id = tr.team_id
     WHERE tr.season_id = ?`,
    seasonId,
  );
  const mapped: Omit<SnapshotTeam, 'rank'>[] = rows.map((r) => ({
    teamId: r.team_id,
    name: r.name,
    logoUrl: r.logo_url,
    city: r.city,
    points: r.points,
    matchPoints: r.match_points,
    bonusPoints: r.bonus_points,
    matches: r.matches,
    wins: r.wins,
    draws: r.draws,
    losses: r.losses,
    goalsFor: r.goals_for,
    goalsAgainst: r.goals_against,
    cleanSheets: r.clean_sheets,
    trophies: r.trophies,
  }));
  mapped.sort((a, b) =>
    compareTeams(
      { points: a.points, trophies: a.trophies, goalsFor: a.goalsFor, goalsAgainst: a.goalsAgainst, name: a.name },
      { points: b.points, trophies: b.trophies, goalsFor: b.goalsFor, goalsAgainst: b.goalsAgainst, name: b.name },
    ),
  );
  return mapped.map((t, i) => ({ ...t, rank: i + 1 }));
}

export function buildSeasonSnapshot(seasonId: number): SeasonSnapshot {
  const season = getSeasonById(seasonId);
  if (!season) throw new Error(`Сезон #${seasonId} не найден`);
  const players = getActivePlayerStandings(seasonId);
  const teams = getActiveTeamStandings(seasonId);

  const tournaments = all<{ id: number; title: string; month: string }>(
    "SELECT id, title, month FROM tournaments WHERE season_id = ? AND status = 'completed' ORDER BY month ASC, id ASC",
    seasonId,
  );
  const snapshotTournaments: SnapshotTournament[] = tournaments.map((t) => {
    const results = all<{ place: number; team_id: number; roster_json: string; team_name: string }>(
      `SELECT tr.place, tr.team_id, tr.roster_json, tm.name AS team_name
       FROM tournament_results tr JOIN teams tm ON tm.id = tr.team_id
       WHERE tr.tournament_id = ? ORDER BY tr.place ASC`,
      t.id,
    );
    return {
      id: t.id,
      title: t.title,
      month: t.month,
      results: results.map((r) => {
        let ids: number[] = [];
        try { ids = JSON.parse(r.roster_json) as number[]; } catch { ids = []; }
        const roster = ids.map((pid) => {
          const p = get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', pid);
          return { playerId: pid, name: p?.display_name ?? 'Игрок' };
        });
        return { place: r.place, teamId: r.team_id, teamName: r.team_name, roster };
      }),
    };
  });

  return {
    seasonId,
    name: season.name,
    startsAt: season.startsAt,
    endsAt: season.endsAt,
    generatedAt: nowIso(),
    players,
    teams,
    tournaments: snapshotTournaments,
    awards: { teams: teams.slice(0, 3), players: players.slice(0, 3) },
  };
}

// ── Завершение сезона и запуск нового ────────────────────────────────────────

export interface RolloverOptions {
  adminId?: number | null;
  adminName?: string | null;
  ip?: string | null;
  manual?: boolean; // досрочное завершение администратором
  now?: Date;
}

export interface RolloverResult {
  archivedSeasonId: number;
  newSeason: SeasonRow;
  snapshot: SeasonSnapshot;
  alreadyArchived?: boolean;
}

/**
 * Завершить сезон: пересчитать рейтинг, сохранить снимок в архив (зал славы),
 * выдать награды и трофеи. Следующий сезон создаётся в статусе «upcoming» —
 * его запускает администратор отдельно (кнопка «Запустить сезон» / startSeason).
 */
export function rolloverSeason(seasonId: number, opts: RolloverOptions = {}): RolloverResult {
  return withTx(() => {
    const season = getSeasonById(seasonId);
    if (!season) throw new Error(`Сезон #${seasonId} не найден`);
    const now = opts.now ?? new Date();
    const nowStr = now.toISOString();

    // Если сезон уже архивирован — возвращаем текущий активный или ожидающий запуска сезон.
    if (season.status === 'archived') {
      const archive = get<{ snapshot_json: string }>('SELECT snapshot_json FROM season_archives WHERE season_id = ?', seasonId);
      const snapshot = archive ? (JSON.parse(archive.snapshot_json) as SeasonSnapshot) : buildSeasonSnapshot(seasonId);
      let next = getCurrentSeason() ?? getUpcomingSeason();
      if (!next) {
        next = createSeasonRecord(seasonNameFor(now, countSeasons() + 1), now, addMonths(now, SEASON_LENGTH_MONTHS), undefined, 'upcoming');
      }
      return { archivedSeasonId: seasonId, newSeason: next, snapshot, alreadyArchived: true };
    }

    recalculateSeason(seasonId);
    const snapshot = buildSeasonSnapshot(seasonId);

    // Архив
    run('DELETE FROM season_archives WHERE season_id = ?', seasonId);
    run(
      'INSERT INTO season_archives (season_id, name, starts_at, ends_at, archived_at, snapshot_json) VALUES (?, ?, ?, ?, ?, ?)',
      seasonId, season.name, season.startsAt, season.endsAt, nowStr, JSON.stringify(snapshot),
    );

    // Награды сезона: топ-3 команд и топ-3 игроков
    const teamTitles: Record<number, string> = { 1: 'Чемпион сезона', 2: 'Серебряный призёр сезона', 3: 'Бронзовый призёр сезона' };
    const playerTitles: Record<number, string> = { 1: 'Лучший игрок сезона', 2: 'Второй игрок сезона', 3: 'Третий игрок сезона' };
    for (const t of snapshot.awards.teams) {
      run(
        "INSERT INTO trophies (kind, title, season_id, team_id, place, awarded_at) VALUES ('season_award', ?, ?, ?, ?, ?)",
        `${teamTitles[t.rank] ?? 'Призёр сезона'} · ${season.name}`, seasonId, t.teamId, t.rank, nowStr,
      );
    }
    for (const p of snapshot.awards.players) {
      run(
        "INSERT INTO trophies (kind, title, season_id, player_id, place, awarded_at) VALUES ('season_award', ?, ?, ?, ?, ?)",
        `${playerTitles[p.rank] ?? 'Призёр сезона'} · ${season.name}`, seasonId, p.playerId, p.rank, nowStr,
      );
    }

    // Архивация сезона
    run(
      "UPDATE seasons SET status = 'archived', archived_at = ?, ends_at = ? WHERE id = ?",
      nowStr,
      opts.manual ? nowStr : season.endsAt,
      seasonId,
    );

    // Следующий сезон создаётся, но НЕ стартует автоматически — его запускает администратор
    const number = countSeasons() + 1;
    const newSeason = createSeasonRecord(
      seasonNameFor(now, number),
      now,
      addMonths(now, SEASON_LENGTH_MONTHS),
      undefined,
      'upcoming',
    );

    // Дедлайны записи в обычные режимы следующего сезона: +30 дней от запуска
    for (const m of all<{ id: number; slug: string }>("SELECT id, slug FROM modes WHERE is_active = 1 AND slug <> 'tournament'")) {
      run('UPDATE modes SET registration_deadline = ? WHERE id = ?', addDays(now, 30).toISOString(), m.id);
    }

    logAudit({
      adminId: opts.adminId ?? null,
      adminName: opts.adminName ?? 'Система',
      action: 'season.rollover',
      entityType: 'season',
      entityId: seasonId,
      summary: `Сезон «${season.name}» завершён и архивирован. Создан следующий сезон «${newSeason.name}» (ожидает запуска администратором)`,
      details: {
        archivedSeasonId: seasonId,
        newSeasonId: newSeason.id,
        championTeam: snapshot.awards.teams[0]?.name ?? null,
        topPlayer: snapshot.awards.players[0]?.name ?? null,
        manual: !!opts.manual,
      },
      ip: opts.ip,
    });

    return { archivedSeasonId: seasonId, newSeason, snapshot };
  });
}

export interface StartSeasonOptions {
  adminId?: number | null;
  adminName?: string | null;
  ip?: string | null;
  now?: Date;
}

/**
 * Запустить сезон, ожидающий старта: статус active, даты «сейчас → +3 месяца»,
 * дедлайны записи в «Игру» и «Рейтинговый» — +30 дней. Запускать может только администратор (через API).
 */
export function startSeason(seasonId: number, opts: StartSeasonOptions = {}): SeasonRow {
  return withTx(() => {
    const season = getSeasonById(seasonId);
    if (!season) throw notFound('Сезон не найден.');
    if (season.status === 'active') throw conflict('Этот сезон уже идёт.');
    if (season.status === 'archived') throw conflict('Сезон уже завершён и находится в архиве.');
    const active = getCurrentSeason();
    if (active) throw conflict(`Сейчас уже идёт сезон «${active.name}». Завершите его перед запуском следующего.`);

    const now = opts.now ?? new Date();
    const nowStr = now.toISOString();
    const endsAt = addMonths(now, SEASON_LENGTH_MONTHS).toISOString();
    run("UPDATE seasons SET status = 'active', starts_at = ?, ends_at = ? WHERE id = ?", nowStr, endsAt, seasonId);

    for (const m of all<{ id: number; slug: string }>("SELECT id, slug FROM modes WHERE is_active = 1 AND slug <> 'tournament'")) {
      run('UPDATE modes SET registration_deadline = ? WHERE id = ?', addDays(now, 30).toISOString(), m.id);
    }

    logAudit({
      adminId: opts.adminId ?? null,
      adminName: opts.adminName ?? 'Администратор',
      action: 'season.start',
      entityType: 'season',
      entityId: seasonId,
      summary: `Запущен сезон «${season.name}» (${formatDate(nowStr)} — ${formatDate(endsAt)})`,
      details: { seasonId, startsAt: nowStr, endsAt },
      ip: opts.ip,
    });

    return getSeasonById(seasonId)!;
  });
}

function countSeasons(): number {
  return get<{ c: number }>('SELECT COUNT(*) AS c FROM seasons')?.c ?? 0;
}

/**
 * Вернуть «текущий» сезон для отображения и расчётов:
 *  - есть активный и срок не истёк — он;
 *  - срок истёк — автоматически архивировать (следующий сезон создастся ожидающим запуска);
 *  - активного нет — ожидающий запуска сезон, а если его нет, создать новый ожидающий.
 * Запись в режимы и вызовы команд требуют именно активного сезона (getCurrentSeason()).
 */
export function ensureCurrentSeason(now: Date = new Date()): SeasonRow {
  const current = getCurrentSeason();
  if (current) {
    if (new Date(current.endsAt).getTime() <= now.getTime()) {
      const result = rolloverSeason(current.id, { now, adminName: 'Система (авто)' });
      return result.newSeason;
    }
    return current;
  }
  const upcoming = getUpcomingSeason();
  if (upcoming) return upcoming;
  return withTx(() =>
    createSeasonRecord(seasonNameFor(now, countSeasons() + 1), now, addMonths(now, SEASON_LENGTH_MONTHS), undefined, 'upcoming'),
  );
}

export function getArchiveSnapshot(seasonId: number): SeasonSnapshot | null {
  const row = get<{ snapshot_json: string }>('SELECT snapshot_json FROM season_archives WHERE season_id = ?', seasonId);
  if (!row) return null;
  try {
    return JSON.parse(row.snapshot_json) as SeasonSnapshot;
  } catch {
    return null;
  }
}

export function getArchiveList(): Array<{ season: SeasonRow; archivedAt: string; snapshot: SeasonSnapshot }> {
  const rows = all<RawSeason & { archive_at: string; snapshot_json: string }>(
    `SELECT s.*, a.archived_at AS archive_at, a.snapshot_json
     FROM season_archives a JOIN seasons s ON s.id = a.season_id
     ORDER BY s.starts_at DESC, s.id DESC`,
  );
  const out: Array<{ season: SeasonRow; archivedAt: string; snapshot: SeasonSnapshot }> = [];
  for (const r of rows) {
    try {
      out.push({ season: mapSeason(r), archivedAt: r.archive_at, snapshot: JSON.parse(r.snapshot_json) as SeasonSnapshot });
    } catch {
      /* пропускаем повреждённый архив */
    }
  }
  return out;
}

export function seasonPeriodLabel(season: Pick<SeasonRow, 'startsAt' | 'endsAt'>): string {
  return `${formatDate(season.startsAt)} — ${formatDate(season.endsAt)}`;
}
