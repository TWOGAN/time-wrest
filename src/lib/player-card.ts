/**
 * Модель «карточки игрока» в духе футбольных симуляторов (FIFA / FC):
 * общий рейтинг OVR, тир карточки и шесть ключевых показателей сезона.
 *
 * Чистые функции без БД — модуль безопасен для клиента и покрыт юнит-тестами.
 */
import { POSITION_SHORT } from './format';

export type PlayerCardTier = 'totw' | 'gold' | 'silver' | 'bronze';

export interface PlayerCardStats {
  position: string;
  matches: number;
  goals: number;
  assists: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  mvp: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  trophies: number;
  rank: number | null;
  totalPlayers: number;
}

export interface PlayerCardStatItem {
  key: 'goals' | 'assists' | 'matches' | 'points' | 'wins' | 'mvp';
  label: string;
  value: string;
}

export interface PlayerCardModel {
  /** Общий рейтинг карточки, 50–99 */
  overall: number;
  tier: PlayerCardTier;
  /** Короткая метка тира для бейджа: TOTW / GOLD / SILVER / BRONZE */
  tierLabel: string;
  /** Название тира по-русски (для aria/title) */
  tierTitle: string;
  positionCode: string;
  stats: PlayerCardStatItem[];
  rates: {
    goalsPerMatch: number;
    assistsPerMatch: number;
    pointsPerMatch: number;
    winRate: number; // 0..100
  };
}

export const CARD_TIER_LABELS: Record<PlayerCardTier, string> = {
  totw: 'TOTW',
  gold: 'GOLD',
  silver: 'SILVER',
  bronze: 'BRONZE',
};

export const CARD_TIER_TITLES: Record<PlayerCardTier, string> = {
  totw: 'Команда недели — элитная серия',
  gold: 'Золотая серия',
  silver: 'Серебряная серия',
  bronze: 'Бронзовая серия',
};

interface PositionWeights {
  attack: number;
  creativity: number;
  impact: number;
  winRate: number;
  mvp: number;
  defense: number;
}

/** Веса показателей для расчёта OVR; сумма весов по каждой позиции = 1. */
const WEIGHTS: Record<string, PositionWeights> = {
  FWD: { attack: 0.42, creativity: 0.12, impact: 0.22, winRate: 0.09, mvp: 0.15, defense: 0 },
  MID: { attack: 0.18, creativity: 0.34, impact: 0.24, winRate: 0.1, mvp: 0.14, defense: 0 },
  DEF: { attack: 0.04, creativity: 0.1, impact: 0.24, winRate: 0.14, mvp: 0.1, defense: 0.38 },
  GK: { attack: 0, creativity: 0, impact: 0.2, winRate: 0.2, mvp: 0.05, defense: 0.55 },
};

/** Ориентиры для нормировки: средние показатели лидеров лиги за матч. */
const MAX_RATE = {
  goals: 1.6,
  assists: 0.7,
  points: 11.5,
  mvp: 0.35,
  cleanSheets: 0.45,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function norm(value: number, max: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(1, value / max) * 100;
}

export function computeOverall(stats: PlayerCardStats): number {
  const matches = Math.max(0, stats.matches);
  if (matches === 0) return 50;

  const attack = norm(stats.goals / matches, MAX_RATE.goals);
  const creativity = norm(stats.assists / matches, MAX_RATE.assists);
  const impact = norm(stats.points / matches, MAX_RATE.points);
  const winRate = norm(stats.wins / matches, 1);
  const mvpRate = norm(stats.mvp / matches, MAX_RATE.mvp);
  const defense = stats.position === 'GK' || stats.position === 'DEF'
    ? norm(stats.cleanSheets / matches, MAX_RATE.cleanSheets)
    : 0;

  const w = WEIGHTS[stats.position] ?? WEIGHTS.MID;
  const composite = attack * w.attack + creativity * w.creativity + impact * w.impact
    + winRate * w.winRate + mvpRate * w.mvp + defense * w.defense;

  return clamp(Math.round(50 + composite * 0.48), 50, 99);
}

export function tierForOverall(overall: number): PlayerCardTier {
  if (overall >= 85) return 'totw';
  if (overall >= 76) return 'gold';
  if (overall >= 66) return 'silver';
  return 'bronze';
}

export function buildPlayerCardModel(stats: PlayerCardStats): PlayerCardModel {
  const overall = computeOverall(stats);
  const tier = tierForOverall(overall);
  const matches = Math.max(0, stats.matches);

  const statsItems: PlayerCardStatItem[] = [
    { key: 'goals', label: 'Голы', value: String(stats.goals) },
    { key: 'assists', label: 'Ассисты', value: String(stats.assists) },
    { key: 'matches', label: 'Игры', value: String(matches) },
    { key: 'points', label: 'Очки', value: String(stats.points) },
    { key: 'wins', label: 'Победы', value: String(stats.wins) },
    { key: 'mvp', label: 'MVP', value: String(stats.mvp) },
  ];

  return {
    overall,
    tier,
    tierLabel: CARD_TIER_LABELS[tier],
    tierTitle: CARD_TIER_TITLES[tier],
    positionCode: POSITION_SHORT[stats.position] ?? stats.position,
    stats: statsItems,
    rates: {
      goalsPerMatch: matches > 0 ? stats.goals / matches : 0,
      assistsPerMatch: matches > 0 ? stats.assists / matches : 0,
      pointsPerMatch: matches > 0 ? stats.points / matches : 0,
      winRate: matches > 0 ? (stats.wins / matches) * 100 : 0,
    },
  };
}
