import { getSessionUser } from '@/lib/auth';
import { isStaff } from '@/lib/permissions';
import { get } from '@/lib/db';
import { HeaderClient, type HeaderUser } from './HeaderClient';

async function loadHeaderUser(): Promise<HeaderUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  let badgeCount = 0;
  let isCaptain = false;
  const player = get<{ id: number }>('SELECT id FROM players WHERE user_id = ?', user.id);
  if (player) {
    const invites = get<{ c: number }>(
      "SELECT COUNT(*) AS c FROM team_invites WHERE player_id = ? AND status = 'pending'", player.id,
    )?.c ?? 0;
    const capTeam = get<{ team_id: number }>(
      `SELECT tm.team_id FROM team_members tm JOIN teams t ON t.id = tm.team_id
       WHERE tm.player_id = ? AND tm.left_at IS NULL AND tm.is_captain = 1 AND t.status = 'active'`, player.id,
    );
    isCaptain = !!capTeam;
    const requests = capTeam
      ? get<{ c: number }>("SELECT COUNT(*) AS c FROM team_join_requests WHERE team_id = ? AND status = 'pending'", capTeam.team_id)?.c ?? 0
      : 0;
    badgeCount = invites + requests;
  }
  return {
    id: user.id,
    displayName: user.displayName,
    role: user.role,
    adminLevel: user.adminLevel,
    avatarUrl: user.avatarUrl,
    isStaff: isStaff(user),
    isCaptain,
    badgeCount,
  };
}

export async function Header() {
  const user = await loadHeaderUser();
  return <HeaderClient user={user} />;
}
