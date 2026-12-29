import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { adminDisbandTeam, getTeamById, updateTeamInfo } from '@/lib/teams';
import { logAudit } from '@/lib/audit';
import { notFound } from '@/lib/errors';
import { safeHttpUrl } from '@/lib/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Название — от 2 до 40 символов').max(40).optional(),
  city: z.string().trim().max(60).nullable().optional(),
  description: z.string().trim().max(600).nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'teams.manage');
  const teamId = Number(params.id);
  const before = getTeamById(teamId);
  if (!before) throw notFound('Команда не найдена.');
  const b = await parseBody(req, schema);
  const patch: Parameters<typeof updateTeamInfo>[1] = {};
  if (b.name !== undefined) patch.name = b.name;
  if (b.city !== undefined) patch.city = b.city;
  if (b.description !== undefined) patch.description = b.description;
  if (b.logoUrl !== undefined) patch.logoUrl = b.logoUrl ? safeHttpUrl(b.logoUrl) : null;
  updateTeamInfo(teamId, patch);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'team.update', entityType: 'team', entityId: teamId,
    summary: `Изменены данные команды «${before.name}»`, details: { before, patch }, ip: getIp(req),
  });
  return ok({ message: 'Команда сохранена.' });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'teams.manage');
  const teamId = Number(params.id);
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  adminDisbandTeam(teamId);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'team.disband', entityType: 'team', entityId: teamId,
    summary: `Команда «${team.name}» расформирована администратором`, details: { teamId, name: team.name }, ip: getIp(req),
  });
  return ok({ message: 'Команда расформирована.' });
});
