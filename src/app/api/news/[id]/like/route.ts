import { route, ok, getIp } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { unauthorized, notFound } from '@/lib/errors';
import { get, run, withTx } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { nowIso } from '@/lib/utils';

/** Поставить/убрать лайк под новостью (только для авторизованных: гость, игрок, работник). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized('Войдите в аккаунт, чтобы ставить лайки.');
  enforceRateLimit(`like:${user.id}:${getIp(req)}`, 90, 5 * 60 * 1000);
  const newsId = Number(params.id);
  const post = get<{ id: number }>('SELECT id FROM news WHERE id = ? AND is_published = 1', newsId);
  if (!post) throw notFound('Новость не найдена.');
  const result = withTx(() => {
    const existing = get<{ news_id: number }>('SELECT news_id FROM news_likes WHERE news_id = ? AND user_id = ?', newsId, user.id);
    if (existing) {
      run('DELETE FROM news_likes WHERE news_id = ? AND user_id = ?', newsId, user.id);
    } else {
      run('INSERT INTO news_likes (news_id, user_id, created_at) VALUES (?, ?, ?)', newsId, user.id, nowIso());
    }
    const count = get<{ c: number }>('SELECT COUNT(*) AS c FROM news_likes WHERE news_id = ?', newsId)?.c ?? 0;
    return { liked: !existing, count };
  });
  return ok(result);
});
