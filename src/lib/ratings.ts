import { all, get, run, withTx, parseJson } from './db';
import { getRulesMap } from './settings';
import {
  replayTeamPoints,
  tournamentBonuses,
  type EventType,
  type ScoringMatch,
} from './scoring';
import { nowIso } from './utils';

export interface RecalcSummary {
  seasonId: number;
  matches: number;
  ratedPlayers: number;
  ratedTeams: number;
}

interface MatchRow {
  id: number;
  season_id: number;
  home_team_id: number;
  away_team_id: number;
  home_score: number;
  away_score: number;
  mvp_player_id: number | null;
  played_at: string;
  mode_slug: string;
}

/**
 * Полный пересчёт рейтинга сезона (транзакционно).
 * Вызывается при каждом сохранении/удалении/откате матча, изменении «досье»
 * и финализации турнира. Пересчитывает:
 *  - очки игроков и команд за матчи (с хронологическим переносом очков в рейтинговых матчах);
 *  - бонусы за призовые места завершённых месячных турниров;
 *  - агрегаты для топов (player_ratings, team_ratings) и очки по матчам.
 */
export function recalculateSeason(seasonId: number): RecalcSummary {
  return withTx(() => {
    const rules = getRulesMap();

    const matchRows = all<MatchRow>(
      `SELECT m.id, m.season_id, m.home_team_id, m.away_team_id, m.home_score, m.away_score,
              m.mvp_player_id, m.played_at, mo.slug AS mode_slug
       FROM matches m JOIN modes mo ON mo.id = m.mode_id
       WHERE m.season_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL
       ORDER BY m.played_at ASC, m.id ASC`,
      seasonId,
    );

    const lineups = all<{ match_id: number; team_id: number; player_id: number; is_starter: number; position: string }>(
      `SELECT ml.match_id, ml.team_id, ml.player_id, ml.is_starter, p.position
       FROM match_lineups ml
       JOIN matches m ON m.id = ml.match_id
       JOIN players p ON p.id = ml.player_id
       WHERE m.season_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL`,
      seasonId,
    );
    const events = all<{ match_id: number; team_id: number; player_id: number; type: string }>(
      `SELECT me.match_id, me.team_id, me.player_id, me.type
       FROM match_events me
       JOIN matches m ON m.id = me.match_id
       WHERE m.season_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL`,
      seasonId,
    );

    const lineupsByMatch = new Map<number, ScoringMatch['lineups']>();
    for (const l of lineups) {
      const arr = lineupsByMatch.get(l.match_id) ?? [];
      arr.push({ playerId: l.player_id, teamId: l.team_id, isStarter: !!l.is_starter, position: l.position });
      lineupsByMatch.set(l.match_id, arr);
    }
    const eventsByMatch = new Map<number, ScoringMatch['events']>();
    for (const e of events) {
      const arr = eventsByMatch.get(e.match_id) ?? [];
      arr.push({ teamId: e.team_id, playerId: e.player_id, type: e.type as EventType });
      eventsByMatch.set(e.match_id, arr);
    }

    const scoringMatches: ScoringMatch[] = matchRows.map((m) => ({
      id: m.id,
      modeSlug: m.mode_slug,
      homeTeamId: m.home_team_id,
      awayTeamId: m.away_team_id,
      homeScore: m.home_score,
      awayScore: m.away_score,
      mvpPlayerId: m.mvp_player_id,
      lineups: lineupsByMatch.get(m.id) ?? [],
      events: eventsByMatch.get(m.id) ?? [],
    }));

    const replay = replayTeamPoints(scoringMatches, rules);

    // ── агрегаты игроков и команд по матчам ──
    interface PlayerAgg {
      points: number; matches: number; wins: number; draws: number; losses: number;
      goals: number; assists: number; mvp: number; cleanSheets: number; yellow: number; red: number;
    }
    interface TeamAgg {
      points: number; matches: number; wins: number; draws: number; losses: number;
      goalsFor: number; goalsAgainst: number; cleanSheets: number;
    }
    const playerAgg = new Map<number, PlayerAgg>();
    const teamAgg = new Map<number, TeamAgg>();
    const ensureTeam = (teamId: number): TeamAgg => {
      let a = teamAgg.get(teamId);
      if (!a) {
        a = { points: 0, matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, cleanSheets: 0 };
        teamAgg.set(teamId, a);
      }
      return a;
    };
    const ensurePlayer = (playerId: number): PlayerAgg => {
      let a = playerAgg.get(playerId);
      if (!a) {
        a = { points: 0, matches: 0, wins: 0, draws: 0, losses: 0, goals: 0, assists: 0, mvp: 0, cleanSheets: 0, yellow: 0, red: 0 };
        playerAgg.set(playerId, a);
      }
      return a;
    };

    for (const m of scoringMatches) {
      const res = replay.points.get(m.id);
      if (!res) continue;
      const homeWon = m.homeScore > m.awayScore;
      const awayWon = m.awayScore > m.homeScore;
      const isDraw = m.homeScore === m.awayScore;

      const home = ensureTeam(m.homeTeamId);
      home.points += res.home.points;
      home.matches++; home.goalsFor += m.homeScore; home.goalsAgainst += m.awayScore;
      if (homeWon) home.wins++; else if (isDraw) home.draws++; else home.losses++;
      if (m.awayScore === 0) home.cleanSheets++;

      const away = ensureTeam(m.awayTeamId);
      away.points += res.away.points;
      away.matches++; away.goalsFor += m.awayScore; away.goalsAgainst += m.homeScore;
      if (awayWon) away.wins++; else if (isDraw) away.draws++; else away.losses++;
      if (m.homeScore === 0) away.cleanSheets++;

      // события: голы/ассисты/карточки
      const evAgg = new Map<number, { goals: number; assists: number; yellow: number; red: number }>();
      for (const e of m.events) {
        const ev = evAgg.get(e.playerId) ?? { goals: 0, assists: 0, yellow: 0, red: 0 };
        if (e.type === 'goal') ev.goals++;
        else if (e.type === 'assist') ev.assists++;
        else if (e.type === 'yellow') ev.yellow++;
        else if (e.type === 'red') ev.red++;
        evAgg.set(e.playerId, ev);
      }

      for (const pp of res.playerPoints) {
        const p = ensurePlayer(pp.playerId);
        p.points += pp.points;
        const lineup = m.lineups.find((l) => l.playerId === pp.playerId);
        if (lineup) {
          p.matches++;
          const teamIsHome = lineup.teamId === m.homeTeamId;
          const won = teamIsHome ? homeWon : awayWon;
          const lost = teamIsHome ? awayWon : homeWon;
          if (lineup.isStarter) {
            if (won) p.wins++;
            else if (isDraw) p.draws++;
            else if (lost) p.losses++;
          }
          const conceded = teamIsHome ? m.awayScore : m.homeScore;
          const pos = (lineup.position ?? 'MID').toUpperCase();
          if (conceded === 0 && (pos === 'GK' || pos === 'DEF')) p.cleanSheets++;
        }
        if (m.mvpPlayerId === pp.playerId) p.mvp++;
        const ev = evAgg.get(pp.playerId);
        if (ev) {
          p.goals += ev.goals; p.assists += ev.assists; p.yellow += ev.yellow; p.red += ev.red;
        }
      }
    }

    // ── бонусы завершённых месячных турниров ──
    const teamBonus = new Map<number, number>();
    const playerBonus = new Map<number, number>();
    const teamTrophies = new Map<number, number>();
    const playerTrophies = new Map<number, number>();
    const results = all<{ place: number; team_id: number; roster_json: string }>(
      `SELECT tr.place, tr.team_id, tr.roster_json
       FROM tournament_results tr JOIN tournaments t ON t.id = tr.tournament_id
       WHERE t.season_id = ? AND t.status = 'completed'`,
      seasonId,
    );
    for (const r of results) {
      const bonus = tournamentBonuses(r.place, rules);
      const teamTotal = bonus.team + bonus.trophyTeam;
      if (teamTotal) teamBonus.set(r.team_id, (teamBonus.get(r.team_id) ?? 0) + teamTotal);
      if (r.place === 1) teamTrophies.set(r.team_id, (teamTrophies.get(r.team_id) ?? 0) + 1);
      const roster = parseJson<number[]>(r.roster_json, []);
      const perPlayer = bonus.player + bonus.trophyPlayer;
      for (const pid of roster) {
        if (perPlayer) playerBonus.set(pid, (playerBonus.get(pid) ?? 0) + perPlayer);
        if (r.place === 1) playerTrophies.set(pid, (playerTrophies.get(pid) ?? 0) + 1);
      }
    }

    // ── запись результатов ──
    run('DELETE FROM match_player_points WHERE match_id IN (SELECT id FROM matches WHERE season_id = ?)', seasonId);
    run('DELETE FROM match_team_points WHERE match_id IN (SELECT id FROM matches WHERE season_id = ?)', seasonId);
    run('DELETE FROM player_ratings WHERE season_id = ?', seasonId);
    run('DELETE FROM team_ratings WHERE season_id = ?', seasonId);

    const now = nowIso();
    for (const m of scoringMatches) {
      const res = replay.points.get(m.id);
      if (!res) continue;
      run(
        'INSERT INTO match_team_points (match_id, team_id, points, breakdown) VALUES (?, ?, ?, ?)',
        m.id, res.home.teamId, res.home.points, JSON.stringify(res.home.breakdown),
      );
      run(
        'INSERT INTO match_team_points (match_id, team_id, points, breakdown) VALUES (?, ?, ?, ?)',
        m.id, res.away.teamId, res.away.points, JSON.stringify(res.away.breakdown),
      );
      for (const pp of res.playerPoints) {
        run(
          'INSERT INTO match_player_points (match_id, player_id, team_id, points, breakdown) VALUES (?, ?, ?, ?, ?)',
          m.id, pp.playerId, pp.teamId, pp.points, JSON.stringify(pp.breakdown),
        );
      }
    }

    let ratedPlayers = 0;
    for (const [playerId, a] of playerAgg) {
      const bonus = playerBonus.get(playerId) ?? 0;
      const trophies = playerTrophies.get(playerId) ?? 0;
      run(
        `INSERT INTO player_ratings
          (season_id, player_id, points, match_points, bonus_points, matches, wins, draws, losses, goals, assists, mvp, clean_sheets, yellow_cards, red_cards, trophies)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        seasonId, playerId, a.points + bonus, a.points, bonus, a.matches, a.wins, a.draws, a.losses,
        a.goals, a.assists, a.mvp, a.cleanSheets, a.yellow, a.red, trophies,
      );
      ratedPlayers++;
    }
    // Игроки, не сыгравшие ни одного матча, но получившие бонус (например, запасной чемпионского состава турнира)
    for (const [playerId, bonus] of playerBonus) {
      if (playerAgg.has(playerId)) continue;
      const trophies = playerTrophies.get(playerId) ?? 0;
      if (!bonus && !trophies) continue;
      run(
        `INSERT INTO player_ratings
          (season_id, player_id, points, match_points, bonus_points, matches, wins, draws, losses, goals, assists, mvp, clean_sheets, yellow_cards, red_cards, trophies)
         VALUES (?, ?, ?, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ?)`,
        seasonId, playerId, bonus, bonus, trophies,
      );
      ratedPlayers++;
    }

    let ratedTeams = 0;
    for (const [teamId, a] of teamAgg) {
      const bonus = teamBonus.get(teamId) ?? 0;
      const trophies = teamTrophies.get(teamId) ?? 0;
      const points = Math.max(0, a.points + bonus);
      run(
        `INSERT INTO team_ratings
          (season_id, team_id, points, match_points, bonus_points, matches, wins, draws, losses, goals_for, goals_against, clean_sheets, trophies)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        seasonId, teamId, points, a.points, bonus, a.matches, a.wins, a.draws, a.losses,
        a.goalsFor, a.goalsAgainst, a.cleanSheets, trophies,
      );
      ratedTeams++;
    }
    for (const [teamId, bonus] of teamBonus) {
      if (teamAgg.has(teamId)) continue;
      const trophies = teamTrophies.get(teamId) ?? 0;
      if (!bonus && !trophies) continue;
      run(
        `INSERT INTO team_ratings
          (season_id, team_id, points, match_points, bonus_points, matches, wins, draws, losses, goals_for, goals_against, clean_sheets, trophies)
         VALUES (?, ?, ?, 0, ?, 0, 0, 0, 0, 0, 0, 0, ?)`,
        seasonId, teamId, Math.max(0, bonus), bonus, trophies,
      );
      ratedTeams++;
    }

    void now;
    return { seasonId, matches: scoringMatches.length, ratedPlayers, ratedTeams };
  });
}

export function getMatchPoints(matchId: number): {
  teams: Array<{ teamId: number; points: number; breakdown: Record<string, number> }>;
  players: Array<{ playerId: number; teamId: number; points: number; breakdown: Record<string, number> }>;
} {
  const teams = all<{ team_id: number; points: number; breakdown: string | null }>(
    'SELECT team_id, points, breakdown FROM match_team_points WHERE match_id = ? ORDER BY team_id',
    matchId,
  ).map((t) => ({ teamId: t.team_id, points: t.points, breakdown: parseJson<Record<string, number>>(t.breakdown, {}) }));
  const players = all<{ player_id: number; team_id: number; points: number; breakdown: string | null }>(
    'SELECT player_id, team_id, points, breakdown FROM match_player_points WHERE match_id = ? ORDER BY points DESC, player_id',
    matchId,
  ).map((p) => ({ playerId: p.player_id, teamId: p.team_id, points: p.points, breakdown: parseJson<Record<string, number>>(p.breakdown, {}) }));
  return { teams, players };
}

export function getRecalcInfo(seasonId: number): { matches: number; players: number; teams: number } {
  const m = get<{ c: number }>("SELECT COUNT(*) AS c FROM matches WHERE season_id = ? AND status = 'completed' AND deleted_at IS NULL", seasonId);
  const p = get<{ c: number }>('SELECT COUNT(*) AS c FROM player_ratings WHERE season_id = ?', seasonId);
  const t = get<{ c: number }>('SELECT COUNT(*) AS c FROM team_ratings WHERE season_id = ?', seasonId);
  return { matches: m?.c ?? 0, players: p?.c ?? 0, teams: t?.c ?? 0 };
}
