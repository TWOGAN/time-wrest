import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { createStaff } from '@/lib/users';
import { logAudit } from '@/lib/audit';

const schema = z.object({
  displayName: z.string().trim().min(2, 'Имя — от 2 до 50 символов').max(50),
  email: z.string().trim().email('Укажите корректный email').max(120),
  login: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,32}$/, 'Логин — 3–32 символа: латиница, цифры, точка, дефис, подчёркивание'),
  password: z.string().max(72).optional().nullable(),
  adminLevel: z.enum(['superadmin', 'admin', 'moderator']),
});

/** «Добавить работника»: создаёт учётную запись сотрудника и одноразовый код входа (показываются один раз). */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'staff.manage');
  const b = await parseBody(req, schema);
  const res = createStaff(
    { displayName: b.displayName, email: b.email, login: b.login, password: b.password || null, adminLevel: b.adminLevel },
    { id: admin.id, adminLevel: admin.adminLevel },
  );
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'staff.create', entityType: 'user', entityId: res.userId,
    summary: `Создан работник лиги «${b.displayName}» (${res.login}, уровень: ${b.adminLevel}) и выдан одноразовый код входа`,
    details: { userId: res.userId, login: res.login, email: res.email, adminLevel: b.adminLevel }, ip: getIp(req),
  });
  return ok({
    userId: res.userId, login: res.login, email: res.email, generatedPassword: res.generatedPassword, code: res.code,
    message: `Работник «${b.displayName}» создан. Сохраните одноразовый код — он показывается один раз.`,
  });
});
