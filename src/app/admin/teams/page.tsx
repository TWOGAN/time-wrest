import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { TeamsAdmin, type AdminTeamRow } from '@/components/admin/TeamsAdmin';

export const metadata = { title: 'Команды' };

export default async function AdminTeamsPage() {
  await guardAdminPage('teams.manage');
  const rows = all<{
    id: number; name: string; city: string | null; description: string | null; logo_url: string | null; status: string;
    captain_name: string | null; roster_count: number; points: number | null;
  }>(
    `SELECT t.id, t.name, t.city, t.description, t.logo_url, t.status,
            (SELECT p.display_name FROM players p WHERE p.id = t.captain_player_id) AS captain_name,
            (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS roster_count,
            (SELECT tr.points FROM team_ratings tr JOIN seasons s ON s.id = tr.season_id WHERE tr.team_id = t.id AND s.status = 'active' LIMIT 1) AS points
     FROM teams t ORDER BY CASE t.status WHEN 'active' THEN 0 ELSE 1 END, t.name`,
  );
  const sorted = [...rows].sort((a, b) => (b.points ?? -1) - (a.points ?? -1));
  const data: AdminTeamRow[] = sorted.map((r, i) => ({
    id: r.id, name: r.name, city: r.city, description: r.description, logoUrl: r.logo_url, status: r.status,
    captainName: r.captain_name, rosterCount: r.roster_count, points: r.points ?? 0,
    rank: r.points != null && r.status === 'active' ? sorted.filter((x) => x.points != null && x.status === 'active').findIndex((x) => x.id === r.id) + 1 : null,
  }));

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Участники</div>
          <h1 className="admin-title">Команды</h1>
          <div className="admin-sub">Редактируйте название, город, описание и логотип. Расформирование исключает игроков и отменяет записи в режимы, но сохраняет историю матчей.</div>
        </div>
      </div>
      <div className="admin-card"><TeamsAdmin rows={data} /></div>
    </>
  );
}
