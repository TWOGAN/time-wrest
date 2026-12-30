import { guardAdminPage } from '@/lib/admin-guard';
import { getCurrentSeason, getArchiveList } from '@/lib/season';
import { getRecalcInfo } from '@/lib/ratings';
import { SeasonsAdmin } from '@/components/admin/SeasonsAdmin';

export const metadata = { title: 'Сезоны и архив' };

export default async function AdminSeasonsPage() {
  await guardAdminPage('season.manage');
  const current = getCurrentSeason();
  const info = current ? getRecalcInfo(current.id) : { matches: 0, players: 0, teams: 0 };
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
          <div className="admin-sub">Управление жизненным циклом сезона: архив, награды, обнуление показателей и автоматический запуск нового сезона.</div>
        </div>
      </div>
      <SeasonsAdmin
        current={current ? { id: current.id, name: current.name, startsAt: current.startsAt, endsAt: current.endsAt } : null}
        archives={archives}
        totalMatches={info.matches}
        totalPlayers={info.players}
      />
    </>
  );
}
