import { redirect } from 'next/navigation';
import { getSessionUser, type SessionUser } from './auth';
import { hasPermission, isStaff, type Permission } from './permissions';

/** Проверка доступа к странице админ-панели (на сервере, до рендера). */
export async function guardAdminPage(perm: Permission | null = null): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || !isStaff(user)) redirect('/login?role=staff&next=/admin');
  if (perm && !hasPermission(user, perm)) redirect('/admin?denied=1');
  return user;
}
