import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { getModesPageData } from '@/lib/data';
import { getPlayerByUserId, getActiveMembership, getTeamById } from '@/lib/teams';
import { get } from '@/lib/db';
import { ModesClient } from '@/components/ModesClient';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Игровые режимы',
  description: 'Три режима футбольной лиги «ТАЙМ ВРЕСТ»: «Игра» 6×6, «Рейтинговый» с переносом очков и ежемесячный «Турнир» на выбывание. Расписание, слоты, запись команд.',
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
          <div className="eyebrow">Игровые режимы</div>
          <h1 className="page-head__title">Выбери свою <span className="text-burgundy">борьбу</span></h1>
          <p className="page-head__sub">
            «Игра», «Рейтинговый» и «Турнир» — три формата с разной ценой ошибки. Капитан выбирает режим и записывает команду,
            в составе которой не менее 6 игроков. Слоты ограничены — следите за дедлайнами.
          </p>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <ModesClient
            data={data}
            viewer={clientViewer}
            seasonName={`${data.season.name} · ${formatDate(data.season.startsAt)} — ${formatDate(data.season.endsAt)}`}
            seasonEndsAt={data.season.endsAt}
          />
        </div>
      </section>
    </>
  );
}
