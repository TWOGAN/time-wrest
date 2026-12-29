import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { ADMIN_NAV, permissionsFor, isStaff } from '@/lib/permissions';
import { ADMIN_LEVEL_LABELS } from '@/lib/format';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata: Metadata = {
  title: { default: 'Админ-панель', template: '%s — Админ-панель · ТАЙМ ВРЕСТ' },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?role=staff&next=/admin');
  if (!isStaff(user)) redirect('/');
  const perms = permissionsFor(user);
  const nav = ADMIN_NAV.filter((n) => perms.includes(n.perm)).map(({ href, label, icon }) => ({ href, label, icon }));
  const level = user.adminLevel ?? 'admin';
  return (
    <AdminShell
      user={{ displayName: user.displayName, adminLevel: level, adminLevelLabel: ADMIN_LEVEL_LABELS[level] ?? level, avatarUrl: user.avatarUrl }}
      nav={nav}
    >
      {children}
    </AdminShell>
  );
}
