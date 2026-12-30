import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { getModesPageData } from '@/lib/data';
import { getPlayerByUserId, getActiveMembership, getTeamById } from '@/lib/teams';
import { get } from '@/lib/db';
import { ModesClient } from '@/components/ModesClient';

export const metadata: Metadata = {
  title: 'Игровые режимы',
  description: 'Игровые режимы футбольной лиги «TIME WREST»: «Игра», «Рейтинговый» и «Турнир».',
};

export default async function ModesPage() {
  const user = await getSessionUser();
  let viewer: { userId: number; playerId: number | null; teamId: number | null; isCaptain: boolean; teamName: string | null; rosterCount: number } | null = null;
  if (user) {
    const player = getPlayerByUserId(user.id);
    const membership = player ? getActiveMembership(player.id) : null;
    const team = membership ? getTeamById(membership.teamId) : null;
    const activeTeam = team && team.status === 'active' ? team : null;
    const rosterCount = activeTeam
      ? get<{ c: number }>('SELECT COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL', activeTeam.id)?.c ?? 0
      : 0;
    viewer = {
      userId: user.id,
      playerId: player?.id ?? null,
      teamId: activeTeam?.id ?? null,
      isCaptain: !!(activeTeam && player && activeTeam.captainPlayerId === player.id),
      teamName: activeTeam?.name ?? null,
      rosterCount,
    };
  }
  const data = getModesPageData(viewer ? { userId: viewer.userId, playerId: viewer.playerId, teamId: viewer.teamId, isCaptain: viewer.isCaptain } : null);
  const clientViewer = {
    authenticated: !!viewer,
    hasPlayer: !!viewer?.playerId,
    teamId: viewer?.teamId ?? null,
    teamName: viewer?.teamName ?? null,
    rosterCount: viewer?.rosterCount ?? 0,
    isCaptain: viewer?.isCaptain ?? false,
  };

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Режимы</span></div>
          <h1 className="page-head__title">Игровые <span className="text-burgundy">режимы</span></h1>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <ModesClient data={data} viewer={clientViewer} />
        </div>
      </section>
    </>
  );
}
