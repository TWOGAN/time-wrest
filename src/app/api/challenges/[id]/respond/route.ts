import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { badRequest, unauthorized } from '@/lib/errors';
import { respondToChallenge } from '@/lib/challenges';

const schema = z.object({
  action: z.enum(['accept', 'decline']),
  note: z.string().trim().max(600, 'Комментарий — максимум 600 символов').optional().nullable(),
});

/** Капитан приглашённой команды принимает или отклоняет вызов (с причиной при отказе). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Войдите как капитан команды, чтобы ответить на вызов.');
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Некорректный номер вызова.');
  enforceRateLimit(`challenge-respond:${user.id}:${getIp(req)}`, 60, 60 * 60 * 1000);
  const body = await parseBody(req, schema);
  const res = respondToChallenge(user.id, id, body.action, body.note ?? null);
  const message = body.action === 'accept'
    ? `Вызов принят! Команда «${res.fromTeamName}» получила уведомление в командной почте — согласуйте дату и время матча.`
    : `Вызов отклонён. Причина передана команде «${res.fromTeamName}».`;
  return ok({ status: res.status, message });
});
