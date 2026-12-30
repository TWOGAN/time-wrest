import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import {
  deleteLeagueApplication,
  getLeagueApplication,
  updateLeagueApplication,
} from '@/lib/league-applications';
import { LEAGUE_APPLICATION_STATUS_LABELS } from '@/lib/league-applications-shared';
import { logAudit } from '@/lib/audit';
import { badRequest, notFound } from '@/lib/errors';

const patchSchema = z.object({
  status: z.enum(['new', 'in_progress', 'accepted', 'rejected']).optional(),
  adminNote: z.string().trim().max(1000, 'Заметка — до 1000 символов').optional().nullable(),
});

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Некорректный номер заявки.');
  return id;
}

/** Обновление статуса и/или заметки администратора по заявке в лигу. */
export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'applications.manage');
  const { id: rawId } = await params;
  const id = parseId(rawId);
  const before = getLeagueApplication(id);
  if (!before) throw notFound('Заявка не найдена.');

  const body = await parseBody(req, patchSchema);
  if (body.status === undefined && body.adminNote === undefined) {
    throw badRequest('Нет изменений для сохранения.');
  }

  const updated = updateLeagueApplication(id, { status: body.status, adminNote: body.adminNote }, admin.id);
  if (!updated) throw notFound('Заявка не найдена.');

  if (body.status !== undefined && body.status !== before.status) {
    logAudit({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'league_application.status',
      entityType: 'league_application',
      entityId: id,
      summary: `Заявка в лигу №${id} (${before.name}): статус «${LEAGUE_APPLICATION_STATUS_LABELS[before.status]}» → «${LEAGUE_APPLICATION_STATUS_LABELS[updated.status]}»`,
      details: { from: before.status, to: updated.status, adminNote: updated.adminNote },
      ip: getIp(req),
    });
  } else if (body.adminNote !== undefined && (body.adminNote ?? '') !== (before.adminNote ?? '')) {
    logAudit({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'league_application.note',
      entityType: 'league_application',
      entityId: id,
      summary: `Заявка в лигу №${id} (${before.name}): обновлена заметка администратора`,
      details: { before: before.adminNote, after: updated.adminNote },
      ip: getIp(req),
    });
  }

  return ok({ message: `Заявка №${id} обновлена.`, application: updated });
});

/** Удаление заявки. */
export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'applications.manage');
  const { id: rawId } = await params;
  const id = parseId(rawId);
  const before = getLeagueApplication(id);
  if (!before) throw notFound('Заявка не найдена.');

  deleteLeagueApplication(id);
  logAudit({
    adminId: admin.id,
    adminName: admin.displayName,
    action: 'league_application.delete',
    entityType: 'league_application',
    entityId: id,
    summary: `Удалена заявка в лигу №${id} (${before.name})`,
    details: { id, name: before.name, contact: before.contact, status: before.status },
    ip: getIp(req),
  });

  return ok({ message: `Заявка №${id} удалена.` });
});
