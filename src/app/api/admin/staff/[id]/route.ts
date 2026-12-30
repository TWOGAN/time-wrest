import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get } from '@/lib/db';
import { deleteUserAccount, regenerateStaffCode } from '@/lib/users';
import { logAudit } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';

const patchSchema = z.object({ action: z.literal('new-code') });

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'staff.manage');
  const staffId = Number(params.id);
  const target = get<{ id: number; display_name: string; role: string }>(
    'SELECT id, display_name, role FROM users WHERE id = ?', staffId,
  );
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  await parseBody(req, patchSchema);
  const code = regenerateStaffCode(staffId, admin.id);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'staff.new_code', entityType: 'user', entityId: staffId,
    summary: `Сгенерирован новый одноразовый код для сотрудника «${target.display_name}»`, ip: getIp(req),
  });
  return ok({ code, message: `Новый код для «${target.display_name}» создан. Он показывается один раз; предыдущие коды отозваны.` });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'staff.manage');
  const staffId = Number(params.id);
  const target = get<{ id: number; display_name: string; role: string }>(
    'SELECT id, display_name, role FROM users WHERE id = ?', staffId,
  );
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  if (target.id === admin.id) throw badRequest('Нельзя удалить собственный аккаунт здесь — используйте настройки профиля.');
  deleteUserAccount(staffId);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'staff.delete', entityType: 'user', entityId: staffId,
    summary: `Удалён сотрудник «${target.display_name}»`, ip: getIp(req),
  });
  return ok({ message: `Сотрудник «${target.display_name}» удалён.` });
});
