import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { all, get } from '@/lib/db';
import { ensureCurrentSeason, getActivePlayerStandings, getActiveTeamStandings } from '@/lib/season';
import { getActiveMembership, getPlayerByUserId, getTeamById } from '@/lib/teams';
import { getActiveSponsors } from '@/lib/sponsors';
import { hasPermission, isStaff } from '@/lib/permissions';
import { ADMIN_LEVEL_LABELS, ROLE_LABELS } from '@/lib/format';
import { firstParam, type SearchParams } from '@/lib/api';
import type { AccountData, AccountPlayer, AccountTeam, MyRequest, PendingInvite, PendingRequest, RosterMember, TeamOption } from '@/lib/account-types';
import type { TeamMailItem } from '@/lib/challenge-types';
import { listTeamMessages, unreadTeamMailCount } from '@/lib/challenges';
import { AccountClient } from '@/components/account/AccountClient';

export const metadata: Metadata = {
  title: 'Личный кабинет',
  description: 'Личный кабинет участника футбольной лиги «TIME WREST»: статистика, команда, настройки профиля.',
  robots: { index: false, follow: false },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account');
  const sp = await searchParams;
  const initialTab = firstParam(sp.tab, 'overview');
  const season = ensureCurrentSeason();

  const playerRow = getPlayerByUserId(user.id);
  const player: AccountPlayer | null = playerRow
    ? {
      id: playerRow.id, name: playerRow.displayName, position: playerRow.position, number: playerRow.number,
      bio: playerRow.bio, avatarUrl: playerRow.avatarUrl ?? user.avatarUrl,
    }
    : null;

  const membership = player ? getActiveMembership(player.id) : null;
  const teamRow = membership ? getTeamById(membership.teamId) : null;
  const activeTeam = teamRow && teamRow.status === 'active' ? teamRow : null;

  let team: AccountTeam | null = null;
  let roster: RosterMember[] = [];
  let pendingRequests: PendingRequest[] = [];
  let myInvites: PendingInvite[] = [];
  let myRequests: MyRequest[] = [];
  let teams: TeamOption[] = [];
  let teamMail: TeamMailItem[] = [];
  let teamMailUnread = 0;
  const sponsorsMap = new Map<number, AccountData['sponsors'][number]>();

  const seasonName = season.name;
  const playerStandings = getActivePlayerStandings(season.id);
  const myRatingRow = player ? playerStandings.find((p) => p.playerId === player.id) : null;

  for (const s of getActiveSponsors({ playerId: player?.id })) {
    sponsorsMap.set(s.id, { id: s.id, name: s.name, kind: s.kind, entityType: s.entityType, entityName: s.entityName, logoUrl: s.logoUrl, endsAt: s.endsAt });
  }

  if (player) {
    if (activeTeam) {
      const teamStandings = getActiveTeamStandings(season.id);
      const tr = teamStandings.find((t) => t.teamId === activeTeam.id);
      const rosterRows = all<{
        player_id: number; display_name: string; position: string; number: number | null; avatar_url: string | null;
        roster_role: string; is_captain: number; joined_at: string; points: number | null; goals: number | null; assists: number | null; matches: number | null;
      }>(
        `SELECT tm.player_id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
                tm.roster_role, tm.is_captain, tm.joined_at, pr.points, pr.goals, pr.assists, pr.matches
         FROM team_members tm JOIN players p ON p.id = tm.player_id LEFT JOIN users u ON u.id = p.user_id
         LEFT JOIN player_ratings pr ON pr.player_id = tm.player_id AND pr.season_id = ?
         WHERE tm.team_id = ? AND tm.left_at IS NULL
         ORDER BY tm.is_captain DESC, tm.roster_role ASC, p.position, p.display_name`,
        season.id, activeTeam.id,
      );
      roster = rosterRows.map((r) => ({
        playerId: r.player_id, name: r.display_name, position: r.position, number: r.number, avatarUrl: r.avatar_url,
        rosterRole: r.roster_role as 'starter' | 'sub', isCaptain: !!r.is_captain, points: r.points ?? 0, goals: r.goals ?? 0,
        assists: r.assists ?? 0, matches: r.matches ?? 0, joinedAt: r.joined_at,
      }));
      const isCaptain = activeTeam.captainPlayerId === player.id;
      team = {
        id: activeTeam.id, name: activeTeam.name, city: activeTeam.city, description: activeTeam.description,
        logoUrl: activeTeam.logoUrl, isCaptain, rosterCount: roster.length,
        points: tr?.points ?? 0, rank: tr?.rank ?? null,
      };
      // Командная почта — общий ящик для всех игроков команды
      teamMail = listTeamMessages(activeTeam.id, { viewerIsCaptain: isCaptain });
      teamMailUnread = player ? unreadTeamMailCount(activeTeam.id, player.id) : 0;
      for (const s of getActiveSponsors({ teamId: activeTeam.id })) {
        sponsorsMap.set(s.id, { id: s.id, name: s.name, kind: s.kind, entityType: s.entityType, entityName: s.entityName, logoUrl: s.logoUrl, endsAt: s.endsAt });
      }
      if (isCaptain) {
        pendingRequests = all<{
          id: number; player_id: number; display_name: string; position: string; number: number | null; avatar_url: string | null;
          message: string | null; created_at: string;
        }>(
          `SELECT r.id, r.player_id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url, r.message, r.created_at
           FROM team_join_requests r JOIN players p ON p.id = r.player_id LEFT JOIN users u ON u.id = p.user_id
           WHERE r.team_id = ? AND r.status = 'pending' ORDER BY r.created_at ASC`,
          activeTeam.id,
        ).map((r) => ({
          id: r.id, playerId: r.player_id, name: r.display_name, position: r.position, number: r.number,
          avatarUrl: r.avatar_url, message: r.message, createdAt: r.created_at,
        }));
      }
    } else {
      myInvites = all<{ id: number; team_id: number; name: string; logo_url: string | null; city: string | null; created_at: string }>(
        `SELECT i.id, i.team_id, t.name, t.logo_url, t.city, i.created_at
         FROM team_invites i JOIN teams t ON t.id = i.team_id
         WHERE i.player_id = ? AND i.status = 'pending' AND t.status = 'active' ORDER BY i.created_at DESC`,
        player.id,
      ).map((r) => ({ id: r.id, teamId: r.team_id, teamName: r.name, teamLogo: r.logo_url, city: r.city, createdAt: r.created_at }));

      myRequests = all<{ id: number; team_id: number; name: string; logo_url: string | null; status: string; message: string | null; created_at: string; decided_at: string | null }>(
        `SELECT r.id, r.team_id, t.name, t.logo_url, r.status, r.message, r.created_at, r.decided_at
         FROM team_join_requests r JOIN teams t ON t.id = r.team_id
         WHERE r.player_id = ? ORDER BY r.created_at DESC LIMIT 10`,
        player.id,
      ).map((r) => ({ id: r.id, teamId: r.team_id, teamName: r.name, teamLogo: r.logo_url, status: r.status, message: r.message, createdAt: r.created_at, decidedAt: r.decided_at }));

      teams = all<{ id: number; name: string; city: string | null; logo_url: string | null; roster_count: number; captain_name: string | null; description: string | null }>(
        `SELECT t.id, t.name, t.city, t.logo_url, t.description,
                (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS roster_count,
                (SELECT p.display_name FROM players p WHERE p.id = t.captain_player_id) AS captain_name
         FROM teams t WHERE t.status = 'active' ORDER BY roster_count DESC, t.name ASC`,
      ).map((t) => ({ id: t.id, name: t.name, city: t.city, logoUrl: t.logo_url, rosterCount: t.roster_count, captainName: t.captain_name, description: t.description }));
    }
  }

  const trophies = player
    ? all<{ id: number; title: string; kind: string; awarded_at: string }>('SELECT id, title, kind, awarded_at FROM trophies WHERE player_id = ? ORDER BY awarded_at DESC, id DESC LIMIT 30', player.id)
      .map((t) => ({ id: t.id, title: t.title, kind: t.kind, awardedAt: t.awarded_at }))
    : [];

  let staff: AccountData['staff'] = null;
  if (isStaff(user)) {
    const code = get<{ created_at: string; used_at: string | null; revoked_at: string | null }>(
      'SELECT created_at, used_at, revoked_at FROM admin_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1', user.id,
    );
    staff = {
      codeActive: !!code && !code.used_at && !code.revoked_at,
      codeCreatedAt: code?.created_at ?? null,
      codeUsedAt: code?.used_at ?? null,
    };
  }

  const data: AccountData = {
    user: {
      id: user.id, displayName: user.displayName, email: user.email, login: user.login, role: user.role,
      adminLevel: user.adminLevel, adminLevelLabel: user.adminLevel ? (ADMIN_LEVEL_LABELS[user.adminLevel] ?? user.adminLevel) : null,
      avatarUrl: user.avatarUrl, birthDate: user.birthDate, parentalConsent: user.parentalConsent, createdAt: user.createdAt,
      isStaff: isStaff(user), canManageStaff: hasPermission(user, 'staff.manage'),
    },
    player, team, roster, pendingRequests, myInvites, myRequests, teams,
    rating: myRatingRow
      ? { points: myRatingRow.points, rank: myRatingRow.rank, totalPlayers: playerStandings.length, matches: myRatingRow.matches, goals: myRatingRow.goals, assists: myRatingRow.assists, mvp: myRatingRow.mvp, cleanSheets: myRatingRow.cleanSheets, trophies: myRatingRow.trophies }
      : player ? { points: 0, rank: null, totalPlayers: playerStandings.length, matches: 0, goals: 0, assists: 0, mvp: 0, cleanSheets: 0, trophies: 0 } : null,
    trophies,
    sponsors: [...sponsorsMap.values()],
    staff,
    seasonName,
    teamMail,
    teamMailUnread,
  };

  const safeTab: 'overview' | 'team' | 'mail' | 'settings' = initialTab === 'team' || initialTab === 'mail' || initialTab === 'settings' ? initialTab : 'overview';
  void ROLE_LABELS;

  return (
    <>
      <section className="page-head" style={{ paddingBottom: 22 }}>
        <div className="container">
          <div className="eyebrow">Личный кабинет</div>
          <h1 className="page-head__title" style={{ fontSize: 'clamp(2rem, 5vw, 3.4rem)' }}>Аккаунт</h1>
          <p className="page-head__sub">Ваши данные, команда и настройки — всё в одном месте. Сезон: {seasonName}.</p>
        </div>
      </section>
      <section className="section section--tight">
        <div className="container">
          <AccountClient data={data} initialTab={safeTab} />
        </div>
      </section>
    </>
  );
}
