import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { respondInvite } from '@/lib/teams';

const schema = z.object({ action: z.enum(['accept', 'decline']) });

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, schema);
  const res = respondInvite(user.id, Number(params.id), body.action);
  return ok({ ...res, message: body.action === 'accept' ? 'Вы вступили в команду!' : 'Приглашение отклонено.' });
});
