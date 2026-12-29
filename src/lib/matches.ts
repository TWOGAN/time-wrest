import { all, get, run, withTx, parseJson } from './db';
import { logAudit } from './audit';
import { recalculateSeason } from './ratings';
import { validateMatch, type EventType } from './scoring';
import { ApiError, badRequest, notFound } from './errors';
import { nowIso } from './utils';

export interface MatchLineupInput {
  playerId: number;
  teamId: number;
  isStarter: boolean;
}

export interface MatchEventInput {
  teamId: number;
  playerId: number;
  type: EventType;
}

export interface MatchInput {
  seasonId: number;
  modeId: number;
  tournamentId: number | null;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  playedAt: string;
  venue: string | null;
  videoUrl: string | null;
  note: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
  mvpPlayerId: number | null;
  lineups: MatchLineupInput[];
  events: MatchEventInput[];
}

export interface MatchSnapshot {
  schemaVersion: 1;
  match: {
    id: number;
    seasonId: number;
    modeId: number;
    tournamentId: number | null;
    homeTeamId: number;
    awayTeamId: number;
    homeScore: number;
    awayScore: number;
    playedAt: string;
    venue: string | null;
    videoUrl: string | null;
    note: string | null;
    status: string;
    mvpPlayerId: number | null;
  };
  lineups: MatchLineupInput[];
  events: MatchEventInput[];
}

interface RawMatch {
  id: number; season_id: number; mode_id: number; tournament_id: number | null;
  home_team_id: number; away_team_id: number; home_score: number; away_score: number;
  played_at: string; venue: string | null; video_url: string | null; note: string | null;
  status: string; mvp_player_id: number | null; deleted_at: string | null;
}

/** Снимок матча (поля + составы + события) — для ревизий, аудита и откатов. */
export function getMatchSnapshot(matchId: number): MatchSnapshot | null {
  const m = get<RawMatch>('SELECT * FROM matches WHERE id = ?', matchId);
  if (!m) return null;
  const lineups = all<{ player_id: number; team_id: number; is_starter: number }>(
    'SELECT player_id, team_id, is_starter FROM match_lineups WHERE match_id = ? ORDER BY team_id, is_starter DESC, player_id',
    matchId,
  ).map((l) => ({ playerId: l.player_id, teamId: l.team_id, isStarter: !!l.is_starter }));
  const events = all<{ team_id: number; player_id: number; type: string }>(
    'SELECT team_id, player_id, type FROM match_events WHERE match_id = ? ORDER BY id',
    matchId,
  ).map((e) => ({ teamId: e.team_id, playerId: e.player_id, type: e.type as EventType }));
  return {
    schemaVersion: 1,
    match: {
      id: m.id,
      seasonId: m.season_id,
      modeId: m.mode_id,
      tournamentId: m.tournament_id,
      homeTeamId: m.home_team_id,
      awayTeamId: m.away_team_id,
      homeScore: m.home_score,
      awayScore: m.away_score,
      playedAt: m.played_at,
      venue: m.venue,
      videoUrl: m.video_url,
      note: m.note,
      status: m.status,
      mvpPlayerId: m.mvp_player_id,
    },
    lineups,
    events,
  };
}

function validateInput(input: MatchInput, existing: MatchSnapshot | null): void {
  if (input.homeTeamId === input.awayTeamId) throw badRequest('Команда не может играть сама с собой.');
  const season = get('SELECT id FROM seasons WHERE id = ?', input.seasonId);
  if (!season) throw badRequest('Сезон не найден.');
  const mode = get<{ id: number; slug: string; name: string }>('SELECT id, slug, name FROM modes WHERE id = ?', input.modeId);
  if (!mode) throw badRequest('Режим не найден.');
  for (const teamId of [input.homeTeamId, input.awayTeamId]) {
    const team = get<{ id: number; status: string }>('SELECT id, status FROM teams WHERE id = ?', teamId);
    if (!team) throw badRequest('Команда не найдена.');
    if (team.status !== 'active') throw badRequest('Нельзя добавить матч с расформированной командой. Восстановите команду или выберите другую.');
  }
  if (mode.slug === 'tournament') {
    if (!input.tournamentId) throw badRequest('Для матча в режиме «Турнир» выберите турнир.');
    const t = get<{ id: number; season_id: number }>('SELECT id, season_id FROM tournaments WHERE id = ?', input.tournamentId);
    if (!t) throw badRequest('Турнир не найден.');
    if (t.season_id !== input.seasonId) throw badRequest('Турнир относится к другому сезону.');
  } else if (input.tournamentId) {
    throw badRequest('Турнир можно указать только для режима «Турнир».');
  }
  if (Number.isNaN(new Date(input.playedAt).getTime())) throw badRequest('Некорректная дата матча.');
  if (input.status !== 'completed') return;

  const errors = validateMatch({
    homeTeamId: input.homeTeamId,
    awayTeamId: input.awayTeamId,
    homeScore: input.homeScore,
    awayScore: input.awayScore,
    mvpPlayerId: input.mvpPlayerId,
    lineups: input.lineups,
    events: input.events,
  });
  if (errors.length) throw badRequest(errors[0], { _match: errors.join(' ') });

  // Игроки должны быть в составе одной из команд: действующий участник или участник прошлой версии матча
  const prevPlayers = new Set(existing?.lineups.map((l) => l.playerId) ?? []);
  const activeMembers = new Set(
    all<{ player_id: number }>(
      'SELECT player_id FROM team_members WHERE team_id IN (?, ?) AND left_at IS NULL',
      input.homeTeamId,
      input.awayTeamId,
    ).map((r) => r.player_id),
  );
  for (const l of input.lineups) {
    if (l.teamId !== input.homeTeamId && l.teamId !== input.awayTeamId) {
      throw badRequest('Игрок заявлен за команду, не участвующую в матче.');
    }
    if (!activeMembers.has(l.playerId) && !prevPlayers.has(l.playerId)) {
      throw badRequest('В заявке есть игрок, который не состоит в этой команде.');
    }
  }
  const lineupIds = new Set(input.lineups.map((l) => l.playerId));
  for (const e of input.events) {
    if (!lineupIds.has(e.playerId)) throw badRequest('Событие относится к игроку вне заявки на матч.');
    const l = input.lineups.find((x) => x.playerId === e.playerId)!;
    if (l.teamId !== e.teamId) throw badRequest('Событие относится к игроку другой команды.');
  }
}

function normalizeInput(input: MatchInput): MatchInput {
  if (input.status !== 'completed') {
    return { ...input, homeScore: 0, awayScore: 0, mvpPlayerId: null, lineups: [], events: [] };
  }
  return {
    ...input,
    venue: input.venue?.trim() || null,
    videoUrl: input.videoUrl?.trim() || null,
    note: input.note?.trim() || null,
  };
}

function writeLineupsAndEvents(matchId: number, input: MatchInput): void {
  run('DELETE FROM match_lineups WHERE match_id = ?', matchId);
  run('DELETE FROM match_events WHERE match_id = ?', matchId);
  for (const l of input.lineups) {
    run('INSERT INTO match_lineups (match_id, team_id, player_id, is_starter) VALUES (?, ?, ?, ?)', matchId, l.teamId, l.playerId, l.isStarter ? 1 : 0);
  }
  for (const e of input.events) {
    run('INSERT INTO match_events (match_id, team_id, player_id, type) VALUES (?, ?, ?, ?)', matchId, e.teamId, e.playerId, e.type);
  }
}

function nextRevisionVersion(matchId: number): number {
  const row = get<{ v: number | null }>('SELECT MAX(version) AS v FROM match_revisions WHERE match_id = ?', matchId);
  return (row?.v ?? 0) + 1;
}

export interface MatchMutationResult {
  matchId: number;
  version: number;
  recalc: Array<{ seasonId: number; matches: number; ratedPlayers: number; ratedTeams: number }>;
}

/**
 * Создать или обновить матч. Всё выполняется в одной транзакции:
 * матч → составы → события → ревизия → аудит → пересчёт рейтинга сезона.
 */
export function saveMatch(
  rawInput: MatchInput,
  opts: { matchId?: number | null; adminId: number | null; adminName: string; ip?: string | null },
): MatchMutationResult {
  return withTx(() => {
    const input = normalizeInput(rawInput);
    const existing = opts.matchId ? getMatchSnapshot(opts.matchId) : null;
    const existingRow = opts.matchId ? get<RawMatch>('SELECT * FROM matches WHERE id = ?', opts.matchId) : null;
    if (opts.matchId && !existingRow) throw notFound('Матч не найден.');
    if (existingRow?.deleted_at) throw badRequest('Матч удалён. Восстановите его из истории ревизий, чтобы редактировать.');

    validateInput(input, existing);
    const now = nowIso();

    let matchId: number;
    if (opts.matchId) {
      matchId = opts.matchId;
      run(
        `UPDATE matches SET season_id = ?, mode_id = ?, tournament_id = ?, home_team_id = ?, away_team_id = ?,
           home_score = ?, away_score = ?, played_at = ?, venue = ?, video_url = ?, note = ?, status = ?,
           mvp_player_id = ?, updated_at = ?
         WHERE id = ?`,
        input.seasonId, input.modeId, input.tournamentId, input.homeTeamId, input.awayTeamId,
        input.homeScore, input.awayScore, input.playedAt, input.venue, input.videoUrl, input.note, input.status,
        input.mvpPlayerId, now, matchId,
      );
    } else {
      const r = run(
        `INSERT INTO matches (season_id, mode_id, tournament_id, home_team_id, away_team_id, home_score, away_score,
           played_at, venue, video_url, note, status, mvp_player_id, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        input.seasonId, input.modeId, input.tournamentId, input.homeTeamId, input.awayTeamId,
        input.homeScore, input.awayScore, input.playedAt, input.venue, input.videoUrl, input.note, input.status,
        input.mvpPlayerId, opts.adminId, now,
      );
      matchId = r.lastInsertRowid;
    }
    writeLineupsAndEvents(matchId, input);

    const after = getMatchSnapshot(matchId)!;
    const version = nextRevisionVersion(matchId);
    run(
      'INSERT INTO match_revisions (match_id, version, action, snapshot, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      matchId, version, opts.matchId ? 'update' : 'create', JSON.stringify(after), opts.adminId, now,
    );

    const home = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', input.homeTeamId)?.name ?? 'Хозяева';
    const away = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', input.awayTeamId)?.name ?? 'Гости';
    const summary = opts.matchId
      ? `Изменена статистика матча #${matchId}: ${home} ${input.homeScore}:${input.awayScore} ${away}`
      : `Создан матч #${matchId}: ${home} ${input.homeScore}:${input.awayScore} ${away}`;
    logAudit({
      adminId: opts.adminId,
      adminName: opts.adminName,
      action: opts.matchId ? 'match.update' : 'match.create',
      entityType: 'match',
      entityId: matchId,
      summary,
      details: { matchId, version, before: existing, after },
      ip: opts.ip,
    });

    const seasonsToRecalc = new Set<number>([input.seasonId]);
    if (existingRow && existingRow.season_id !== input.seasonId) seasonsToRecalc.add(existingRow.season_id);
    const recalc = [...seasonsToRecalc].map((sid) => recalculateSeason(sid));
    return { matchId, version, recalc };
  });
}

/** Мягкое удаление матча с сохранением ревизии (можно откатить). */
export function deleteMatch(
  matchId: number,
  opts: { adminId: number | null; adminName: string; ip?: string | null },
): MatchMutationResult {
  return withTx(() => {
    const row = get<RawMatch>('SELECT * FROM matches WHERE id = ?', matchId);
    if (!row) throw notFound('Матч не найден.');
    if (row.deleted_at) throw badRequest('Матч уже удалён.');
    const snapshot = getMatchSnapshot(matchId)!;
    const now = nowIso();
    run('UPDATE matches SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, matchId);
    const version = nextRevisionVersion(matchId);
    run(
      "INSERT INTO match_revisions (match_id, version, action, snapshot, created_by, created_at) VALUES (?, ?, 'delete', ?, ?, ?)",
      matchId, version, JSON.stringify(snapshot), opts.adminId, now,
    );
    const home = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', snapshot.match.homeTeamId)?.name ?? 'Хозяева';
    const away = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', snapshot.match.awayTeamId)?.name ?? 'Гости';
    logAudit({
      adminId: opts.adminId,
      adminName: opts.adminName,
      action: 'match.delete',
      entityType: 'match',
      entityId: matchId,
      summary: `Удалён матч #${matchId}: ${home} ${snapshot.match.homeScore}:${snapshot.match.awayScore} ${away}`,
      details: { matchId, version, before: snapshot },
      ip: opts.ip,
    });
    const recalc = [recalculateSeason(row.season_id)];
    return { matchId, version, recalc };
  });
}

/** Откат статистики матча к выбранной ревизии (восстанавливает и удалённые матчи). */
export function rollbackMatch(
  matchId: number,
  revisionId: number,
  opts: { adminId: number | null; adminName: string; ip?: string | null },
): MatchMutationResult {
  return withTx(() => {
    const rev = get<{ id: number; match_id: number; version: number; snapshot: string; action: string }>(
      'SELECT id, match_id, version, snapshot, action FROM match_revisions WHERE id = ? AND match_id = ?',
      revisionId,
      matchId,
    );
    if (!rev) throw notFound('Ревизия не найдена.');
    const snap = parseJson<MatchSnapshot | null>(rev.snapshot, null);
    if (!snap || !snap.match) throw badRequest('Повреждённый снимок ревизии.');
    const row = get<RawMatch>('SELECT * FROM matches WHERE id = ?', matchId);
    if (!row) throw notFound('Матч не найден.');
    const before = getMatchSnapshot(matchId);
    const now = nowIso();
    const m = snap.match;
    run(
      `UPDATE matches SET season_id = ?, mode_id = ?, tournament_id = ?, home_team_id = ?, away_team_id = ?,
         home_score = ?, away_score = ?, played_at = ?, venue = ?, video_url = ?, note = ?, status = ?,
         mvp_player_id = ?, updated_at = ?, deleted_at = NULL
       WHERE id = ?`,
      m.seasonId, m.modeId, m.tournamentId, m.homeTeamId, m.awayTeamId, m.homeScore, m.awayScore,
      m.playedAt, m.venue, m.videoUrl, m.note, m.status, m.mvpPlayerId, now, matchId,
    );
    writeLineupsAndEvents(matchId, {
      ...m,
      lineups: snap.lineups,
      events: snap.events,
    } as MatchInput);
    const after = getMatchSnapshot(matchId)!;
    const version = nextRevisionVersion(matchId);
    run(
      "INSERT INTO match_revisions (match_id, version, action, snapshot, created_by, created_at) VALUES (?, ?, 'rollback', ?, ?, ?)",
      matchId, version, JSON.stringify(after), opts.adminId, now,
    );
    logAudit({
      adminId: opts.adminId,
      adminName: opts.adminName,
      action: 'match.rollback',
      entityType: 'match',
      entityId: matchId,
      summary: `Откат статистики матча #${matchId} к версии ${rev.version}`,
      details: { matchId, targetRevisionId: revisionId, targetVersion: rev.version, newVersion: version, before, after },
      ip: opts.ip,
    });
    const seasonsToRecalc = new Set<number>([m.seasonId]);
    if (row.season_id !== m.seasonId) seasonsToRecalc.add(row.season_id);
    const recalc = [...seasonsToRecalc].map((sid) => recalculateSeason(sid));
    return { matchId, version, recalc };
  });
}
