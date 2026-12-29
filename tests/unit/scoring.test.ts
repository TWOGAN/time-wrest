import { describe, it, expect } from 'vitest';
import {
  computePlayerPoints,
  computeRatingTeamPoints,
  computeStandardTeamPoints,
  comparePlayers,
  compareTeams,
  defaultRulesMap,
  replayTeamPoints,
  tournamentBonuses,
  validateMatch,
  type ScoringMatch,
} from '../../src/lib/scoring';

const rules = defaultRulesMap();

function baseMatch(over: Partial<ScoringMatch> = {}): ScoringMatch {
  return {
    id: 1,
    modeSlug: 'game',
    homeTeamId: 1,
    awayTeamId: 2,
    homeScore: 2,
    awayScore: 1,
    mvpPlayerId: null,
    lineups: [],
    events: [],
    ...over,
  };
}

describe('Очки игроков за матч', () => {
  it('начисляет гол, ассист, участие, победу основы, MVP и сухой матч', () => {
    const m = baseMatch({
      homeScore: 2,
      awayScore: 0,
      mvpPlayerId: 10,
      lineups: [
        { playerId: 10, teamId: 1, isStarter: true, position: 'FWD' },
        { playerId: 11, teamId: 1, isStarter: true, position: 'MID' },
        { playerId: 1, teamId: 1, isStarter: true, position: 'GK' },
        { playerId: 2, teamId: 1, isStarter: true, position: 'DEF' },
        { playerId: 12, teamId: 1, isStarter: false, position: 'FWD' },
        { playerId: 21, teamId: 2, isStarter: true, position: 'FWD' },
        { playerId: 22, teamId: 2, isStarter: false, position: 'MID' },
      ],
      events: [
        { teamId: 1, playerId: 10, type: 'goal' },
        { teamId: 1, playerId: 10, type: 'goal' },
        { teamId: 1, playerId: 11, type: 'assist' },
        { teamId: 1, playerId: 11, type: 'assist' },
        { teamId: 2, playerId: 21, type: 'yellow' },
        { teamId: 2, playerId: 21, type: 'red' },
      ],
    });
    const res = new Map(computePlayerPoints(m, rules).map((r) => [r.playerId, r]));
    // 10: 2 гола (6) + участие (1) + победа основы (3) + MVP (3) = 13
    expect(res.get(10)!.points).toBe(13);
    // 11: 2 ассиста (4) + участие (1) + победа основы (3) = 8
    expect(res.get(11)!.points).toBe(8);
    // 1 (вратарь): участие 1 + победа 3 + сухой матч 2 = 6
    expect(res.get(1)!.points).toBe(6);
    // 2 (защитник): 1 + 3 + 2 = 6
    expect(res.get(2)!.points).toBe(6);
    // 12 (запасной): участие 1, без бонуса за победу
    expect(res.get(12)!.points).toBe(1);
    // 21 (соперник): участие 1 + жёлтая -1 + красная -3 = -3, поражение 0
    expect(res.get(21)!.points).toBe(-3);
    // 22 (запасной соперника): 1
    expect(res.get(22)!.points).toBe(1);
  });

  it('при ничьей игроки основы получают +1, сухой матч не начисляется при 0:0 только GK/DEF', () => {
    const m = baseMatch({
      homeScore: 0, awayScore: 0,
      lineups: [
        { playerId: 1, teamId: 1, isStarter: true, position: 'GK' },
        { playerId: 2, teamId: 1, isStarter: true, position: 'MID' },
        { playerId: 3, teamId: 1, isStarter: false, position: 'DEF' },
      ],
    });
    const res = new Map(computePlayerPoints(m, rules).map((r) => [r.playerId, r.points]));
    expect(res.get(1)).toBe(1 + 1 + 2); // участие + ничья + сухой
    expect(res.get(2)).toBe(1 + 1); // полузащитник без сухого
    expect(res.get(3)).toBe(1 + 2); // запасной защитник: участие 1 + сухой матч 2, без бонуса за ничью
  });

  it('запасной защитник в сухом матче получает бонус сухого матча', () => {
    const m = baseMatch({
      homeScore: 0, awayScore: 0,
      lineups: [{ playerId: 3, teamId: 1, isStarter: false, position: 'DEF' }],
    });
    const res = computePlayerPoints(m, rules);
    expect(res[0].points).toBe(3); // участие 1 + сухой матч 2
  });

  it('учитывает изменённые коэффициенты из «досье»', () => {
    const custom = { ...rules, goal_player: 5, win_player: 4 };
    const m = baseMatch({
      homeScore: 1, awayScore: 0,
      lineups: [{ playerId: 10, teamId: 1, isStarter: true, position: 'FWD' }],
      events: [{ teamId: 1, playerId: 10, type: 'goal' }],
    });
    const res = computePlayerPoints(m, custom);
    expect(res[0].points).toBe(5 + 1 + 4);
  });
});

describe('Очки команд', () => {
  it('обычная игра: победа +5, участие +1, сухой матч +2', () => {
    const m = baseMatch({ homeScore: 2, awayScore: 0 });
    const r = computeStandardTeamPoints(m, rules);
    expect(r.home.points).toBe(1 + 5 + 2);
    expect(r.away.points).toBe(1);
  });

  it('обычная игра: ничья +2, поражение 0', () => {
    const draw = computeStandardTeamPoints(baseMatch({ homeScore: 1, awayScore: 1 }), rules);
    expect(draw.home.points).toBe(3);
    expect(draw.away.points).toBe(3);
    const loss = computeStandardTeamPoints(baseMatch({ homeScore: 0, awayScore: 3 }), rules);
    expect(loss.home.points).toBe(1);
    expect(loss.away.points).toBe(1 + 5 + 2);
  });

  it('рейтинговый матч: перенос 5 + 2×разница, но не более 25', () => {
    const m = baseMatch({ modeSlug: 'rating', homeScore: 3, awayScore: 1 });
    const r = computeRatingTeamPoints(m, rules, { 1: 20, 2: 20 });
    // 5 + 2*2 = 9; победитель: 1 + 9 = 10; проигравший: 1 - 9 = -8 (при наличии 20 очков)
    expect(r.home.points).toBe(10);
    expect(r.away.points).toBe(-8);
    expect(r.home.breakdown.rating_transfer_in).toBe(9);
    expect(r.away.breakdown.rating_transfer_out).toBe(-9);

    const big = computeRatingTeamPoints(baseMatch({ modeSlug: 'rating', homeScore: 12, awayScore: 0 }), rules, { 1: 100, 2: 100 });
    expect(big.home.breakdown.rating_transfer_in).toBe(25);
    expect(big.home.points).toBe(26);
    expect(big.away.points).toBe(-24);
  });

  it('рейтинговый матч: проигравший не уходит в минус (минимум 0)', () => {
    // у проигравшего 0 очков; он получает +1 за участие и может отдать только этот 1
    const r = computeRatingTeamPoints(baseMatch({ modeSlug: 'rating', homeScore: 0, awayScore: 3 }), rules, { 1: 0, 2: 0 });
    expect(r.home.points).toBe(0);
    expect(r.away.points).toBe(1 + 1); // 1 за участие + 1 перенесённый
    expect(r.away.breakdown.rating_transfer_in).toBe(1);
    expect(r.home.breakdown.rating_transfer_out).toBe(-1);
  });

  it('рейтинговый матч: при ничьей переноса нет, обе команды получают +1+2', () => {
    const r = computeRatingTeamPoints(baseMatch({ modeSlug: 'rating', homeScore: 2, awayScore: 2 }), rules, { 1: 10, 2: 10 });
    expect(r.home.points).toBe(3);
    expect(r.away.points).toBe(3);
    expect(r.home.breakdown.rating_transfer_in).toBeUndefined();
  });
});

describe('Хронологический пересчёт и турнирные бонусы', () => {
  it('replayTeamPoints учитывает накопленные очки при переносе', () => {
    const matches: ScoringMatch[] = [
      baseMatch({ id: 1, modeSlug: 'game', homeTeamId: 1, awayTeamId: 2, homeScore: 3, awayScore: 0 }), // A +8, B +1
      // B побеждает 2:0: перенос 9 от A (у A 8 + 1 за участие = 9) → B: 1+9=10, A: 1-9=-8
      baseMatch({ id: 2, modeSlug: 'rating', homeTeamId: 2, awayTeamId: 1, homeScore: 2, awayScore: 0, lineups: [], events: [] }),
      // A побеждает 5:0: перенос 15, но у B накоплено 11 + 1 за участие = 12 → отдаёт 12; A: 1+12=13, B: 1-12=-11
      baseMatch({ id: 3, modeSlug: 'rating', homeTeamId: 1, awayTeamId: 2, homeScore: 5, awayScore: 0 }),
    ];
    const res = replayTeamPoints(matches, rules);
    expect(res.points.get(1)!.home.points).toBe(8);
    expect(res.points.get(1)!.away.points).toBe(1);
    expect(res.points.get(2)!.home.points).toBe(10);
    expect(res.points.get(2)!.away.points).toBe(-8);
    expect(res.points.get(3)!.home.points).toBe(13);
    expect(res.points.get(3)!.away.points).toBe(-11);
    expect(res.finalRunning[1]).toBe(13); // 8 - 8 + 13
    expect(res.finalRunning[2]).toBe(0); // 1 + 10 - 11
  });

  it('бонусы турнира: 1 место +100/+15 команде и +10/+10 игрокам; 2 и 3 без трофея', () => {
    expect(tournamentBonuses(1, rules)).toEqual({ team: 100, player: 10, trophyTeam: 15, trophyPlayer: 10 });
    expect(tournamentBonuses(2, rules)).toEqual({ team: 60, player: 6, trophyTeam: 0, trophyPlayer: 0 });
    expect(tournamentBonuses(3, rules)).toEqual({ team: 30, player: 3, trophyTeam: 0, trophyPlayer: 0 });
  });
});

describe('Тай-брейки', () => {
  const P = (o: Partial<{ points: number; goals: number; assists: number; matches: number; displayName: string }>) => ({
    points: 10, goals: 5, assists: 3, matches: 4, displayName: 'Игрок', ...o,
  });

  it('игроки: очки → голы → ассисты → меньше матчей → имя', () => {
    expect(comparePlayers(P({ points: 12 }), P({ points: 10 }))).toBeLessThan(0);
    expect(comparePlayers(P({ goals: 7 }), P({ goals: 5 }))).toBeLessThan(0);
    expect(comparePlayers(P({ assists: 5 }), P({ assists: 3 }))).toBeLessThan(0);
    expect(comparePlayers(P({ matches: 3 }), P({ matches: 5 }))).toBeLessThan(0);
    expect(comparePlayers(P({ displayName: 'Антон' }), P({ displayName: 'Борис' }))).toBeLessThan(0);
  });

  it('команды: очки → трофеи → разница мячей → забитые → имя', () => {
    const T = (o: Partial<{ points: number; trophies: number; goalsFor: number; goalsAgainst: number; name: string }>) => ({
      points: 20, trophies: 0, goalsFor: 10, goalsAgainst: 5, name: 'Команда', ...o,
    });
    expect(compareTeams(T({ points: 25 }), T({ points: 20 }))).toBeLessThan(0);
    expect(compareTeams(T({ trophies: 1 }), T({ trophies: 0 }))).toBeLessThan(0);
    expect(compareTeams(T({ goalsFor: 12, goalsAgainst: 4 }), T({ goalsFor: 10, goalsAgainst: 5 }))).toBeLessThan(0);
    expect(compareTeams(T({ goalsFor: 15, goalsAgainst: 10 }), T({ goalsFor: 12, goalsAgainst: 7 }))).toBeLessThan(0); // разница равна, больше забитых
    expect(compareTeams(T({ name: 'Атлант' }), T({ name: 'Шторм' }))).toBeLessThan(0);
  });
});

describe('Валидация матча', () => {
  const valid = {
    homeTeamId: 1, awayTeamId: 2, homeScore: 1, awayScore: 0, mvpPlayerId: 10,
    lineups: [
      { playerId: 10, teamId: 1, isStarter: true },
      ...Array.from({ length: 6 }, (_, i) => ({ playerId: 20 + i, teamId: 2, isStarter: i < 4 })),
    ],
    events: [{ playerId: 10, teamId: 1, type: 'goal' as const }],
  };

  it('корректный матч не имеет ошибок', () => {
    expect(validateMatch(valid)).toEqual([]);
  });

  it('ловит несовпадение голов и счёта', () => {
    const errs = validateMatch({ ...valid, homeScore: 2 });
    expect(errs.some((e) => e.includes('не совпадают со счётом'))).toBe(true);
  });

  it('ловит превышение основы (>6) и запаса (>2)', () => {
    const lineups = [
      ...Array.from({ length: 7 }, (_, i) => ({ playerId: 10 + i, teamId: 1, isStarter: true })),
      ...Array.from({ length: 3 }, (_, i) => ({ playerId: 30 + i, teamId: 1, isStarter: false })),
    ];
    const errs = validateMatch({ ...valid, lineups });
    expect(errs.some((e) => e.includes('больше 6 игроков в основе'))).toBe(true);
    expect(errs.some((e) => e.includes('больше 2 запасных'))).toBe(true);
  });

  it('ловит MVP вне заявки и одинаковые команды', () => {
    const errs = validateMatch({ ...valid, mvpPlayerId: 999, awayTeamId: 1 });
    expect(errs.some((e) => e.includes('MVP'))).toBe(true);
    expect(errs.some((e) => e.includes('разными'))).toBe(true);
  });
});
