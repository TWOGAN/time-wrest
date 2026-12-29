import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { finalizeTournament } from '@/lib/tournaments';

const schema = z.object({
  results: z.array(z.object({
    place: z.coerce.number().int().min(1).max(3),
    teamId: z.coerce.number().int().positive(),
  })).min(1, 'Укажите хотя бы одного призёра').max(3),
});

/** Финализация турнира: топ-3 → бонусные очки, трофеи и автоматический пересчёт рейтинга. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'tournaments.manage');
  const b = await parseBody(req, schema);
  const res = finalizeTournament(Number(params.id), b.results as Array<{ place: 1 | 2 | 3; teamId: number }>, {
    adminId: admin.id, adminName: admin.displayName, ip: getIp(req),
  });
  return ok({ ...res, message: 'Итоги турнира внесены: бонусные очки и трофеи начислены, рейтинг пересчитан.' });
});
