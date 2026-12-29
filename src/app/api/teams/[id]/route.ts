import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { disbandTeamByCaptain, getPlayerByUserId, getTeamById, updateTeamInfo, adminDisbandTeam } from '@/lib/teams';
import { forbidden, notFound } from '@/lib/errors';
import { safeHttpUrl } from '@/lib/format';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  city: z.string().trim().max(60).nullable().optional(),
  description: z.string().trim().max(600).nullable().optional(),
  logoUrl: z.string().max(500).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  const teamId = Number(params.id);
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  const player = getPlayerByUserId(user.id);
  const isCaptain = !!player && team.captainPlayerId === player.id;
  const isAdmin = hasPermission(user, 'teams.manage');
  if (!isCaptain && !isAdmin) throw forbidden('Редактировать команду может только капитан или администратор.');
  const body = await parseBody(req, patchSchema);
  const patch: Parameters<typeof updateTeamInfo>[1] = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.city !== undefined) patch.city = body.city;
  if (body.description !== undefined) patch.description = body.description;
  if (body.logoUrl !== undefined) patch.logoUrl = body.logoUrl ? safeHttpUrl(body.logoUrl) : null;
  updateTeamInfo(teamId, patch);
  return ok({ message: 'Данные команды сохранены.' });
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = assertUser(await getSessionUser());
  const teamId = Number(params.id);
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  if (hasPermission(user, 'teams.manage')) {
    adminDisbandTeam(teamId);
    return ok({ message: 'Команда расформирована администратором.' });
  }
  disbandTeamByCaptain(user.id, teamId);
  return ok({ message: 'Команда расформирована.' });
});
