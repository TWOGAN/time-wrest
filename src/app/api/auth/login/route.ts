import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { get } from '@/lib/db';
import { verifyPassword, setSessionCookie } from '@/lib/auth';
import { badRequest, forbidden } from '@/lib/errors';

const schema = z.object({
  identifier: z.string().trim().min(3, 'Укажите email').max(120),
  password: z.string().min(1, 'Введите пароль').max(72),
});

export const POST = route(async (req) => {
  const ip = getIp(req);
  const body = await parseBody(req, schema);
  const identifier = body.identifier.trim().toLowerCase();

  enforceRateLimit(`login:ip:${ip}`, 40, 10 * 60 * 1000);
  enforceRateLimit(`login:id:${identifier}`, 10, 5 * 60 * 1000, 'Слишком много попыток входа. Повторите через несколько минут.');

  const user = get<{
    id: number; email: string; login: string | null; password_hash: string; role: string; admin_level: string | null;
    display_name: string; token_version: number; is_blocked: number;
  }>(
    'SELECT id, email, login, password_hash, role, admin_level, display_name, token_version, is_blocked FROM users WHERE email = ? COLLATE NOCASE OR login = ? COLLATE NOCASE',
    identifier, identifier,
  );

  // Единое сообщение об ошибке — не раскрываем, существует ли аккаунт
  if (!user || !verifyPassword(body.password, user.password_hash)) {
    if (user) {
      // дополнительная защита от перебора по конкретному аккаунту
      enforceRateLimit(`login:uid:${user.id}`, 12, 5 * 60 * 1000, 'Слишком много неудачных попыток входа. Повторите через несколько минут.');
    }
    throw badRequest('Неверный email или пароль.', { password: 'Неверный email или пароль' });
  }
  if (user.is_blocked) throw forbidden('Аккаунт заблокирован администратором лиги.');
  if (user.role === 'admin') {
    throw forbidden('Сотрудники лиги входят через раздел «Работник»: одноразовый код + логин и пароль.');
  }

  await setSessionCookie(user.id, user.token_version);
  return ok({
    user: { id: user.id, displayName: user.display_name, role: user.role },
    redirect: '/account',
  });
});
