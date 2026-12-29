import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { getPlayerByUserId, getTeamById, updateTeamInfo } from '@/lib/teams';
import { saveUploadedImage } from '@/lib/uploads';
import { forbidden, notFound } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  enforceRateLimit(`team-logo:${user.id}:${getIp(req)}`, 20, 60 * 60 * 1000);
  const teamId = Number(params.id);
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  const player = getPlayerByUserId(user.id);
  const isCaptain = !!player && team.captainPlayerId === player.id;
  if (!isCaptain && !hasPermission(user, 'teams.manage')) throw forbidden('Загружать логотип может капитан команды или администратор.');
  const form = await req.formData();
  const url = await saveUploadedImage(form.get('file'), 'teams');
  updateTeamInfo(teamId, { logoUrl: url });
  return ok({ url, message: 'Логотип команды обновлён.' });
});
