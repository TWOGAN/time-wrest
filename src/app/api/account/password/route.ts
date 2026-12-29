import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser, setSessionCookie } from '@/lib/auth';
import { changePassword } from '@/lib/users';

const schema = z.object({
  currentPassword: z.string().min(1, 'Введите текущий пароль').max(72),
  newPassword: z.string().min(8, 'Новый пароль — минимум 8 символов').max(72),
});

export const POST = route(async (req) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, schema);
  const newVersion = changePassword(user.id, body.currentPassword, body.newPassword);
  // Текущее устройство остаётся в системе, остальные сессии инвалидированы
  await setSessionCookie(user.id, newVersion);
  return ok({ message: 'Пароль изменён. Остальные сессии завершены.' });
});
