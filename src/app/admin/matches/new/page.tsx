import { guardAdminPage } from '@/lib/admin-guard';
import { loadMatchEditorData } from '@/lib/admin-data';
import { getCurrentSeason } from '@/lib/season';
import { getRulesMap } from '@/lib/settings';
import { toLocalInput } from '@/lib/format';
import { MatchEditor, type EditorInitial } from '@/components/admin/MatchEditor';

export const metadata = { title: 'Новый матч' };

export default async function AdminMatchNewPage() {
  await guardAdminPage('matches.manage');
  const ref = loadMatchEditorData();
  const current = getCurrentSeason();
  const gameMode = ref.modes.find((m) => m.slug === 'game') ?? ref.modes[0];
  const rules = getRulesMap();
  void rules;
  const initial: EditorInitial = {
    seasonId: current?.id ?? ref.seasons[0]?.id ?? 1,
    modeId: gameMode?.id ?? 1,
    tournamentId: null,
    homeTeamId: 0, awayTeamId: 0, homeScore: 0, awayScore: 0,
    playedAt: toLocalInput(new Date().toISOString()),
    venue: 'Арена 6×6, Москва', videoUrl: '', note: '', status: 'completed', mvpPlayerId: null,
    lineups: [], events: [],
  };
  return (
    <MatchEditor
      initial={initial}
      seasons={ref.seasons}
      modes={ref.modes}
      tournaments={ref.tournaments}
      teams={ref.teams}
      rosters={ref.rosters}
      revisions={[]}
      pointsSummary={null}
    />
  );
}
