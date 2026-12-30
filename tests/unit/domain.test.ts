import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Изолированная БД для интеграционных тестов доменной логики
const dbFile = path.join(os.tmpdir(), `tw-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_PATH = dbFile;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-domain-tests-0123456789abcdef';
process.env.DATA_DIR = path.join(os.tmpdir(), `tw-test-data-${Date.now()}`);

import { get, all, run, closeDb, getDb, withTx } from '../../src/lib/db';
import { seedScoringRules, setSetting } from '../../src/lib/settings';
import { recalculateSeason } from '../../src/lib/ratings';
import { saveMatch, deleteMatch, rollbackMatch, getMatchSnapshot, type MatchInput } from '../../src/lib/matches';
import { createSeasonRecord, ensureCurrentSeason, getCurrentSeason, getUpcomingSeason, startSeason, getArchiveSnapshot, rolloverSeason, getActiveTeamStandings, getActivePlayerStandings } from '../../src/lib/season';
import { createTournament, finalizeTournament } from '../../src/lib/tournaments';
import {
  createTeamForUser, sendJoinRequest, decideJoinRequest, invitePlayer, respondInvite, setMemberRole, excludeMember,
  transferCaptaincy, leaveTeam, sendJoinRequest as applyTeam, getActiveMembership,
} from '../../src/lib/teams';
import { registerTeamInMode, cancelRegistrationByCaptain } from '../../src/lib/modes';
import { addDays } from '../../src/lib/format';

let seasonId = 0;
let gameModeId = 0;
let ratingModeId = 0;
let tournamentModeId = 0;

function makeUser(name: string): number {
  const email = `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}${Math.random().toString(36).slice(2, 7)}@test.local`;
  return run("INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES (?, 'x', 'player', ?, ?)", email, name, new Date().toISOString()).lastInsertRowid;
}

function makePlayer(name: string, position = 'MID'): { userId: number; playerId: number; name: string; position: string } {
  const userId = makeUser(name);
  const playerId = run('INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, ?, ?, ?)', userId, name, position, new Date().toISOString()).lastInsertRowid;
  return { userId, playerId, name, position };
}

/** Создаёт команду с 8 игроками (капитан + 7 через заявки/приглашения). */
function makeTeam(name: string, opts: { size?: number } = {}): { teamId: number; captain: ReturnType<typeof makePlayer>; players: Array<ReturnType<typeof makePlayer>> } {
  const captain = makePlayer(`${name} Капитан`, 'FWD');
  const teamId = createTeamForUser(captain.userId, { name });
  const players = [captain];
  const want = opts.size ?? 8;
  for (let i = 1; i < want; i++) {
    const p = makePlayer(`${name} Игрок${i}`, i === 1 ? 'GK' : i <= 3 ? 'DEF' : i <= 6 ? 'MID' : 'FWD');
    players.push(p);
    if (i % 2 === 0) {
      const reqId = sendJoinRequest(p.userId, teamId, 'хочу в команду');
      decideJoinRequest(captain.userId, reqId, 'approve');
    } else {
      const invId = invitePlayer(captain.userId, teamId, p.playerId);
      respondInvite(p.userId, invId, 'accept');
    }
  }
  return { teamId, captain, players };
}

function buildMatch(over: Partial<MatchInput> & { homeTeamId: number; awayTeamId: number; home: Array<{ playerId: number; position?: string }>; away: Array<{ playerId: number; position?: string }> }): MatchInput {
  const lineups = [
    ...over.home.map((p, i) => ({ playerId: p.playerId, teamId: over.homeTeamId, isStarter: i < 6 })),
    ...over.away.map((p, i) => ({ playerId: p.playerId, teamId: over.awayTeamId, isStarter: i < 6 })),
  ];
  return {
    seasonId, modeId: gameModeId, tournamentId: null, homeScore: 0, awayScore: 0,
    playedAt: new Date().toISOString(), venue: 'Тестовая арена', videoUrl: null, note: null, status: 'completed',
    mvpPlayerId: over.away[0].playerId, lineups, events: [],
    ...over,
  };
}

beforeAll(() => {
  getDb();
  seedScoringRules();
  setSetting('team_sponsor_min', '80000');
  setSetting('player_sponsor_min', '15000');
  const now = new Date();
  const s = createSeasonRecord('Тестовый сезон', addDays(now, -10), addDays(now, 80), 'test-season');
  seasonId = s.id;
  gameModeId = run("INSERT INTO modes (slug, name, tagline, description, slot_limit, registration_deadline, sort) VALUES ('game', 'Игра', '6x6', 'Стандартная игра 6 на 6', 8, ?, 1)", addDays(now, 20).toISOString()).lastInsertRowid;
  ratingModeId = run("INSERT INTO modes (slug, name, tagline, description, slot_limit, registration_deadline, sort) VALUES ('rating', 'Рейтинговый', 'Перенос', 'Рейтинговая игра', 8, ?, 2)", addDays(now, 20).toISOString()).lastInsertRowid;
  tournamentModeId = run("INSERT INTO modes (slug, name, tagline, description, slot_limit, registration_deadline, sort) VALUES ('tournament', 'Турнир', 'Кубок', 'Месячный турнир', 8, NULL, 3)").lastInsertRowid;
});

afterAll(() => {
  closeDb();
  for (const ext of ['', '-wal', '-shm']) {
    try { fs.unlinkSync(dbFile + ext); } catch { /* ignore */ }
  }
});

describe('Матчи: сохранение, пересчёт, правка, удаление и откат', () => {
  let A: ReturnType<typeof makeTeam>;
  let B: ReturnType<typeof makeTeam>;
  let matchId = 0;
  let firstRevisionId = 0;

  it('создаёт команды по 8 игроков и матч, пересчитывает очки', () => {
    A = makeTeam('Альфа');
    B = makeTeam('Бета');
    expect(A.players.length).toBe(8);
    const input = buildMatch({
      homeTeamId: A.teamId, awayTeamId: B.teamId, home: A.players, away: B.players,
      homeScore: 2, awayScore: 1,
      mvpPlayerId: A.players[5].playerId, // нападающий
      events: [
        { teamId: A.teamId, playerId: A.players[0].playerId, type: 'goal' },
        { teamId: A.teamId, playerId: A.players[5].playerId, type: 'assist' },
        { teamId: A.teamId, playerId: A.players[5].playerId, type: 'goal' },
        { teamId: A.teamId, playerId: A.players[4].playerId, type: 'assist' },
        { teamId: B.teamId, playerId: B.players[5].playerId, type: 'goal' },
        { teamId: B.teamId, playerId: B.players[4].playerId, type: 'assist' },
        { teamId: B.teamId, playerId: B.players[2].playerId, type: 'yellow' },
      ],
    });
    const res = saveMatch(input, { adminId: null, adminName: 'Тест' });
    matchId = res.matchId;
    expect(res.version).toBe(1);
    expect(res.recalc[0].matches).toBe(1);

    // Команда А: участие 1 + победа 5 = 6; команда Б: 1
    const ta = get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, A.teamId)!;
    const tb = get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, B.teamId)!;
    expect(ta.points).toBe(6);
    expect(tb.points).toBe(1);

    // Капитан А: гол 3 + участие 1 + победа 3 = 7
    const pa0 = get<{ points: number; goals: number }>('SELECT points, goals FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, A.players[0].playerId)!;
    expect(pa0.points).toBe(7);
    expect(pa0.goals).toBe(1);
    // Игрок 5 А: гол 3 + ассист 2 + участие 1 + победа 3 + MVP 3 = 12
    const pa5 = get<{ points: number; goals: number; assists: number; mvp: number }>('SELECT points, goals, assists, mvp FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, A.players[5].playerId)!;
    expect(pa5.points).toBe(12);
    expect(pa5.goals).toBe(1);
    expect(pa5.assists).toBe(1);
    expect(pa5.mvp).toBe(1);
    // Вратарь Б: участие 1 (поражение 0), пропустил 2 — без сухого
    const pb1 = get<{ points: number; clean_sheets: number }>('SELECT points, clean_sheets FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, B.players[1].playerId)!;
    expect(pb1.points).toBe(1);
    expect(pb1.clean_sheets).toBe(0);

    const rev = get<{ id: number }>('SELECT id FROM match_revisions WHERE match_id = ? ORDER BY version ASC LIMIT 1', matchId)!;
    firstRevisionId = rev.id;
  });

  it('правка матча пересчитывает очки и создаёт новую ревизию', () => {
    const input = buildMatch({
      homeTeamId: A.teamId, awayTeamId: B.teamId, home: A.players, away: B.players,
      homeScore: 1, awayScore: 1,
      mvpPlayerId: B.players[5].playerId,
      events: [
        { teamId: A.teamId, playerId: A.players[5].playerId, type: 'goal' },
        { teamId: B.teamId, playerId: B.players[5].playerId, type: 'goal' },
      ],
    });
    const res = saveMatch(input, { matchId, adminId: null, adminName: 'Тест' });
    expect(res.version).toBe(2);
    // Ничья: А 1+2=3, Б 1+2=3
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, A.teamId)!.points).toBe(3);
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, B.teamId)!.points).toBe(3);
    // Бывший MVP потерял очки: теперь у игрока 5 А гол 3 + участие 1 + ничья 1 = 5
    expect(get<{ points: number }>('SELECT points FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, A.players[5].playerId)!.points).toBe(5);
    expect(get<{ count: number }>('SELECT COUNT(*) AS count FROM match_revisions WHERE match_id = ?', matchId)!.count).toBe(2);
  });

  it('удаление матча обнуляет его вклад, откат восстанавливает исходную версию', () => {
    const del = deleteMatch(matchId, { adminId: null, adminName: 'Тест' });
    expect(del.version).toBe(3);
    expect(get<{ deleted_at: string | null }>('SELECT deleted_at FROM matches WHERE id = ?', matchId)!.deleted_at).not.toBeNull();
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM team_ratings WHERE season_id = ?', seasonId)!.c).toBe(0);
    // Откат к первой ревизии (2:1 в пользу А)
    const rb = rollbackMatch(matchId, firstRevisionId, { adminId: null, adminName: 'Тест' });
    expect(rb.version).toBe(4);
    const snap = getMatchSnapshot(matchId)!;
    expect(snap.match.homeScore).toBe(2);
    expect(snap.match.awayScore).toBe(1);
    expect(get<{ deleted_at: string | null }>('SELECT deleted_at FROM matches WHERE id = ?', matchId)!.deleted_at).toBeNull();
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, A.teamId)!.points).toBe(6);
    expect(get<{ points: number }>('SELECT points FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, A.players[5].playerId)!.points).toBe(12);
    const actions = all<{ action: string }>('SELECT action FROM match_revisions WHERE match_id = ? ORDER BY version', matchId).map((r) => r.action);
    expect(actions).toEqual(['create', 'update', 'delete', 'rollback']);
  });

  it('отклоняет некорректную статистику (счёт не совпадает с голами)', () => {
    const bad = buildMatch({ homeTeamId: A.teamId, awayTeamId: B.teamId, home: A.players, away: B.players, homeScore: 3, awayScore: 0, events: [] });
    expect(() => saveMatch(bad, { adminId: null, adminName: 'Тест' })).toThrow(/не совпадают со счётом/);
  });

  it('пишет журнал аудита для каждого изменения', () => {
    const logs = all<{ action: string }>("SELECT action FROM audit_log WHERE entity_type = 'match' AND entity_id = ? ORDER BY id", matchId).map((l) => l.action);
    expect(logs).toEqual(['match.create', 'match.update', 'match.delete', 'match.rollback']);
  });
});

describe('Рейтинговый режим: перенос очков и правило «не в минус»', () => {
  it('переносит очки от проигравшего к победителю с учётом накопленных очков', () => {
    const C = makeTeam('Гамма');
    const D = makeTeam('Дельта');
    const E = makeTeam('Эпсилон');
    // Игра: Гамма побеждает Эпсилон 3:0 → Гамма 8 (1+5+2), Эпсилон 1
    saveMatch(buildMatch({ homeTeamId: C.teamId, awayTeamId: E.teamId, home: C.players, away: E.players, homeScore: 3, awayScore: 0, events: [
      { teamId: C.teamId, playerId: C.players[0].playerId, type: 'goal' },
      { teamId: C.teamId, playerId: C.players[0].playerId, type: 'goal' },
      { teamId: C.teamId, playerId: C.players[0].playerId, type: 'goal' },
    ] }), { adminId: null, adminName: 'Тест' });
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, C.teamId)!.points).toBe(8);
    // Рейтинговый: Дельта (0 очков) побеждает Гамму 2:0 → перенос 5+2*2=9, у Гаммы 8+1=9 → отдаёт 9
    const ratingMatch = saveMatch(buildMatch({ modeId: ratingModeId, homeTeamId: D.teamId, awayTeamId: C.teamId, home: D.players, away: C.players, homeScore: 2, awayScore: 0, events: [
      { teamId: D.teamId, playerId: D.players[0].playerId, type: 'goal' },
      { teamId: D.teamId, playerId: D.players[0].playerId, type: 'goal' },
    ] }), { adminId: null, adminName: 'Тест' });
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, C.teamId)!.points).toBe(0);
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, D.teamId)!.points).toBe(10);
    // У Гаммы не может быть меньше 0
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, C.teamId)!.points).toBeGreaterThanOrEqual(0);
    const tp = get<{ points: number; breakdown: string }>('SELECT points, breakdown FROM match_team_points WHERE match_id = ? AND team_id = ?', ratingMatch.matchId, D.teamId)!;
    expect(JSON.parse(tp.breakdown).rating_transfer_in).toBe(9);
  });

  it('при победе над командой с нулём очков переносится только заработок за участие', () => {
    const F = makeTeam('Дзета');
    const G = makeTeam('Эта');
    // У G 0 очков; F побеждает 1:0 в рейтинговом → перенос ограничен 1 очком за участие
    const m = saveMatch(buildMatch({ modeId: ratingModeId, homeTeamId: F.teamId, awayTeamId: G.teamId, home: F.players, away: G.players, homeScore: 1, awayScore: 0, events: [
      { teamId: F.teamId, playerId: F.players[0].playerId, type: 'goal' },
    ] }), { adminId: null, adminName: 'Тест' });
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, F.teamId)!.points).toBe(2);
    expect(get<{ points: number }>('SELECT points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, G.teamId)!.points).toBe(0);
    const gp = get<{ breakdown: string }>('SELECT breakdown FROM match_team_points WHERE match_id = ? AND team_id = ?', m.matchId, G.teamId)!;
    expect(JSON.parse(gp.breakdown).rating_transfer_out).toBe(-1);
  });
});

describe('Турниры: финализация, бонусы, трофеи и повторный расчёт', () => {
  it('начисляет бонусы топ-3 и трофеи чемпиону, пересчёт не дублирует трофеи', () => {
    const T1 = makeTeam('Турнир-1');
    const T2 = makeTeam('Турнир-2');
    const T3 = makeTeam('Турнир-3');
    const tournamentId = createTournament({
      seasonId, title: 'Кубок теста', month: '2026-12', description: null, registrationDeadline: addDays(new Date(), 5).toISOString(),
      slotLimit: 8, status: 'registration', prizeInfo: null,
    });
    for (const t of [T1, T2, T3]) {
      run("INSERT INTO registrations (mode_id, season_id, tournament_id, team_id, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)", tournamentModeId, seasonId, tournamentId, t.teamId, new Date().toISOString());
    }
    const r1 = finalizeTournament(tournamentId, [{ place: 1, teamId: T1.teamId }, { place: 2, teamId: T2.teamId }, { place: 3, teamId: T3.teamId }], { adminId: null, adminName: 'Тест' });
    expect(r1.recalc.ratedTeams).toBeGreaterThan(0);
    const p = (teamId: number) => get<{ points: number; bonus_points: number; trophies: number }>('SELECT points, bonus_points, trophies FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, teamId)!;
    expect(p(T1.teamId).bonus_points).toBe(100 + 15);
    expect(p(T2.teamId).bonus_points).toBe(60);
    expect(p(T3.teamId).bonus_points).toBe(30);
    expect(p(T1.teamId).trophies).toBe(1);
    expect(p(T2.teamId).trophies).toBe(0);
    // Игроки чемпиона: +10 за 1 место + 10 за трофей = 20 каждому (8 игроков)
    const pl = get<{ bonus_points: number; trophies: number }>('SELECT bonus_points, trophies FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, T1.players[3].playerId)!;
    expect(pl.bonus_points).toBe(20);
    expect(pl.trophies).toBe(1);
    expect(get<{ bonus_points: number }>('SELECT bonus_points FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, T2.players[3].playerId)!.bonus_points).toBe(6);
    expect(get<{ bonus_points: number }>('SELECT bonus_points FROM player_ratings WHERE season_id = ? AND player_id = ?', seasonId, T3.players[3].playerId)!.bonus_points).toBe(3);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM trophies WHERE tournament_id = ?', tournamentId)!.c).toBe(1 + 8);
    expect(get<{ status: string }>('SELECT status FROM tournaments WHERE id = ?', tournamentId)!.status).toBe('completed');

    // Меняем призёров: чемпион — T2
    finalizeTournament(tournamentId, [{ place: 1, teamId: T2.teamId }, { place: 2, teamId: T1.teamId }], { adminId: null, adminName: 'Тест' });
    expect(p(T1.teamId).bonus_points).toBe(60);
    expect(p(T1.teamId).trophies).toBe(0);
    expect(p(T2.teamId).bonus_points).toBe(115);
    // У T3 нет матчей и бонусов после пересчёта — строка рейтинга отсутствует
    expect(get<{ bonus_points: number }>('SELECT bonus_points FROM team_ratings WHERE season_id = ? AND team_id = ?', seasonId, T3.teamId)?.bonus_points ?? 0).toBe(0);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM trophies WHERE tournament_id = ?', tournamentId)!.c).toBe(1 + 8);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM tournament_results WHERE tournament_id = ?', tournamentId)!.c).toBe(2);
  });

  it('отклоняет финализацию с командой, не записанной в турнир, или дублем мест', () => {
    const T = makeTeam('Турнир-4');
    const tournamentId = createTournament({ seasonId, title: 'Кубок теста 2', month: '2027-01', description: null, registrationDeadline: addDays(new Date(), 5).toISOString(), slotLimit: 4, status: 'registration', prizeInfo: null });
    expect(() => finalizeTournament(tournamentId, [{ place: 1, teamId: T.teamId }], { adminId: null, adminName: 'Тест' })).toThrow(/записанная|только команда/);
    run("INSERT INTO registrations (mode_id, season_id, tournament_id, team_id, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)", tournamentModeId, seasonId, tournamentId, T.teamId, new Date().toISOString());
    expect(() => finalizeTournament(tournamentId, [{ place: 1, teamId: T.teamId }, { place: 1, teamId: T.teamId }], { adminId: null, adminName: 'Тест' })).toThrow();
  });
});

describe('Команды: состав, заявки, приглашения, капитанство', () => {
  it('один игрок — только одна команда; лимит 8 игроков; лимиты основы и запаса', () => {
    const team = makeTeam('Лимит', { size: 1 });
    const captain = team.captain;
    const p1 = makePlayer('Лимит Первый', 'MID');
    // заявка → подтверждение
    const req = sendJoinRequest(p1.userId, team.teamId, 'привет');
    expect(() => sendJoinRequest(p1.userId, team.teamId, 'дубль')).toThrow(/уже подали заявку/);
    decideJoinRequest(captain.userId, req, 'approve');
    expect(getActiveMembership(p1.playerId)?.teamId).toBe(team.teamId);
    // уже в команде — нельзя подать заявку в другую
    const other = makeTeam('Другая', { size: 1 });
    expect(() => sendJoinRequest(p1.userId, other.teamId)).toThrow(/уже состоите в команде/);
    // капитан другой команды не может одобрять чужие заявки
    const p2 = makePlayer('Лимит Второй', 'DEF');
    const req2 = sendJoinRequest(p2.userId, team.teamId);
    expect(() => decideJoinRequest(other.captain.userId, req2, 'approve')).toThrow(/только её капитан/);
    decideJoinRequest(captain.userId, req2, 'approve');
    // добьём до 8
    for (let i = 3; i <= 7; i++) {
      const p = makePlayer(`Лимит Игрок${i}`, i === 4 ? 'GK' : 'DEF');
      const r = sendJoinRequest(p.userId, team.teamId);
      decideJoinRequest(captain.userId, r, 'approve');
    }
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL', team.teamId)!.c).toBe(8);
    const p9 = makePlayer('Лимит Девятый', 'FWD');
    expect(() => sendJoinRequest(p9.userId, team.teamId)).toThrow(/8 игроков/);
    // основы не может быть больше 6
    const p1Row = get<{ player_id: number }>('SELECT player_id FROM team_members WHERE team_id = ? AND player_id = ?', team.teamId, p1.playerId)!;
    // p1 (первый после капитана) — starter (капитан + p1 + p2 + 3 = 6 starters, ещё 2 = sub)
    expect(get<{ roster_role: string }>('SELECT roster_role FROM team_members WHERE team_id = ? AND player_id = ?', team.teamId, p1.playerId)!.roster_role).toBe('starter');
    const subPlayer = get<{ player_id: number }>("SELECT player_id FROM team_members WHERE team_id = ? AND roster_role = 'sub' LIMIT 1", team.teamId)!;
    expect(() => setMemberRole(captain.userId, team.teamId, subPlayer.player_id, 'starter')).toThrow(/В основе уже 6/);
    // переведём p1 в запас (запас уже полон 2/2) → ошибка
    expect(() => setMemberRole(captain.userId, team.teamId, p1.playerId, 'sub')).toThrow(/В запасе уже 2/);
    // исключим запасного → освободится место, переведём p1 в запас
    excludeMember(captain.userId, team.teamId, subPlayer.player_id);
    setMemberRole(captain.userId, team.teamId, p1.playerId, 'sub');
    expect(get<{ roster_role: string }>('SELECT roster_role FROM team_members WHERE team_id = ? AND player_id = ?', team.teamId, p1.playerId)!.roster_role).toBe('sub');
    void p1Row;
  });

  it('приглашение, передача капитанства и выход из команды', () => {
    const team = makeTeam('Капитанство', { size: 3 });
    const guest = makePlayer('Приглашённый', 'FWD');
    const inv = invitePlayer(team.captain.userId, team.teamId, guest.playerId);
    // чужой игрок не может принять приглашение
    expect(() => respondInvite(team.players[1].userId, inv, 'accept')).toThrow(/другому игроку/);
    respondInvite(guest.userId, inv, 'accept');
    expect(getActiveMembership(guest.playerId)?.teamId).toBe(team.teamId);
    // капитан не может просто уйти, пока в команде есть другие
    expect(() => leaveTeam(team.captain.userId, team.teamId)).toThrow(/Передайте капитанство/);
    // передача капитанства
    transferCaptaincy(team.captain.userId, team.teamId, team.players[1].playerId);
    expect(get<{ captain_player_id: number }>('SELECT captain_player_id FROM teams WHERE id = ?', team.teamId)!.captain_player_id).toBe(team.players[1].playerId);
    // бывший капитан теперь может выйти
    const res = leaveTeam(team.captain.userId, team.teamId);
    expect(res.disbanded).toBe(false);
    expect(getActiveMembership(team.captain.playerId)).toBeNull();
    // новый капитан не может исключить сам себя
    expect(() => excludeMember(team.players[1].userId, team.teamId, team.players[1].playerId)).toThrow(/Капитан не может исключить себя/);
  });
});

describe('Запись в режимы', () => {
  it('требует минимум 6 игроков, проверяет дубли, дедлайн и лимит слотов', () => {
    const small = makeTeam('Маленькая', { size: 5 });
    expect(() => registerTeamInMode(small.captain.userId, 'game')).toThrow(/минимум 6/);
    // добавим шестого
    const p6 = makePlayer('Шестой', 'MID');
    const r6 = sendJoinRequest(p6.userId, small.teamId);
    decideJoinRequest(small.captain.userId, r6, 'approve');
    const reg = registerTeamInMode(small.captain.userId, 'game');
    expect(reg.registrationId).toBeGreaterThan(0);
    expect(() => registerTeamInMode(small.captain.userId, 'game')).toThrow(/уже записана/);
    // не капитан не может записывать
    expect(() => registerTeamInMode(p6.userId, 'game')).toThrow(/только капитан/);
    // отмена записи
    cancelRegistrationByCaptain(small.captain.userId, reg.registrationId);
    expect(get<{ status: string }>('SELECT status FROM registrations WHERE id = ?', reg.registrationId)!.status).toBe('cancelled');
    // можно записать заново
    expect(registerTeamInMode(small.captain.userId, 'game').registrationId).toBeGreaterThan(0);
    // лимит слотов: уменьшим до 1 и попробуем записать другую команду
    run('UPDATE modes SET slot_limit = 1 WHERE id = ?', gameModeId);
    const another = makeTeam('Вторая', { size: 6 });
    expect(() => registerTeamInMode(another.captain.userId, 'game')).toThrow(/Все слоты заняты/);
    run('UPDATE modes SET slot_limit = 8 WHERE id = ?', gameModeId);
    // дедлайн прошёл
    const oldDeadline = get<{ registration_deadline: string }>('SELECT registration_deadline FROM modes WHERE id = ?', ratingModeId)!.registration_deadline;
    run('UPDATE modes SET registration_deadline = ? WHERE id = ?', addDays(new Date(), -1).toISOString(), ratingModeId);
    expect(() => registerTeamInMode(another.captain.userId, 'rating')).toThrow(/Дедлайн записи/);
    run('UPDATE modes SET registration_deadline = ? WHERE id = ?', oldDeadline, ratingModeId);
    // турнир без открытого турнира (закрываем оставшиеся тестовые турниры сезона)
    run("UPDATE tournaments SET status = 'cancelled' WHERE season_id = ?", seasonId);
    expect(() => registerTeamInMode(another.captain.userId, 'tournament')).toThrow(/нет открытой записи/);
  });
});

describe('Изменение коэффициентов и завершение сезона', () => {
  it('изменение коэффициента и пересчёт меняют очки без правки кода', () => {
    const before = all<{ player_id: number; points: number }>('SELECT player_id, points FROM player_ratings WHERE season_id = ?', seasonId);
    const oldGoal = get<{ value: number }>("SELECT value FROM scoring_rules WHERE key = 'goal_player'")!.value;
    run("UPDATE scoring_rules SET value = ? WHERE key = 'goal_player'", oldGoal + 2);
    recalculateSeason(seasonId);
    const after = all<{ player_id: number; points: number }>('SELECT player_id, points FROM player_ratings WHERE season_id = ?', seasonId);
    const changed = after.filter((a) => a.points !== before.find((b) => b.player_id === a.player_id)?.points);
    expect(changed.length).toBeGreaterThan(0);
    run("UPDATE scoring_rules SET value = ? WHERE key = 'goal_player'", oldGoal);
    recalculateSeason(seasonId);
  });

  it('завершает сезон: архив, трофеи топ-3, новый сезон с обнулением, дедлайны режимов', () => {
    const teamsBefore = getActiveTeamStandings(seasonId);
    const playersBefore = getActivePlayerStandings(seasonId);
    expect(teamsBefore.length).toBeGreaterThan(3);
    expect(playersBefore.length).toBeGreaterThan(3);

    const res = rolloverSeason(seasonId, { manual: true, adminName: 'Тест' });
    expect(res.alreadyArchived).toBeFalsy();
    const old = get<{ status: string; archived_at: string }>('SELECT status, archived_at FROM seasons WHERE id = ?', seasonId)!;
    expect(old.status).toBe('archived');
    expect(old.archived_at).toBeTruthy();

    const snap = getArchiveSnapshot(seasonId)!;
    expect(snap.awards.teams[0].teamId).toBe(teamsBefore[0].teamId);
    expect(snap.awards.players[0].playerId).toBe(playersBefore[0].playerId);
    expect(snap.teams.length).toBe(teamsBefore.length);

    // награды сезона: 3 команды + 3 игрока + трофеи месячных турниров
    const awards = get<{ c: number }>("SELECT COUNT(*) AS c FROM trophies WHERE season_id = ? AND kind = 'season_award'", seasonId)!.c;
    expect(awards).toBe(6);
    expect(get<{ c: number }>("SELECT COUNT(*) AS c FROM trophies WHERE season_id = ? AND kind = 'season_award' AND team_id = ? AND place = 1", seasonId, teamsBefore[0].teamId)!.c).toBe(1);
    expect(get<{ c: number }>("SELECT COUNT(*) AS c FROM trophies WHERE season_id = ? AND kind = 'season_award' AND player_id = ? AND place = 1", seasonId, playersBefore[0].playerId)!.c).toBe(1);

    // после завершения активного сезона нет: создаётся следующий, но он ждёт запуска администратором
    expect(getCurrentSeason()).toBeNull();
    const pending = getUpcomingSeason()!;
    expect(pending.id).not.toBe(seasonId);
    expect(pending.status).toBe('upcoming');
    expect(res.newSeason.id).toBe(pending.id);
    // запуск сезона администратором переводит его в активный
    const started = startSeason(pending.id, { adminName: 'Тест' });
    expect(started.status).toBe('active');
    const current = getCurrentSeason()!;
    expect(current.id).toBe(pending.id);
    expect(new Date(current.endsAt).getTime()).toBeGreaterThan(Date.now());
    // повторно запустить уже идущий сезон нельзя
    expect(() => startSeason(pending.id)).toThrow(/уже идёт/);
    // показатели нового сезона обнулены
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM player_ratings WHERE season_id = ?', current.id)!.c).toBe(0);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM team_ratings WHERE season_id = ?', current.id)!.c).toBe(0);
    // старый сезон не пострадал
    expect(getActiveTeamStandings(seasonId).length).toBe(teamsBefore.length);
    // дедлайны обычных режимов обновлены (в будущем)
    const deadlines = all<{ registration_deadline: string }>("SELECT registration_deadline FROM modes WHERE slug <> 'tournament'");
    for (const d of deadlines) expect(new Date(d.registration_deadline).getTime()).toBeGreaterThan(Date.now());

    // повторный вызов идемпотентен и возвращает текущий активный сезон
    const again = rolloverSeason(seasonId, { manual: true });
    expect(again.alreadyArchived).toBe(true);
    expect(again.newSeason.id).toBe(current.id);
  });

  it('ensureCurrentSeason автоматически завершает сезон с истёкшей датой, но новый сезон ждёт запуска', () => {
    const current = getCurrentSeason()!;
    // сдвинем дату окончания в прошлое
    run('UPDATE seasons SET ends_at = ? WHERE id = ?', addDays(new Date(), -1).toISOString(), current.id);
    const next = ensureCurrentSeason();
    expect(next.id).not.toBe(current.id);
    expect(next.status).toBe('upcoming');
    expect(get<{ status: string }>('SELECT status FROM seasons WHERE id = ?', current.id)!.status).toBe('archived');
    expect(getCurrentSeason()).toBeNull();
    // пока сезон не запущен — возвращается тот же ожидающий сезон
    expect(ensureCurrentSeason().id).toBe(next.id);
    // после запуска администратором — активный
    const started = startSeason(next.id, { adminName: 'Тест' });
    expect(started.status).toBe('active');
    expect(ensureCurrentSeason().id).toBe(next.id);
    void withTx;
  });
});
