import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { createTournament } from '@/lib/tournaments';
import { logAudit } from '@/lib/audit';
import { badRequest } from '@/lib/errors';

const schema = z.object({
  seasonId: z.coerce.number().int().positive(),
  title: z.string().trim().min(3, 'Название — минимум 3 символа').max(100),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Месяц в формате ГГГГ-ММ'),
  description: z.string().trim().max(1000).nullable().optional(),
  registrationDeadline: z.string().min(10, 'Укажите дедлайн записи'),
  slotLimit: z.coerce.number().int().min(2).max(64).default(8),
  status: z.enum(['upcoming', 'registration', 'ongoing', 'completed', 'cancelled']).default('registration'),
  prizeInfo: z.string().trim().max(400).nullable().optional(),
});

export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'tournaments.manage');
  const b = await parseBody(req, schema);
  const deadline = new Date(b.registrationDeadline);
  if (Number.isNaN(deadline.getTime())) throw badRequest('Некорректный дедлайн записи.');
  const id = createTournament({
    seasonId: b.seasonId, title: b.title, month: b.month, description: b.description?.trim() || null,
    registrationDeadline: deadline.toISOString(), slotLimit: b.slotLimit, status: b.status, prizeInfo: b.prizeInfo?.trim() || null,
  });
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'tournament.create', entityType: 'tournament', entityId: id,
    summary: `Создан турнир «${b.title}» (${b.month})`, details: { ...b, id }, ip: getIp(req),
  });
  return ok({ tournamentId: id, message: 'Турнир создан.' });
});
