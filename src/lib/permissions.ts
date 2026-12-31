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
  | 'applications.manage'
  | 'integrations.manage'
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
  'applications.manage',
  'integrations.manage',
  'audit.view',
];

/**
 * Единый уровень доступа: любой сотрудник (роль admin) — администратор с полным набором прав.
 * Ключи superadmin / moderator оставлены только для совместимости со старыми записями в БД.
 * Топы рейтинга считаются автоматически из статистики матчей и вручную не редактируются.
 */
export const LEVEL_PERMISSIONS: Record<string, Permission[]> = {
  superadmin: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  moderator: ALL_PERMISSIONS,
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
  { href: '/admin/applications', label: 'Заявки в лигу', perm: 'applications.manage', icon: 'Inbox' },
  { href: '/admin/staff', label: 'Сотрудники', perm: 'staff.manage', icon: 'KeyRound' },
  { href: '/admin/modes', label: 'Режимы и турниры', perm: 'modes.manage', icon: 'Trophy' },
  { href: '/admin/sponsors', label: 'Спонсоры', perm: 'sponsors.manage', icon: 'Handshake' },
  { href: '/admin/rules', label: 'Досье и правила', perm: 'audit.view', icon: 'SlidersHorizontal' },
  { href: '/admin/integrations', label: 'Интеграции', perm: 'integrations.manage', icon: 'Plug' },
  { href: '/admin/seasons', label: 'Сезоны и архив', perm: 'season.manage', icon: 'CalendarRange' },
  { href: '/admin/audit', label: 'Журнал действий', perm: 'audit.view', icon: 'ScrollText' },
];
