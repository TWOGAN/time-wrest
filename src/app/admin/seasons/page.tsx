import { guardAdminPage } from '@/lib/admin-guard';
import { getCurrentSeason, getUpcomingSeason, getArchiveList } from '@/lib/season';
import { getRecalcInfo } from '@/lib/ratings';
import { SeasonsAdmin } from '@/components/admin/SeasonsAdmin';

export const metadata = { title: 'Сезоны и архив' };

export default async function AdminSeasonsPage() {
  await guardAdminPage('season.manage');
  const active = getCurrentSeason();
  const upcoming = active ? null : getUpcomingSeason();
  const info = active ? getRecalcInfo(active.id) : { matches: 0, players: 0, teams: 0 };
  const archives = getArchiveList().map((a) => ({
    seasonId: a.season.id, name: a.season.name, slug: a.season.slug,
    startsAt: a.season.startsAt, endsAt: a.season.endsAt, archivedAt: a.archivedAt,
    champion: a.snapshot.awards.teams[0]?.name ?? null,
    topPlayer: a.snapshot.awards.players[0]?.name ?? null,
    teams: a.snapshot.teams.length,
  }));
  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Управление сезоном</div>
          <h1 className="admin-title">Сезоны и архив</h1>
          <div className="admin-sub">Запуск сезона, завершение с архивом и наградами. Следующий сезон создаётся после завершения текущего и ждёт, пока администратор нажмёт «Запустить сезон».</div>
        </div>
      </div>
      <SeasonsAdmin
        active={active ? { id: active.id, name: active.name, startsAt: active.startsAt, endsAt: active.endsAt } : null}
        upcoming={upcoming ? { id: upcoming.id, name: upcoming.name } : null}
        archives={archives}
        totalMatches={info.matches}
        totalPlayers={info.players}
      />
    </>
  );
}
