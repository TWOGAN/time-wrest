import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { createTeamForUser } from '@/lib/teams';
import { forbidden } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2, 'Название — от 2 до 40 символов').max(40),
  city: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().max(600).optional().nullable(),
});

export const POST = route(async (req) => {
  const user = assertUser(await getSessionUser());
  if (user.role === 'guest') throw forbidden('Гости не могут создавать команды. Активируйте игровой профиль в аккаунте.');
  const body = await parseBody(req, schema);
  const teamId = createTeamForUser(user.id, { name: body.name, city: body.city, description: body.description });
  return ok({ teamId, message: 'Команда создана! Вы — капитан. Теперь можно приглашать игроков и записываться в режимы.' });
});
