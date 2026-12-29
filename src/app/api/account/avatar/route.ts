import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { saveUploadedImage } from '@/lib/uploads';
import { run } from '@/lib/db';
import { getPlayerByUserId } from '@/lib/teams';
import { nowIso } from '@/lib/utils';

export const POST = route(async (req) => {
  const user = assertUser(await getSessionUser());
  enforceRateLimit(`avatar:${user.id}:${getIp(req)}`, 20, 60 * 60 * 1000);
  const form = await req.formData();
  const file = form.get('file');
  const url = await saveUploadedImage(file, 'avatars');
  run('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?', url, nowIso(), user.id);
  const player = getPlayerByUserId(user.id);
  if (player) run('UPDATE players SET avatar_url = ? WHERE id = ?', url, player.id);
  return ok({ url, message: 'Фото профиля обновлено.' });
});
