import { notFound } from 'next/navigation';
import { guardAdminPage } from '@/lib/admin-guard';
import { loadMatchEditorData } from '@/lib/admin-data';
import { getMatchSnapshot } from '@/lib/matches';
import { all, get, parseJson } from '@/lib/db';
import { getRuleDefinitions } from '@/lib/settings';
import { formatDateShort } from '@/lib/format';
import { MatchEditor, type EditorInitial, type EditorRevision } from '@/components/admin/MatchEditor';

export const metadata = { title: 'Редактирование матча' };

export default async function AdminMatchEditPage({ params }: { params: Promise<{ id: string }> }) {
  await guardAdminPage('matches.manage');
  const { id } = await params;
  const matchId = Number(id);
  const snap = getMatchSnapshot(matchId);
  const row = get<{ id: number; deleted_at: string | null; created_at: string }>('SELECT id, deleted_at, created_at FROM matches WHERE id = ?', matchId);
  if (!snap || !row) notFound();
  const ref = loadMatchEditorData();

  // Добавим в составы игроков из прошлой заявки, которые уже не в команде (чтобы статистику можно было редактировать)
  const rosters: Record<string, Array<{ playerId: number; name: string; position: string; number: number | null; avatarUrl: string | null }>> = {};
  for (const [k, v] of Object.entries(ref.rosters)) rosters[k] = [...v];
  for (const l of snap.lineups) {
    const key = String(l.teamId);
    rosters[key] ??= [];
    if (!rosters[key].some((p) => p.playerId === l.playerId)) {
      const p = get<{ id: number; display_name: string; position: string; number: number | null; avatar_url: string | null }>(
        'SELECT p.id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url FROM players p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?', l.playerId,
      );
      if (p) rosters[key].push({ playerId: p.id, name: p.display_name, position: p.position, number: p.number, avatarUrl: p.avatar_url });
    }
  }

  const initial: EditorInitial = {
    seasonId: snap.match.seasonId, modeId: snap.match.modeId, tournamentId: snap.match.tournamentId,
    homeTeamId: snap.match.homeTeamId, awayTeamId: snap.match.awayTeamId,
    homeScore: snap.match.homeScore, awayScore: snap.match.awayScore,
    playedAt: snap.match.playedAt, venue: snap.match.venue ?? '', videoUrl: snap.match.videoUrl ?? '', note: snap.match.note ?? '',
    status: snap.match.status as EditorInitial['status'], mvpPlayerId: snap.match.mvpPlayerId,
    lineups: snap.lineups, events: snap.events,
  };

  const revisions = all<{ id: number; version: number; action: string; created_at: string; admin_name: string | null }>(
    `SELECT r.id, r.version, r.action, r.created_at, u.display_name AS admin_name
     FROM match_revisions r LEFT JOIN users u ON u.id = r.created_by WHERE r.match_id = ? ORDER BY r.id DESC`, matchId,
  ).map<EditorRevision>((r) => ({ id: r.id, version: r.version, action: r.action, createdAt: r.created_at, createdByName: r.admin_name }));

  const pts = all<{ team_id: number; points: number; breakdown: string | null }>('SELECT team_id, points, breakdown FROM match_team_points WHERE match_id = ?', matchId);
  const homePts = pts.find((p) => p.team_id === snap.match.homeTeamId);
  const awayPts = pts.find((p) => p.team_id === snap.match.awayTeamId);
  const pointsSummary = snap.match.status === 'completed'
    ? {
      home: homePts?.points ?? 0, away: awayPts?.points ?? 0,
      homeBreakdown: parseJson<Record<string, number>>(homePts?.breakdown, {}),
      awayBreakdown: parseJson<Record<string, number>>(awayPts?.breakdown, {}),
    }
    : null;

  const pointsLabels: Record<string, string> = {};
  for (const r of getRuleDefinitions()) pointsLabels[r.key] = r.label;
  pointsLabels.rating_transfer_in = 'Перенос очков от соперника';
  pointsLabels.rating_transfer_out = 'Перенос очков сопернику';

  return (
    <>
      {row.deleted_at && (
        <div className="alert alert--warn mb-3">
          <span>Матч удалён {formatDateShort(row.deleted_at)}. Чтобы отредактировать его, сначала восстановите матч из истории ревизий ниже или в списке удалённых.</span>
        </div>
      )}
      <MatchEditor
        matchId={matchId}
        initial={initial}
        seasons={ref.seasons}
        modes={ref.modes}
        tournaments={ref.tournaments}
        teams={ref.teams}
        rosters={rosters}
        revisions={revisions}
        pointsSummary={pointsSummary}
        pointsLabels={pointsLabels}
      />
    </>
  );
}
