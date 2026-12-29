import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { rollbackMatch } from '@/lib/matches';
import { getMatchPoints } from '@/lib/ratings';

const schema = z.object({ revisionId: z.coerce.number().int().positive('Выберите ревизию для отката') });

export const POST = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'matches.manage');
  const body = await parseBody(req, schema);
  const res = rollbackMatch(Number(params.id), body.revisionId, { adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({ ...res, points: getMatchPoints(res.matchId), message: `Статистика откатана к выбранной версии (новая версия #${res.version}). Рейтинг пересчитан.` });
});
