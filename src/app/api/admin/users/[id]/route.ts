import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get } from '@/lib/db';
import { adminResetUserPassword, adminSetBlocked, deleteUserAccount } from '@/lib/users';
import { logAudit } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';

const patchSchema = z.object({ action: z.enum(['block', 'unblock', 'reset_password']) });

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'users.manage');
  const userId = Number(params.id);
  const target = get<{ id: number; display_name: string; role: string }>('SELECT id, display_name, role FROM users WHERE id = ?', userId);
  if (!target) throw notFound('Пользователь не найден.');
  if (target.id === admin.id) throw badRequest('Нельзя заблокировать собственный аккаунт.');
  if (target.role === 'admin') throw badRequest('Сотрудники лиги управляются в разделе «Сотрудники».');
  const b = await parseBody(req, patchSchema);
  if (b.action === 'reset_password') {
    const password = adminResetUserPassword(userId);
    logAudit({
      adminId: admin.id, adminName: admin.displayName, action: 'user.reset_password',
      entityType: 'user', entityId: userId,
      summary: `Сброшен пароль пользователя «${target.display_name}» (${target.id})`,
      ip: getIp(req),
    });
    return ok({
      message: 'Пароль сброшен, все сессии пользователя завершены. Передайте новый пароль владельцу аккаунта — он сможет сменить его в настройках.',
      password,
    });
  }
  adminSetBlocked(userId, b.action === 'block');
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: b.action === 'block' ? 'user.block' : 'user.unblock',
    entityType: 'user', entityId: userId,
    summary: `${b.action === 'block' ? 'Заблокирован' : 'Разблокирован'} пользователь «${target.display_name}»`,
    ip: getIp(req),
  });
  return ok({ message: b.action === 'block' ? 'Пользователь заблокирован, все его сессии завершены.' : 'Пользователь разблокирован.' });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'users.manage');
  const userId = Number(params.id);
  const target = get<{ id: number; display_name: string; email: string; role: string; admin_level: string | null }>(
    'SELECT id, display_name, email, role, admin_level FROM users WHERE id = ?', userId,
  );
  if (!target) throw notFound('Пользователь не найден.');
  if (target.id === admin.id) throw badRequest('Нельзя удалить собственный аккаунт через этот раздел — используйте настройки профиля.');
  if (target.role === 'admin' || target.admin_level) throw badRequest('Сотрудники лиги удаляются в разделе «Сотрудники».');
  deleteUserAccount(userId);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'user.delete', entityType: 'user', entityId: userId,
    summary: `Удалён пользователь «${target.display_name}» (${target.email})`,
    details: { userId, email: target.email, role: target.role }, ip: getIp(req),
  });
  return ok({ message: `Пользователь «${target.display_name}» удалён. Спортивная история обезличена.` });
});
