import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import type { Permission } from '@/lib/permissions';
import { saveUploadedImage, type UploadPurpose } from '@/lib/uploads';
import { enforceRateLimit } from '@/lib/rate-limit';
import { ApiError } from '@/lib/errors';

const PURPOSE_PERM: Record<string, { purpose: UploadPurpose; perm: Permission }> = {
  news: { purpose: 'news', perm: 'news.manage' },
  sponsors: { purpose: 'sponsors', perm: 'sponsors.manage' },
  teams: { purpose: 'teams', perm: 'teams.manage' },
  avatars: { purpose: 'avatars', perm: 'teams.manage' },
  staff: { purpose: 'staff', perm: 'staff.manage' },
};

/** Загрузка изображений для админ-панели: проверка прав, типа (magic bytes) и размера. */
export const POST = route(async (req) => {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, 'Требуется вход.');
  enforceRateLimit(`admin-upload:${user.id}:${getIp(req)}`, 60, 60 * 60 * 1000);
  const form = await req.formData();
  const kind = String(form.get('purpose') ?? '');
  const cfg = PURPOSE_PERM[kind];
  if (!cfg) throw new ApiError(400, 'Неизвестное назначение загрузки.');
  assertPermission(user, cfg.perm);
  const url = await saveUploadedImage(form.get('file'), cfg.purpose);
  return ok({ url, message: 'Изображение загружено.' });
});
