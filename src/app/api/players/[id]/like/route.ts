import { route, ok, getIp } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { unauthorized, notFound } from '@/lib/errors';
import { get, run, withTx } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { nowIso } from '@/lib/utils';

/** Поставить/убрать лайк на профиле футболиста (только для авторизованных: гость, игрок, работник). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Войдите в аккаунт, чтобы ставить лайки.');
  enforceRateLimit(`player-like:${user.id}:${getIp(req)}`, 120, 5 * 60 * 1000);
  const playerId = Number(params.id);
  const player = Number.isInteger(playerId) && playerId > 0
    ? get<{ id: number }>('SELECT id FROM players WHERE id = ?', playerId)
    : undefined;
  if (!player) throw notFound('Игрок не найден.');
  const result = withTx(() => {
    const existing = get<{ player_id: number }>('SELECT player_id FROM player_likes WHERE player_id = ? AND user_id = ?', playerId, user.id);
    if (existing) {
      run('DELETE FROM player_likes WHERE player_id = ? AND user_id = ?', playerId, user.id);
    } else {
      run('INSERT INTO player_likes (player_id, user_id, created_at) VALUES (?, ?, ?)', playerId, user.id, nowIso());
    }
    const count = get<{ c: number }>('SELECT COUNT(*) AS c FROM player_likes WHERE player_id = ?', playerId)?.c ?? 0;
    return { liked: !existing, count };
  });
  return ok(result);
});
