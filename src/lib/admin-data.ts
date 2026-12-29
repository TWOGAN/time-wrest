import { all } from './db';
import { listModes } from './modes';
import { listSeasons } from './season';
import type { EditorMode, EditorRosterPlayer, EditorSeason, EditorTeam, EditorTournament } from '@/components/admin/MatchEditor';

/** Справочники и составы для редактора матча. */
export function loadMatchEditorData(): {
  seasons: EditorSeason[];
  modes: EditorMode[];
  tournaments: EditorTournament[];
  teams: EditorTeam[];
  rosters: Record<string, EditorRosterPlayer[]>;
} {
  const seasons = listSeasons().map((s) => ({ id: s.id, name: s.name, status: s.status }));
  const modes = listModes().map((m) => ({ id: m.id, name: m.name, slug: m.slug }));
  const tournaments = all<{ id: number; title: string; season_id: number; month: string; status: string }>(
    'SELECT id, title, season_id, month, status FROM tournaments ORDER BY season_id DESC, month DESC, id DESC',
  ).map((t) => ({ id: t.id, title: t.title, seasonId: t.season_id, month: t.month, status: t.status }));
  const teams = all<{ id: number; name: string; logo_url: string | null; city: string | null }>(
    "SELECT id, name, logo_url, city FROM teams WHERE status = 'active' ORDER BY name",
  ).map((t) => ({ id: t.id, name: t.name, logoUrl: t.logo_url, city: t.city }));
  const rosterRows = all<{
    team_id: number; player_id: number; display_name: string; position: string; number: number | null; avatar_url: string | null;
  }>(
    `SELECT tm.team_id, p.id AS player_id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url
     FROM team_members tm JOIN teams t ON t.id = tm.team_id JOIN players p ON p.id = tm.player_id LEFT JOIN users u ON u.id = p.user_id
     WHERE tm.left_at IS NULL AND t.status = 'active'
     ORDER BY tm.team_id, tm.is_captain DESC, tm.roster_role ASC, CASE p.position WHEN 'GK' THEN 0 WHEN 'DEF' THEN 1 WHEN 'MID' THEN 2 ELSE 3 END, p.display_name`,
  );
  const rosters: Record<string, EditorRosterPlayer[]> = {};
  for (const r of rosterRows) {
    const key = String(r.team_id);
    (rosters[key] ??= []).push({ playerId: r.player_id, name: r.display_name, position: r.position, number: r.number, avatarUrl: r.avatar_url });
  }
  return { seasons, modes, tournaments, teams, rosters };
}
