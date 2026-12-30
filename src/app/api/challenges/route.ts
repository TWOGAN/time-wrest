import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { unauthorized } from '@/lib/errors';
import { createChallenge } from '@/lib/challenges';

const schema = z.object({
  modeSlug: z.enum(['game', 'rating']),
  toTeamId: z.coerce.number().int().positive('Выберите команду для вызова'),
  message: z.string().trim().max(500, 'Сообщение — максимум 500 символов').optional().nullable(),
});

/** Капитан бросает вызов другой команде в режиме «Игра» или «Рейтинговый». */
export const POST = route(async (req) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Войдите как капитан команды, чтобы бросить вызов.');
  enforceRateLimit(`challenge:${user.id}:${getIp(req)}`, 25, 60 * 60 * 1000, 'Слишком много вызовов за час. Попробуйте позже.');
  const body = await parseBody(req, schema);
  const res = createChallenge(user.id, { modeSlug: body.modeSlug, toTeamId: body.toTeamId, message: body.message ?? null });
  return ok({
    challenge: res.challenge,
    message: `Вызов отправлен команде «${res.toTeamName}». Команда получила сообщение в командной почте — ответ придёт сюда же, в вашу командную почту.`,
  });
});
