import { route, ok } from '@/lib/api';
import { getSessionUser, assertStaff, generateAdminCode } from '@/lib/auth';

/** Сотрудник генерирует себе новый одноразовый код входа (старые отзываются). */
export const POST = route(async () => {
  const user = assertStaff(await getSessionUser());
  const code = generateAdminCode(user.id, user.id);
  return ok({ code, message: 'Новый одноразовый код создан. Он показывается один раз — сохраните его.' });
});
