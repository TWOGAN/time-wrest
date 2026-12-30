import { describe, expect, it } from 'vitest';
import {
  buildPlayerCardModel,
  computeOverall,
  tierForOverall,
  CARD_TIER_LABELS,
  type PlayerCardStats,
} from '../../src/lib/player-card';

const base: PlayerCardStats = {
  position: 'MID',
  matches: 0,
  goals: 0,
  assists: 0,
  points: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  mvp: 0,
  cleanSheets: 0,
  yellowCards: 0,
  redCards: 0,
  trophies: 0,
  rank: null,
  totalPlayers: 65,
};

describe('Карточка игрока: рейтинг OVR и серии', () => {
  it('игрок без матчей получает базовый рейтинг 50 и бронзовую серию', () => {
    expect(computeOverall(base)).toBe(50);
    const model = buildPlayerCardModel(base);
    expect(model.tier).toBe('bronze');
    expect(model.tierLabel).toBe(CARD_TIER_LABELS.bronze);
    expect(model.rates.goalsPerMatch).toBe(0);
    expect(model.rates.winRate).toBe(0);
    expect(model.stats.every((s) => s.value === '0')).toBe(true);
  });

  it('бомбардир-лидер сезона получает элитную серию TOTW (85+)', () => {
    const stats: PlayerCardStats = {
      ...base,
      position: 'FWD',
      matches: 9,
      goals: 15,
      assists: 1,
      points: 90,
      wins: 6,
      mvp: 3,
    };
    expect(computeOverall(stats)).toBe(90);
    const model = buildPlayerCardModel(stats);
    expect(model.tier).toBe('totw');
    expect(model.tierLabel).toBe('TOTW');
    expect(model.positionCode).toBe('НАП');
    expect(model.rates.goalsPerMatch).toBeCloseTo(15 / 9, 3);
    expect(model.rates.winRate).toBeCloseTo((6 / 9) * 100, 3);
  });

  it('вратарь ценится за сухие матчи и победы, а не за голы', () => {
    const keeper: PlayerCardStats = {
      ...base,
      position: 'GK',
      matches: 8,
      wins: 7,
      cleanSheets: 2,
      points: 53,
    };
    const sameOutfield: PlayerCardStats = { ...keeper, position: 'MID' };
    expect(computeOverall(keeper)).toBeGreaterThan(computeOverall(sameOutfield));
    expect(computeOverall(keeper)).toBeGreaterThanOrEqual(75);
    expect(buildPlayerCardModel(keeper).tier).toBe('gold');
    expect(buildPlayerCardModel(keeper).positionCode).toBe('ВРТ');
  });

  it('защитник получает бонус за сухие матчи, нападающий — нет', () => {
    const def: PlayerCardStats = { ...base, position: 'DEF', matches: 8, wins: 7, cleanSheets: 2, points: 55 };
    const fwd: PlayerCardStats = { ...def, position: 'FWD' };
    expect(computeOverall(def)).toBeGreaterThan(computeOverall(fwd));
  });

  it('пороги серий: 85 → TOTW, 76 → золото, 66 → серебро, 65 → бронза', () => {
    expect(tierForOverall(99)).toBe('totw');
    expect(tierForOverall(85)).toBe('totw');
    expect(tierForOverall(84)).toBe('gold');
    expect(tierForOverall(76)).toBe('gold');
    expect(tierForOverall(75)).toBe('silver');
    expect(tierForOverall(66)).toBe('silver');
    expect(tierForOverall(65)).toBe('bronze');
    expect(tierForOverall(50)).toBe('bronze');
  });

  it('в карточке шесть показателей в заданном порядке и с подписями', () => {
    const model = buildPlayerCardModel({ ...base, position: 'FWD', matches: 9, goals: 15, assists: 1, points: 90, wins: 6, mvp: 3 });
    expect(model.stats.map((s) => s.key)).toEqual(['goals', 'assists', 'matches', 'points', 'wins', 'mvp']);
    expect(model.stats.map((s) => s.label)).toEqual(['Голы', 'Ассисты', 'Игры', 'Очки', 'Победы', 'MVP']);
    expect(model.stats.map((s) => s.value)).toEqual(['15', '1', '9', '90', '6', '3']);
  });

  it('рейтинг не выходит за диапазон 50–99 даже при абсурдных числах', () => {
    const insane: PlayerCardStats = {
      ...base,
      position: 'FWD',
      matches: 1,
      goals: 100,
      assists: 100,
      points: 1000,
      wins: 1,
      mvp: 50,
      cleanSheets: 50,
    };
    expect(computeOverall(insane)).toBeLessThanOrEqual(99);
    expect(computeOverall({ ...base, matches: -5, goals: -3 })).toBe(50);
    expect(Number.isNaN(computeOverall({ ...base, points: Number.NaN }))).toBe(false);
  });
});
