import { route, ok, getIp } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { badRequest, unauthorized } from '@/lib/errors';
import { cancelChallenge } from '@/lib/challenges';

/** Капитан отменяет свой ещё не рассмотренный вызов. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Войдите как капитан команды, чтобы отменить вызов.');
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Некорректный номер вызова.');
  enforceRateLimit(`challenge-cancel:${user.id}:${getIp(req)}`, 40, 60 * 60 * 1000);
  const res = cancelChallenge(user.id, id);
  return ok({ message: `Вызов отменён. Команда «${res.toTeamName}» получила уведомление в командной почте.` });
});
