import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { sendJoinRequest } from '@/lib/teams';
import { ApiError } from '@/lib/errors';

const schema = z.object({ message: z.string().trim().max(300).optional().nullable() });

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  if (user.role === 'guest') throw new ApiError(403, 'Гости не могут подавать заявки в команды. Активируйте игровой профиль в аккаунте.');
  const body = await parseBody(req, schema);
  const requestId = sendJoinRequest(user.id, Number(params.id), body.message);
  return ok({ requestId, message: 'Заявка отправлена капитану. Ответ появится в личном кабинете.' });
});
