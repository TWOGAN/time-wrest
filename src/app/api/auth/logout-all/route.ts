import { route, ok } from '@/lib/api';
import { getSessionUser, assertUser, bumpTokenVersion, clearSessionCookie } from '@/lib/auth';

export const POST = route(async () => {
  const user = assertUser(await getSessionUser());
  bumpTokenVersion(user.id);
  await clearSessionCookie();
  return ok({ message: 'Все сессии завершены. Потребуется повторный вход на всех устройствах.' });
});
