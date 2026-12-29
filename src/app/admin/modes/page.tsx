import { guardAdminPage } from '@/lib/admin-guard';
import { all } from '@/lib/db';
import { listModes } from '@/lib/modes';
import { listSeasons, getCurrentSeason } from '@/lib/season';
import { ModesAdmin, type AdminMode, type AdminTournament } from '@/components/admin/ModesAdmin';

export const metadata = { title: 'Режимы и турниры' };

export default async function AdminModesPage() {
  await guardAdminPage('modes.manage');
  const modes: AdminMode[] = listModes().map((m) => ({
    id: m.id, slug: m.slug, name: m.name, tagline: m.tagline ?? '', description: m.description, schedule: m.schedule ?? '',
    slotLimit: m.slotLimit, registrationDeadline: m.registrationDeadline, prizeInfo: m.prizeInfo ?? '', isActive: m.isActive,
  }));
  const seasons = listSeasons().map((s) => ({ id: s.id, name: s.name, status: s.status }));
  const current = getCurrentSeason();
  const tRows = all<{
    id: number; season_id: number; season_name: string; title: string; month: string; description: string | null;
    registration_deadline: string; slot_limit: number; status: string; prize_info: string | null;
  }>(
    `SELECT t.id, t.season_id, s.name AS season_name, t.title, t.month, t.description, t.registration_deadline, t.slot_limit, t.status, t.prize_info
     FROM tournaments t JOIN seasons s ON s.id = t.season_id
     ORDER BY CASE t.status WHEN 'registration' THEN 0 WHEN 'ongoing' THEN 1 WHEN 'upcoming' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END, t.month DESC, t.id DESC`,
  );
  const tournaments: AdminTournament[] = tRows.map((t) => ({
    id: t.id, seasonId: t.season_id, seasonName: t.season_name, title: t.title, month: t.month, description: t.description ?? '',
    registrationDeadline: t.registration_deadline, slotLimit: t.slot_limit, status: t.status, prizeInfo: t.prize_info ?? '',
    registeredTeams: all<{ team_id: number; name: string; registration_id: number; status: string }>(
      `SELECT r.team_id, tm.name, r.id AS registration_id, r.status FROM registrations r JOIN teams tm ON tm.id = r.team_id
       WHERE r.tournament_id = ? AND r.status IN ('active','waitlist') ORDER BY r.created_at ASC`,
      t.id,
    ).map((r) => ({ teamId: r.team_id, teamName: r.name, registrationId: r.registration_id, status: r.status })),
    results: all<{ place: number; team_id: number; name: string }>(
      'SELECT tr.place, tr.team_id, tm.name FROM tournament_results tr JOIN teams tm ON tm.id = tr.team_id WHERE tr.tournament_id = ? ORDER BY tr.place ASC', t.id,
    ).map((r) => ({ place: r.place, teamId: r.team_id, teamName: r.name })),
  }));

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Соревнования</div>
          <h1 className="admin-title">Режимы и турниры</h1>
          <div className="admin-sub">Настройка описаний, слотов и дедлайнов записи. Финализация месячного турнира начисляет бонусные очки и трофеи, после чего рейтинг пересчитывается автоматически.</div>
        </div>
      </div>
      <ModesAdmin modes={modes} tournaments={tournaments} seasons={seasons} currentSeasonId={current?.id ?? seasons[0]?.id ?? 1} />
    </>
  );
}
