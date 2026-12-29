import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import {
  adminRemoveMember, excludeMember, getPlayerByUserId, getTeamById, setMemberRole,
} from '@/lib/teams';
import { forbidden, notFound } from '@/lib/errors';

const patchSchema = z.object({ rosterRole: z.enum(['starter', 'sub']) });

export const PATCH = route<{ id: string; playerId: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, patchSchema);
  setMemberRole(user.id, Number(params.id), Number(params.playerId), body.rosterRole);
  return ok({ message: body.rosterRole === 'starter' ? 'Игрок переведён в основу.' : 'Игрок переведён в запасные.' });
});

export const DELETE = route<{ id: string; playerId: string }>(async (_req, { params }) => {
  const user = assertUser(await getSessionUser());
  const teamId = Number(params.id);
  const playerId = Number(params.playerId);
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  const actorPlayer = getPlayerByUserId(user.id);
  if (actorPlayer && team.captainPlayerId === actorPlayer.id) {
    excludeMember(user.id, teamId, playerId);
    return ok({ message: 'Игрок исключён из команды.' });
  }
  if (hasPermission(user, 'teams.manage')) {
    adminRemoveMember(teamId, playerId);
    return ok({ message: 'Игрок исключён из команды администратором.' });
  }
  throw forbidden('Исключать игроков может только капитан команды или администратор.');
});
