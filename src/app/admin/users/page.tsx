import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { UsersAdmin, type AdminUserRow } from '@/components/admin/UsersAdmin';

export const metadata = { title: 'Пользователи' };

export default async function AdminUsersPage() {
  const admin = await guardAdminPage('users.manage');
  const rows = all<{
    id: number; display_name: string; email: string; login: string | null; role: string; admin_level: string | null;
    is_blocked: number; created_at: string; team_name: string | null; player_id: number | null;
  }>(
    `SELECT u.id, u.display_name, u.email, u.login, u.role, u.admin_level, u.is_blocked, u.created_at,
            p.id AS player_id, t.name AS team_name
     FROM users u
     LEFT JOIN players p ON p.user_id = u.id
     LEFT JOIN team_members tm ON tm.player_id = p.id AND tm.left_at IS NULL
     LEFT JOIN teams t ON t.id = tm.team_id
     ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'player' THEN 1 ELSE 2 END, u.id DESC`,
  );
  const data: AdminUserRow[] = rows.map((r) => ({
    id: r.id, displayName: r.display_name, email: r.email, login: r.login, role: r.role, adminLevel: r.admin_level,
    isBlocked: !!r.is_blocked, createdAt: r.created_at, teamName: r.team_name, playerId: r.player_id, hasPlayer: r.player_id != null,
  }));
  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Доступы</div>
          <h1 className="admin-title">Пользователи</h1>
          <div className="admin-sub">Добавление, блокировка и удаление пользователей. Удаление обезличивает спортивную историю и не разрушает статистику матчей.</div>
        </div>
      </div>
      <UsersAdmin rows={data} selfId={admin.id} />
    </>
  );
}
