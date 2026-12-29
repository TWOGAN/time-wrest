import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { invitePlayer } from '@/lib/teams';

const schema = z.object({ playerId: z.coerce.number().int().positive('Выберите игрока') });

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, schema);
  const inviteId = invitePlayer(user.id, Number(params.id), body.playerId);
  return ok({ inviteId, message: 'Приглашение отправлено игроку.' });
});
