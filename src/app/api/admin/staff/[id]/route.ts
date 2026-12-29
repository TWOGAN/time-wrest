import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get } from '@/lib/db';
import { deleteUserAccount, regenerateStaffCode, updateStaffLevel } from '@/lib/users';
import { logAudit } from '@/lib/audit';
import { badRequest, forbidden, notFound } from '@/lib/errors';

const patchSchema = z.union([
  z.object({ action: z.literal('new-code') }),
  z.object({ adminLevel: z.enum(['superadmin', 'admin', 'moderator']) }),
]);

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'staff.manage');
  const staffId = Number(params.id);
  const target = get<{ id: number; display_name: string; role: string; admin_level: string | null }>(
    'SELECT id, display_name, role, admin_level FROM users WHERE id = ?', staffId,
  );
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  const b = await parseBody(req, patchSchema);
  if ('action' in b) {
    const code = regenerateStaffCode(staffId, { id: admin.id, adminLevel: admin.adminLevel });
    logAudit({
      adminId: admin.id, adminName: admin.displayName, action: 'staff.new_code', entityType: 'user', entityId: staffId,
      summary: `Сгенерирован новый одноразовый код для сотрудника «${target.display_name}»`, ip: getIp(req),
    });
    return ok({ code, message: `Новый код для «${target.display_name}» создан. Он показывается один раз; предыдущие коды отозваны.` });
  }
  updateStaffLevel(staffId, b.adminLevel, { id: admin.id, adminLevel: admin.adminLevel });
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'staff.level', entityType: 'user', entityId: staffId,
    summary: `Изменён уровень доступа сотрудника «${target.display_name}»: ${target.admin_level} → ${b.adminLevel}`,
    details: { before: target.admin_level, after: b.adminLevel }, ip: getIp(req),
  });
  return ok({ message: 'Уровень доступа обновлён.' });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'staff.manage');
  const staffId = Number(params.id);
  const target = get<{ id: number; display_name: string; role: string; admin_level: string | null }>(
    'SELECT id, display_name, role, admin_level FROM users WHERE id = ?', staffId,
  );
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  if (target.id === admin.id) throw badRequest('Нельзя удалить собственный аккаунт здесь — используйте настройки профиля.');
  if (target.admin_level === 'superadmin' && admin.adminLevel !== 'superadmin') throw forbidden('Удалять суперадминов может только суперадмин.');
  deleteUserAccount(staffId);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'staff.delete', entityType: 'user', entityId: staffId,
    summary: `Удалён сотрудник «${target.display_name}» (${target.admin_level})`, ip: getIp(req),
  });
  return ok({ message: `Сотрудник «${target.display_name}» удалён.` });
});
