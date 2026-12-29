export type Permission =
  | 'news.manage'
  | 'matches.manage'
  | 'users.manage'
  | 'staff.manage'
  | 'sponsors.manage'
  | 'teams.manage'
  | 'modes.manage'
  | 'tournaments.manage'
  | 'rules.manage'
  | 'season.manage'
  | 'audit.view';

export const ALL_PERMISSIONS: Permission[] = [
  'news.manage',
  'matches.manage',
  'users.manage',
  'staff.manage',
  'sponsors.manage',
  'teams.manage',
  'modes.manage',
  'tournaments.manage',
  'rules.manage',
  'season.manage',
  'audit.view',
];

/**
 * Разделение прав (ТЗ 3.3, опционально):
 *  - superadmin — всё, включая досье коэффициентов, завершение сезона и управление суперадминами;
 *  - admin — матчи, новости, пользователи, работники (кроме суперадминов), спонсоры, команды, режимы, аудит;
 *  - moderator — только редактор новостей.
 */
export const LEVEL_PERMISSIONS: Record<string, Permission[]> = {
  superadmin: ALL_PERMISSIONS,
  admin: [
    'news.manage', 'matches.manage', 'users.manage', 'staff.manage', 'sponsors.manage',
    'teams.manage', 'modes.manage', 'tournaments.manage', 'audit.view',
  ],
  moderator: ['news.manage'],
};

export interface PermissionUser {
  role: string;
  adminLevel?: string | null;
}

export function isStaff(user: { role: string; adminLevel?: string | null } | null | undefined): boolean {
  return !!user && user.role === 'admin' && !!user.adminLevel && user.adminLevel in LEVEL_PERMISSIONS;
}

export function hasPermission(user: PermissionUser | null | undefined, perm: Permission): boolean {
  if (!user || user.role !== 'admin' || !user.adminLevel) return false;
  return (LEVEL_PERMISSIONS[user.adminLevel] ?? []).includes(perm);
}

export function permissionsFor(user: { role: string; adminLevel?: string | null } | null | undefined): Permission[] {
  if (!user || user.role !== 'admin' || !user.adminLevel) return [];
  return LEVEL_PERMISSIONS[user.adminLevel] ?? [];
}

/** Разделы админ-панели (для навигации). */
export const ADMIN_NAV: Array<{ href: string; label: string; perm: Permission; icon: string }> = [
  { href: '/admin', label: 'Обзор', perm: 'news.manage', icon: 'LayoutDashboard' },
  { href: '/admin/matches', label: 'Матчи и статистика', perm: 'matches.manage', icon: 'Swords' },
  { href: '/admin/news', label: 'Новости', perm: 'news.manage', icon: 'Newspaper' },
  { href: '/admin/teams', label: 'Команды', perm: 'teams.manage', icon: 'Shield' },
  { href: '/admin/players', label: 'Игроки', perm: 'teams.manage', icon: 'Users' },
  { href: '/admin/users', label: 'Пользователи', perm: 'users.manage', icon: 'UserCog' },
  { href: '/admin/staff', label: 'Сотрудники', perm: 'staff.manage', icon: 'KeyRound' },
  { href: '/admin/modes', label: 'Режимы и турниры', perm: 'modes.manage', icon: 'Trophy' },
  { href: '/admin/sponsors', label: 'Спонсоры', perm: 'sponsors.manage', icon: 'Handshake' },
  { href: '/admin/rules', label: 'Досье и правила', perm: 'audit.view', icon: 'SlidersHorizontal' },
  { href: '/admin/seasons', label: 'Сезоны и архив', perm: 'season.manage', icon: 'CalendarRange' },
  { href: '/admin/audit', label: 'Журнал действий', perm: 'audit.view', icon: 'ScrollText' },
];
