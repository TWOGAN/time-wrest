import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { getCurrentSeason } from '@/lib/season';
import { PlayersAdmin, type AdminPlayerRow } from '@/components/admin/PlayersAdmin';

export const metadata = { title: 'Игроки' };

export default async function AdminPlayersPage() {
  await guardAdminPage('teams.manage');
  const season = getCurrentSeason();
  const rows = all<{
    id: number; display_name: string; position: string; number: number | null; bio: string | null; avatar_url: string | null;
    team_id: number | null; team_name: string | null; is_captain: number | null; points: number | null; goals: number | null; assists: number | null; matches: number | null;
  }>(
    `SELECT p.id, p.display_name, p.position, p.number, p.bio, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
            tm.team_id, t.name AS team_name, tm.is_captain, pr.points, pr.goals, pr.assists, pr.matches
     FROM players p LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN team_members tm ON tm.player_id = p.id AND tm.left_at IS NULL
     LEFT JOIN teams t ON t.id = tm.team_id
     LEFT JOIN player_ratings pr ON pr.player_id = p.id AND pr.season_id = ?
     WHERE p.user_id IS NOT NULL
     ORDER BY COALESCE(pr.points, -1) DESC, p.display_name`,
    season?.id ?? 0,
  );
  const data: AdminPlayerRow[] = rows.map((r) => ({
    id: r.id, name: r.display_name, position: r.position, number: r.number, bio: r.bio, avatarUrl: r.avatar_url,
    teamId: r.team_id, teamName: r.team_name, isCaptain: !!r.is_captain, points: r.points ?? 0, goals: r.goals ?? 0,
    assists: r.assists ?? 0, matches: r.matches ?? 0,
  }));
  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Участники</div>
          <h1 className="admin-title">Игроки</h1>
          <div className="admin-sub">Карточки игроков: имя, позиция, номер, описание. Голы, ассисты и очки начисляются автоматически из матчей.</div>
        </div>
      </div>
      <div className="admin-card"><PlayersAdmin rows={data} /></div>
    </>
  );
}
