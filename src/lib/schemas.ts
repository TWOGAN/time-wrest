import { z } from 'zod';

/** Схема матча для админ-API (создание и редактирование). */
export const lineupSchema = z.object({
  playerId: z.coerce.number().int().positive(),
  teamId: z.coerce.number().int().positive(),
  isStarter: z.boolean(),
});

export const eventSchema = z.object({
  teamId: z.coerce.number().int().positive(),
  playerId: z.coerce.number().int().positive(),
  type: z.enum(['goal', 'assist', 'yellow', 'red']),
});

export const matchSchema = z.object({
  seasonId: z.coerce.number().int().positive(),
  modeId: z.coerce.number().int().positive(),
  tournamentId: z.coerce.number().int().positive().nullable().optional(),
  homeTeamId: z.coerce.number().int().positive(),
  awayTeamId: z.coerce.number().int().positive(),
  homeScore: z.coerce.number().int().min(0).max(99),
  awayScore: z.coerce.number().int().min(0).max(99),
  playedAt: z.string().min(10),
  venue: z.string().trim().max(120).nullable().optional(),
  videoUrl: z.string().trim().max(500).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled']),
  mvpPlayerId: z.coerce.number().int().positive().nullable().optional(),
  lineups: z.array(lineupSchema).max(20).default([]),
  events: z.array(eventSchema).max(200).default([]),
});

export type MatchFormData = z.infer<typeof matchSchema>;

/** Схема новости для админ-API. */
export const newsSchema = z.object({
  title: z.string().trim().min(4, 'Заголовок — минимум 4 символа').max(160, 'Заголовок — максимум 160 символов'),
  category: z.enum(['news', 'announcement', 'match', 'event']),
  excerpt: z.string().trim().max(400).optional().nullable(),
  body: z.string().trim().min(20, 'Текст новости — минимум 20 символов').max(20000),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  linkLabel: z.string().trim().max(80).optional().nullable(),
  isPublished: z.boolean().optional(),
  publishedAt: z.string().optional().nullable(),
});
