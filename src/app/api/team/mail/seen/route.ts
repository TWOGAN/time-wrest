import { route, ok } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { unauthorized } from '@/lib/errors';
import { getActiveMembership, getPlayerByUserId } from '@/lib/teams';
import { markTeamMailSeen } from '@/lib/challenges';

/** Отметить командную почту прочитанной для текущего игрока (общий ящик команды). */
export const POST = route(async () => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Требуется вход в аккаунт.');
  const player = getPlayerByUserId(user.id);
  const membership = player ? getActiveMembership(player.id) : null;
  if (!player || !membership) return ok({ marked: false });
  markTeamMailSeen(membership.teamId, player.id);
  return ok({ marked: true });
});
