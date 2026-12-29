import { route, ok } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { ensurePlayerProfile } from '@/lib/users';

export const POST = route(async () => {
  const user = assertUser(await getSessionUser());
  const playerId = ensurePlayerProfile(user.id);
  return ok({ playerId, message: 'Игровой профиль активирован. Теперь можно создать команду или вступить в существующую.' });
});
