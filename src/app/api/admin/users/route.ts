import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { adminCreateUser } from '@/lib/users';
import { logAudit } from '@/lib/audit';

const schema = z.object({
  role: z.enum(['guest', 'player']),
  email: z.string().trim().email('Укажите корректный email').max(120),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(72),
  displayName: z.string().trim().min(2, 'Имя — от 2 до 50 символов').max(50),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']).optional().nullable(),
});

export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'users.manage');
  const b = await parseBody(req, schema);
  const userId = adminCreateUser({ role: b.role, email: b.email, password: b.password, displayName: b.displayName, position: b.position });
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'user.create', entityType: 'user', entityId: userId,
    summary: `Администратор создал пользователя «${b.displayName}» (${b.email}, роль: ${b.role === 'player' ? 'игрок' : 'гость'})`,
    details: { userId, email: b.email, role: b.role }, ip: getIp(req),
  });
  return ok({ userId, message: `Пользователь «${b.displayName}» создан.` });
});
