import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get } from '@/lib/db';
import { updateTournament } from '@/lib/tournaments';
import { recalculateSeason } from '@/lib/ratings';
import { logAudit } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';

const schema = z.object({
  title: z.string().trim().min(3).max(100).optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  registrationDeadline: z.string().optional(),
  slotLimit: z.coerce.number().int().min(2).max(64).optional(),
  status: z.enum(['upcoming', 'registration', 'ongoing', 'completed', 'cancelled']).optional(),
  prizeInfo: z.string().trim().max(400).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'tournaments.manage');
  const id = Number(params.id);
  const cur = get<{ id: number; title: string; status: string; season_id: number; registration_deadline: string }>('SELECT * FROM tournaments WHERE id = ?', id);
  if (!cur) throw notFound('Турнир не найден.');
  const b = await parseBody(req, schema);
  const patch: Parameters<typeof updateTournament>[1] = {};
  if (b.title !== undefined) patch.title = b.title;
  if (b.month !== undefined) patch.month = b.month;
  if (b.description !== undefined) patch.description = b.description;
  if (b.registrationDeadline !== undefined) {
    const d = new Date(b.registrationDeadline);
    if (Number.isNaN(d.getTime())) throw badRequest('Некорректный дедлайн.');
    patch.registrationDeadline = d.toISOString();
  }
  if (b.slotLimit !== undefined) patch.slotLimit = b.slotLimit;
  if (b.status !== undefined) patch.status = b.status;
  if (b.prizeInfo !== undefined) patch.prizeInfo = b.prizeInfo;
  updateTournament(id, patch);
  if (cur.status === 'completed' && b.status !== undefined && b.status !== 'completed') {
    recalculateSeason(cur.season_id);
  }
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'tournament.update', entityType: 'tournament', entityId: id,
    summary: `Изменён турнир «${b.title ?? cur.title}»${b.status ? ` · статус: ${b.status}` : ''}`,
    details: { before: cur, patch: b }, ip: getIp(req),
  });
  return ok({ message: 'Турнир обновлён.' });
});
