import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { get } from '@/lib/db';
import {
  getStaffTicket, clearStaffTicket, verifyPassword, setSessionCookie, consumeAdminCode,
} from '@/lib/auth';
import { badRequest, forbidden } from '@/lib/errors';

const schema = z.object({
  identifier: z.string().trim().min(2, 'Укажите логин или email').max(120),
  password: z.string().min(1, 'Введите пароль').max(72),
});

/** Шаг 2 входа сотрудника: тикет из шага 1 + логин/пароль. Код гасится только после успешного входа. */
export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`staff-login:${ip}`, 20, 10 * 60 * 1000);
  const ticket = await getStaffTicket();
  if (!ticket) throw badRequest('Сначала введите одноразовый код работника (шаг 1).');

  const body = await parseBody(req, schema);
  const identifier = body.identifier.trim().toLowerCase();
  const user = get<{
    id: number; login: string | null; email: string; display_name: string; password_hash: string; role: string; admin_level: string | null;
    token_version: number; is_blocked: number;
  }>('SELECT id, login, email, display_name, password_hash, role, admin_level, token_version, is_blocked FROM users WHERE (login = ? COLLATE NOCASE OR email = ? COLLATE NOCASE) AND id = ?', identifier, identifier, ticket.userId);

  if (!user || !verifyPassword(body.password, user.password_hash)) {
    throw badRequest('Неверный логин или пароль сотрудника.', { password: 'Неверный логин или пароль' });
  }
  if (user.is_blocked) throw forbidden('Учётная запись сотрудника заблокирована.');
  if (user.role !== 'admin' || !user.admin_level) throw forbidden('Учётная запись не является рабочей.');

  const codeRow = get<{ user_id: number }>('SELECT user_id FROM admin_codes WHERE id = ?', ticket.codeId);
  if (!codeRow || codeRow.user_id !== user.id) throw badRequest('Сессия входа устарела. Начните заново.');
  if (!consumeAdminCode(ticket.codeId)) {
    await clearStaffTicket();
    throw badRequest('Одноразовый код уже был использован. Запросите новый код.');
  }
  await setSessionCookie(user.id, user.token_version);
  await clearStaffTicket();
  return ok({
    user: { id: user.id, displayName: user.display_name, adminLevel: user.admin_level },
    redirect: user.admin_level === 'moderator' ? '/admin/news' : '/admin',
  });
});
