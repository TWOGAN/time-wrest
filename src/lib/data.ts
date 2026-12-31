import { all, get, parseJson } from './db';
import { ensureCurrentSeason, getActivePlayerStandings, getActiveTeamStandings, getArchiveList, getArchiveSnapshot, getCurrentSeason, getSeasonBySlug, listSeasons, type SeasonRow, type SnapshotPlayer, type SnapshotTeam } from './season';
import { getActiveSponsors, getSponsorshipLimits, type SponsorRow } from './sponsors';
import { donationProvider } from './payments';
import { getNumericSetting, getRulesMap, getSettings, getRuleDefinitions } from './settings';
import { comparePlayers, compareTeams } from './scoring';
import { escapeLike, nowIso } from './utils';
import { listChallengeTeams, listChallengesForTeam } from './challenges';
import type { ChallengeTeamOption, TeamChallengeView } from './challenge-types';

export const PAGE_SIZE_PLAYERS = 12;
export const PAGE_SIZE_TEAMS = 8;
export const PAGE_SIZE_NEWS = 6;

// ── Новости ──────────────────────────────────────────────────────────────────

export interface NewsPost {
  id: number;
  slug: string;
  title: string;
  category: 'news' | 'announcement' | 'match' | 'event';
  excerpt: string | null;
  body: string;
  imageUrl: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
  isPublished: boolean;
  publishedAt: string;
  authorName: string | null;
  likesCount: number;
  likedByMe: boolean;
}

interface RawNews {
  id: number; slug: string; title: string; category: string; excerpt: string | null; body: string;
  image_url: string | null; link_url: string | null; link_label: string | null; is_published: number;
  published_at: string; author_name: string | null; likes_count: number; liked_by_me?: number;
}

function mapNews(r: RawNews): NewsPost {
  return {
    id: r.id, slug: r.slug, title: r.title, category: r.category as NewsPost['category'], excerpt: r.excerpt,
    body: r.body, imageUrl: r.image_url, linkUrl: r.link_url, linkLabel: r.link_label, isPublished: !!r.is_published,
    publishedAt: r.published_at, authorName: r.author_name, likesCount: r.likes_count, likedByMe: !!r.liked_by_me,
  };
}

export function listPublishedNews(opts: { limit?: number; offset?: number; category?: string | null; viewerId?: number | null } = {}): { items: NewsPost[]; total: number } {
  const where: string[] = ['n.is_published = 1', 'n.published_at <= ?'];
  const params: Array<string | number> = [nowIso()];
  if (opts.category) { where.push('n.category = ?'); params.push(opts.category); }
  const total = get<{ c: number }>(`SELECT COUNT(*) AS c FROM news n WHERE ${where.join(' AND ')}`, ...params)?.c ?? 0;
  const limit = opts.limit ?? PAGE_SIZE_NEWS;
  const offset = opts.offset ?? 0;
  const rows = all<RawNews>(
    `SELECT n.id, n.slug, n.title, n.category, n.excerpt, n.body, n.image_url, n.link_url, n.link_label, n.is_published,
            n.published_at, u.display_name AS author_name,
            (SELECT COUNT(*) FROM news_likes l WHERE l.news_id = n.id) AS likes_count,
            (SELECT COUNT(*) FROM news_likes l WHERE l.news_id = n.id AND l.user_id = ?) AS liked_by_me
     FROM news n LEFT JOIN users u ON u.id = n.author_id
     WHERE ${where.join(' AND ')}
     ORDER BY n.published_at DESC, n.id DESC
     LIMIT ? OFFSET ?`,
    opts.viewerId ?? -1, ...params, limit, offset,
  );
  return { items: rows.map(mapNews), total };
}

export function getNewsBySlug(slug: string, viewerId?: number | null): NewsPost | null {
  const r = get<RawNews>(
    `SELECT n.id, n.slug, n.title, n.category, n.excerpt, n.body, n.image_url, n.link_url, n.link_label, n.is_published,
            n.published_at, u.display_name AS author_name,
            (SELECT COUNT(*) FROM news_likes l WHERE l.news_id = n.id) AS likes_count,
            (SELECT COUNT(*) FROM news_likes l WHERE l.news_id = n.id AND l.user_id = ?) AS liked_by_me
     FROM news n LEFT JOIN users u ON u.id = n.author_id WHERE n.slug = ?`,
    viewerId ?? -1, slug,
  );
  return r ? mapNews(r) : null;
}

// ── Главная ──────────────────────────────────────────────────────────────────

export interface HomeData {
  season: SeasonRow;
  news: NewsPost[];
  topPlayers: SnapshotPlayer[];
  topTeams: SnapshotTeam[];
  sponsors: SponsorRow[];
  upcoming: UpcomingMatch[];
  finished: FinishedMatch[];
  tournamentsOpen: Array<{ id: number; title: string; month: string; registrationDeadline: string; registered: number; slotLimit: number }>;
  counts: { teams: number; players: number; matches: number };
}

export function getHomeData(viewerId?: number | null): HomeData {
  const season = ensureCurrentSeason();
  const news = listPublishedNews({ limit: 3, viewerId }).items;
  const topPlayers = getActivePlayerStandings(season.id).slice(0, 3);
  const topTeams = getActiveTeamStandings(season.id).slice(0, 3);
  const sponsors = getActiveSponsors({ limit: 8 });
  const upcoming = all<RawMatchCard>(
    `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.venue,
            mo.name AS mode_name, mo.slug AS mode_slug,
            ht.id AS home_id, ht.name AS home_name, ht.logo_url AS home_logo,
            at.id AS away_id, at.name AS away_name, at.logo_url AS away_logo
     FROM matches m JOIN modes mo ON mo.id = m.mode_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     WHERE m.season_id = ? AND m.status = 'scheduled' AND m.deleted_at IS NULL AND m.played_at >= ?
     ORDER BY m.played_at ASC LIMIT 3`,
    season.id, nowIso(),
  ).map(mapMatchCard);
  const finished = all<RawMatchCard>(
    `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.venue,
            mo.name AS mode_name, mo.slug AS mode_slug,
            ht.id AS home_id, ht.name AS home_name, ht.logo_url AS home_logo,
            at.id AS away_id, at.name AS away_name, at.logo_url AS away_logo
     FROM matches m JOIN modes mo ON mo.id = m.mode_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     WHERE m.season_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL
     ORDER BY m.played_at DESC LIMIT 4`,
    season.id,
  ).map(mapMatchCard);
  const tournamentsOpen = all<{ id: number; title: string; month: string; registration_deadline: string; slot_limit: number; registered: number }>(
    `SELECT t.id, t.title, t.month, t.registration_deadline, t.slot_limit,
            (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id AND r.status = 'active') AS registered
     FROM tournaments t WHERE t.season_id = ? AND t.status = 'registration' ORDER BY t.registration_deadline ASC`,
    season.id,
  ).map((t) => ({ id: t.id, title: t.title, month: t.month, registrationDeadline: t.registration_deadline, registered: t.registered, slotLimit: t.slot_limit }));
  const counts = {
    teams: get<{ c: number }>("SELECT COUNT(*) AS c FROM teams WHERE status = 'active'")?.c ?? 0,
    players: get<{ c: number }>('SELECT COUNT(*) AS c FROM players p JOIN users u ON u.id = p.user_id')?.c ?? 0,
    matches: get<{ c: number }>('SELECT COUNT(*) AS c FROM matches WHERE status = ? AND deleted_at IS NULL', 'completed')?.c ?? 0,
  };
  return { season, news, topPlayers, topTeams, sponsors, upcoming, finished, tournamentsOpen, counts };
}

export interface MatchesPageData {
  season: SeasonRow;
  upcoming: UpcomingMatch[];
  finished: UpcomingMatch[];
}

/** Все матчи активного сезона: запланированные и завершённые. */
export function listSeasonMatches(): MatchesPageData {
  const season = ensureCurrentSeason();
  const select = `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.venue,
            mo.name AS mode_name, mo.slug AS mode_slug,
            ht.id AS home_id, ht.name AS home_name, ht.logo_url AS home_logo,
            at.id AS away_id, at.name AS away_name, at.logo_url AS away_logo
     FROM matches m JOIN modes mo ON mo.id = m.mode_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     WHERE m.deleted_at IS NULL AND m.season_id = ? AND m.status = ?`;
  const upcoming = all<RawMatchCard>(`${select} ORDER BY m.played_at ASC`, season.id, 'scheduled').map(mapMatchCard);
  const finished = all<RawMatchCard>(`${select} ORDER BY m.played_at DESC`, season.id, 'completed').map(mapMatchCard);
  return { season, upcoming, finished };
}

// ── Матчи (карточки и детали) ────────────────────────────────────────────────

export interface RawMatchCard {
  id: number; played_at: string; status: string; home_score: number; away_score: number; venue: string | null;
  mode_name: string; mode_slug: string;
  home_id: number; home_name: string; home_logo: string | null;
  away_id: number; away_name: string; away_logo: string | null;
}

export interface UpcomingMatch {
  id: number; playedAt: string; status: string; homeScore: number; awayScore: number; venue: string | null;
  modeName: string; modeSlug: string;
  home: { id: number; name: string; logoUrl: string | null };
  away: { id: number; name: string; logoUrl: string | null };
}
export type FinishedMatch = UpcomingMatch;

function mapMatchCard(r: RawMatchCard): UpcomingMatch {
  return {
    id: r.id, playedAt: r.played_at, status: r.status, homeScore: r.home_score, awayScore: r.away_score, venue: r.venue,
    modeName: r.mode_name, modeSlug: r.mode_slug,
    home: { id: r.home_id, name: r.home_name, logoUrl: r.home_logo },
    away: { id: r.away_id, name: r.away_name, logoUrl: r.away_logo },
  };
}

export function listMatchesForTeam(teamId: number, seasonId: number, limit = 8): UpcomingMatch[] {
  return all<RawMatchCard>(
    `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.venue,
            mo.name AS mode_name, mo.slug AS mode_slug,
            ht.id AS home_id, ht.name AS home_name, ht.logo_url AS home_logo,
            at.id AS away_id, at.name AS away_name, at.logo_url AS away_logo
     FROM matches m JOIN modes mo ON mo.id = m.mode_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     WHERE m.season_id = ? AND m.deleted_at IS NULL AND m.status IN ('completed','scheduled')
       AND (m.home_team_id = ? OR m.away_team_id = ?)
     ORDER BY CASE m.status WHEN 'scheduled' THEN 0 ELSE 1 END, CASE WHEN m.status='scheduled' THEN m.played_at END ASC, m.played_at DESC
     LIMIT ?`,
    seasonId, teamId, teamId, limit,
  ).map(mapMatchCard);
}

export interface MatchLineupPlayer {
  playerId: number;
  name: string;
  position: string;
  number: number | null;
  avatarUrl: string | null;
  isStarter: boolean;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
  points: number;
  breakdown: Record<string, number>;
}

export interface MatchDetail {
  id: number;
  status: string;
  playedAt: string;
  venue: string | null;
  videoUrl: string | null;
  note: string | null;
  homeScore: number;
  awayScore: number;
  mode: { name: string; slug: string };
  tournament: { id: number; title: string } | null;
  season: { id: number; name: string };
  home: { id: number; name: string; logoUrl: string | null; city: string | null; points: number; breakdown: Record<string, number>; players: MatchLineupPlayer[] };
  away: { id: number; name: string; logoUrl: string | null; city: string | null; points: number; breakdown: Record<string, number>; players: MatchLineupPlayer[] };
  mvp: { playerId: number; name: string; teamId: number } | null;
  ruleLabels: Record<string, string>;
}

export function getMatchDetail(matchId: number): MatchDetail | null {
  const m = get<{
    id: number; status: string; played_at: string; venue: string | null; video_url: string | null; note: string | null;
    home_score: number; away_score: number; home_team_id: number; away_team_id: number; mvp_player_id: number | null;
    mode_name: string; mode_slug: string; season_id: number; season_name: string;
    tournament_id: number | null; tournament_title: string | null;
    home_name: string; home_logo: string | null; home_city: string | null;
    away_name: string; away_logo: string | null; away_city: string | null;
  }>(
    `SELECT m.id, m.status, m.played_at, m.venue, m.video_url, m.note, m.home_score, m.away_score, m.home_team_id, m.away_team_id,
            m.mvp_player_id, mo.name AS mode_name, mo.slug AS mode_slug, s.id AS season_id, s.name AS season_name,
            t.id AS tournament_id, t.title AS tournament_title,
            ht.name AS home_name, ht.logo_url AS home_logo, ht.city AS home_city,
            at.name AS away_name, at.logo_url AS away_logo, at.city AS away_city
     FROM matches m JOIN modes mo ON mo.id = m.mode_id JOIN seasons s ON s.id = m.season_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN tournaments t ON t.id = m.tournament_id
     WHERE m.id = ? AND m.deleted_at IS NULL`,
    matchId,
  );
  if (!m) return null;

  const lineupRows = all<{
    team_id: number; player_id: number; is_starter: number; display_name: string; position: string; number: number | null;
    avatar_url: string | null; goals: number; assists: number; yellow: number; red: number; points: number; breakdown: string | null;
  }>(
    `SELECT ml.team_id, ml.player_id, ml.is_starter, p.display_name, p.position, p.number,
            COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
            COALESCE(mp.points, 0) AS points, mp.breakdown,
            (SELECT COUNT(*) FROM match_events e WHERE e.match_id = ml.match_id AND e.player_id = ml.player_id AND e.type = 'goal') AS goals,
            (SELECT COUNT(*) FROM match_events e WHERE e.match_id = ml.match_id AND e.player_id = ml.player_id AND e.type = 'assist') AS assists,
            (SELECT COUNT(*) FROM match_events e WHERE e.match_id = ml.match_id AND e.player_id = ml.player_id AND e.type = 'yellow') AS yellow,
            (SELECT COUNT(*) FROM match_events e WHERE e.match_id = ml.match_id AND e.player_id = ml.player_id AND e.type = 'red') AS red
     FROM match_lineups ml JOIN players p ON p.id = ml.player_id LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN match_player_points mp ON mp.match_id = ml.match_id AND mp.player_id = ml.player_id
     WHERE ml.match_id = ?
     ORDER BY ml.team_id, ml.is_starter DESC, p.position = 'GK' DESC, mp.points DESC, p.display_name`,
    matchId,
  );
  const teamPts = all<{ team_id: number; points: number; breakdown: string | null }>(
    'SELECT team_id, points, breakdown FROM match_team_points WHERE match_id = ?', matchId,
  );
  const ptsOf = (teamId: number) => teamPts.find((t) => t.team_id === teamId);
  const playersOf = (teamId: number): MatchLineupPlayer[] =>
    lineupRows.filter((r) => r.team_id === teamId).map((r) => ({
      playerId: r.player_id, name: r.display_name, position: r.position, number: r.number, avatarUrl: r.avatar_url,
      isStarter: !!r.is_starter, goals: r.goals, assists: r.assists, yellow: r.yellow, red: r.red,
      points: r.points, breakdown: parseJson<Record<string, number>>(r.breakdown, {}),
    }));

  const ruleLabels: Record<string, string> = {};
  for (const r of getRuleDefinitions()) ruleLabels[r.key] = r.label;
  ruleLabels.rating_transfer_in = 'Перенос очков от соперника';
  ruleLabels.rating_transfer_out = 'Перенос очков сопернику';

  let mvp: MatchDetail['mvp'] = null;
  if (m.mvp_player_id) {
    const p = get<{ id: number; display_name: string }>('SELECT id, display_name FROM players WHERE id = ?', m.mvp_player_id);
    const l = lineupRows.find((x) => x.player_id === m.mvp_player_id);
    if (p) mvp = { playerId: p.id, name: p.display_name, teamId: l?.team_id ?? 0 };
  }

  return {
    id: m.id, status: m.status, playedAt: m.played_at, venue: m.venue, videoUrl: m.video_url, note: m.note,
    homeScore: m.home_score, awayScore: m.away_score,
    mode: { name: m.mode_name, slug: m.mode_slug },
    tournament: m.tournament_id ? { id: m.tournament_id, title: m.tournament_title ?? 'Турнир' } : null,
    season: { id: m.season_id, name: m.season_name },
    home: {
      id: m.home_team_id, name: m.home_name, logoUrl: m.home_logo, city: m.home_city,
      points: ptsOf(m.home_team_id)?.points ?? 0,
      breakdown: parseJson<Record<string, number>>(ptsOf(m.home_team_id)?.breakdown, {}),
      players: playersOf(m.home_team_id),
    },
    away: {
      id: m.away_team_id, name: m.away_name, logoUrl: m.away_logo, city: m.away_city,
      points: ptsOf(m.away_team_id)?.points ?? 0,
      breakdown: parseJson<Record<string, number>>(ptsOf(m.away_team_id)?.breakdown, {}),
      players: playersOf(m.away_team_id),
    },
    mvp,
    ruleLabels,
  };
}

// ── Топы ─────────────────────────────────────────────────────────────────────

export interface LeaderboardParams {
  seasonSlug?: string | null;
  tab: 'players' | 'teams';
  q: string;
  sort: string;
  page: number;
}

export interface LeaderboardData {
  season: { id: number; name: string; slug: string; status: string; startsAt: string; endsAt: string; isCurrent: boolean };
  seasons: Array<{ id: number; name: string; slug: string; status: string }>;
  tab: 'players' | 'teams';
  q: string;
  sort: string;
  page: number;
  totalPages: number;
  total: number;
  players: Array<SnapshotPlayer & { isArchived: boolean }>;
  teams: Array<SnapshotTeam & { isArchived: boolean }>;
  isArchive: boolean;
  ruleLabels: Record<string, string>;
}

export function getLeaderboardData(params: LeaderboardParams): LeaderboardData {
  const current = ensureCurrentSeason();
  const seasons = listSeasons();
  const target = params.seasonSlug ? getSeasonBySlug(params.seasonSlug) : current;
  const season = target ?? current;
  const isArchive = season.status === 'archived';

  let allPlayers: SnapshotPlayer[] = [];
  let allTeams: SnapshotTeam[] = [];
  if (isArchive) {
    const snap = getArchiveSnapshot(season.id);
    allPlayers = snap?.players ?? [];
    allTeams = snap?.teams ?? [];
  } else {
    allPlayers = getActivePlayerStandings(season.id);
    allTeams = getActiveTeamStandings(season.id);
  }

  const q = params.q.trim().toLowerCase();
  const tab = params.tab === 'teams' ? 'teams' : 'players';
  let sort = params.sort;
  if (tab === 'players' && !['points', 'goals', 'assists'].includes(sort)) sort = 'points';
  if (tab === 'teams' && !['points', 'goals', 'trophies'].includes(sort)) sort = 'points';

  if (q) {
    allPlayers = allPlayers.filter((p) => p.name.toLowerCase().includes(q) || (p.teamName ?? '').toLowerCase().includes(q));
    allTeams = allTeams.filter((t) => t.name.toLowerCase().includes(q) || (t.city ?? '').toLowerCase().includes(q));
  }

  if (tab === 'players') {
    allPlayers.sort((a, b) => {
      if (sort === 'goals' && b.goals !== a.goals) return b.goals - a.goals;
      if (sort === 'assists' && b.assists !== a.assists) return b.assists - a.assists;
      return comparePlayers(
        { points: a.points, goals: a.goals, assists: a.assists, matches: a.matches, displayName: a.name },
        { points: b.points, goals: b.goals, assists: b.assists, matches: b.matches, displayName: b.name },
      );
    });
  } else {
    allTeams.sort((a, b) => {
      if (sort === 'goals' && b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      if (sort === 'trophies' && b.trophies !== a.trophies) return b.trophies - a.trophies;
      return compareTeams(
        { points: a.points, trophies: a.trophies, goalsFor: a.goalsFor, goalsAgainst: a.goalsAgainst, name: a.name },
        { points: b.points, trophies: b.trophies, goalsFor: b.goalsFor, goalsAgainst: b.goalsAgainst, name: b.name },
      );
    });
  }

  // ранги в исходной (рейтинговой) сортировке до фильтрации
  const rankPlayers = new Map<number, number>();
  const rankTeams = new Map<number, number>();
  getActivePlayerStandingsSafe(season.id, isArchive).forEach((p) => rankPlayers.set(p.playerId, p.rank));
  getActiveTeamStandingsSafe(season.id, isArchive).forEach((t) => rankTeams.set(t.teamId, t.rank));
  allPlayers = allPlayers.map((p) => ({ ...p, rank: rankPlayers.get(p.playerId) ?? p.rank }));
  allTeams = allTeams.map((t) => ({ ...t, rank: rankTeams.get(t.teamId) ?? t.rank }));

  const total = tab === 'players' ? allPlayers.length : allTeams.length;
  const pageSize = tab === 'players' ? PAGE_SIZE_PLAYERS : PAGE_SIZE_TEAMS;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, params.page), totalPages);
  const offset = (page - 1) * pageSize;
  const players = tab === 'players' ? allPlayers.slice(offset, offset + pageSize) : [];
  const teams = tab === 'teams' ? allTeams.slice(offset, offset + pageSize) : [];

  const ruleLabels: Record<string, string> = {};
  for (const r of getRuleDefinitions()) ruleLabels[r.key] = r.label;

  return {
    season: {
      id: season.id, name: season.name, slug: season.slug, status: season.status,
      startsAt: season.startsAt, endsAt: season.endsAt, isCurrent: season.id === current.id,
    },
    seasons: seasons.map((s) => ({ id: s.id, name: s.name, slug: s.slug, status: s.status })),
    tab, q: params.q.trim(), sort, page, totalPages, total,
    players: players.map((p) => ({ ...p, isArchived: isArchive })),
    teams: teams.map((t) => ({ ...t, isArchived: isArchive })),
    isArchive, ruleLabels,
  };
}

function getActivePlayerStandingsSafe(seasonId: number, isArchive: boolean): SnapshotPlayer[] {
  if (isArchive) return getArchiveSnapshot(seasonId)?.players ?? [];
  return getActivePlayerStandings(seasonId);
}
function getActiveTeamStandingsSafe(seasonId: number, isArchive: boolean): SnapshotTeam[] {
  if (isArchive) return getArchiveSnapshot(seasonId)?.teams ?? [];
  return getActiveTeamStandings(seasonId);
}

// ── Страница режимов ─────────────────────────────────────────────────────────

export interface ModeTeamRegistration {
  registrationId: number;
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  teamCity: string | null;
  rosterCount: number;
  registeredAt: string;
  status: string;
}

export interface TournamentCard {
  id: number;
  title: string;
  month: string;
  description: string | null;
  registrationDeadline: string;
  slotLimit: number;
  status: string;
  prizeInfo: string | null;
  registered: ModeTeamRegistration[];
  results: Array<{ place: number; teamId: number; teamName: string; teamLogo: string | null; roster: Array<{ playerId: number; name: string }> }>;
}

export interface ModeCard {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  schedule: string | null;
  slotLimit: number;
  registrationDeadline: string | null;
  prizeInfo: string | null;
  registrations: ModeTeamRegistration[];
  recentMatches: UpcomingMatch[];
  openTournament: TournamentCard | null;
  pastTournaments: TournamentCard[];
  isRegistered: boolean;
  canRegister: boolean;
}

export interface ModesPageData {
  season: SeasonRow;
  modes: ModeCard[];
  viewer: {
    authenticated: boolean;
    hasPlayer: boolean;
    teamId: number | null;
    teamName: string | null;
    rosterCount: number;
    isCaptain: boolean;
    registrationDeadlineBlock?: string | null;
  };
  registrationModeIds: number[];
  /** Активен ли сезон (запущен администратором): запись в режимы и вызовы доступны только в активном сезоне */
  seasonActive: boolean;
  /** Команды, которым можно бросить вызов (все активные, кроме своей) */
  challengeTeams: ChallengeTeamOption[];
  /** Вызовы команды зрителя в текущем сезоне (входящие и исходящие) */
  myChallenges: TeamChallengeView[];
}

function loadTournamentCard(t: { id: number; title: string; month: string; description: string | null; registration_deadline: string; slot_limit: number; status: string; prize_info: string | null }): TournamentCard {
  const registered = all<{
    registration_id: number; team_id: number; name: string; logo_url: string | null; city: string | null;
    roster_count: number; created_at: string; status: string;
  }>(
    `SELECT r.id AS registration_id, r.team_id, t.name, t.logo_url, t.city, r.created_at, r.status,
            (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS roster_count
     FROM registrations r JOIN teams t ON t.id = r.team_id
     WHERE r.tournament_id = ? AND r.status IN ('active','waitlist') ORDER BY r.created_at ASC, r.id ASC`,
    t.id,
  ).map((r) => ({
    registrationId: r.registration_id, teamId: r.team_id, teamName: r.name, teamLogo: r.logo_url, teamCity: r.city,
    rosterCount: r.roster_count, registeredAt: r.created_at, status: r.status,
  }));
  const results = t.status === 'completed'
    ? all<{ place: number; team_id: number; roster_json: string; name: string; logo_url: string | null }>(
      `SELECT tr.place, tr.team_id, tr.roster_json, tm.name, tm.logo_url FROM tournament_results tr JOIN teams tm ON tm.id = tr.team_id
       WHERE tr.tournament_id = ? ORDER BY tr.place ASC`, t.id,
    ).map((r) => ({
      place: r.place, teamId: r.team_id, teamName: r.name, teamLogo: r.logo_url,
      roster: parseJson<number[]>(r.roster_json, []).map((pid) => ({
        playerId: pid, name: get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', pid)?.display_name ?? 'Игрок',
      })),
    }))
    : [];
  return {
    id: t.id, title: t.title, month: t.month, description: t.description, registrationDeadline: t.registration_deadline,
    slotLimit: t.slot_limit, status: t.status, prizeInfo: t.prize_info, registered, results,
  };
}

export function getModesPageData(viewer: { userId: number; playerId: number | null; teamId: number | null; isCaptain: boolean } | null): ModesPageData {
  const season = ensureCurrentSeason();
  const activeNow = getCurrentSeason();
  const seasonActive = !!activeNow && activeNow.id === season.id;
  const now = nowIso();
  const modesRaw = all<{
    id: number; slug: string; name: string; tagline: string | null; description: string; schedule: string | null;
    slot_limit: number; registration_deadline: string | null; prize_info: string | null;
  }>('SELECT * FROM modes WHERE is_active = 1 ORDER BY sort ASC, id ASC');

  const tournaments = all<{
    id: number; title: string; month: string; description: string | null; registration_deadline: string; slot_limit: number;
    status: string; prize_info: string | null;
  }>("SELECT * FROM tournaments WHERE season_id = ? AND status <> 'cancelled' ORDER BY CASE status WHEN 'registration' THEN 0 WHEN 'ongoing' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, month DESC, id DESC", season.id);

  const modes: ModeCard[] = [];
  const registrationModeIds: number[] = [];
  for (const m of modesRaw) {
    const regRows = all<{
      registration_id: number; team_id: number; name: string; logo_url: string | null; city: string | null;
      roster_count: number; created_at: string; status: string;
    }>(
      `SELECT r.id AS registration_id, r.team_id, t.name, t.logo_url, t.city, r.created_at, r.status,
              (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS roster_count
       FROM registrations r JOIN teams t ON t.id = r.team_id
       WHERE r.mode_id = ? AND r.season_id = ? AND r.tournament_id IS NULL AND r.status IN ('active','waitlist')
       ORDER BY r.created_at ASC, r.id ASC`,
      m.id, season.id,
    );
    const registrations: ModeTeamRegistration[] = regRows.map((r) => ({
      registrationId: r.registration_id, teamId: r.team_id, teamName: r.name, teamLogo: r.logo_url, teamCity: r.city,
      rosterCount: r.roster_count, registeredAt: r.created_at, status: r.status,
    }));
    const recentMatches = all<RawMatchCard>(
      `SELECT m.id, m.played_at, m.status, m.home_score, m.away_score, m.venue,
              mo.name AS mode_name, mo.slug AS mode_slug,
              ht.id AS home_id, ht.name AS home_name, ht.logo_url AS home_logo,
              at.id AS away_id, at.name AS away_name, at.logo_url AS away_logo
       FROM matches m JOIN modes mo ON mo.id = m.mode_id
       JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
       WHERE m.mode_id = ? AND m.season_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL
       ORDER BY m.played_at DESC LIMIT 5`,
      m.id, season.id,
    ).map(mapMatchCard);

    let openTournament: TournamentCard | null = null;
    const pastTournaments: TournamentCard[] = [];
    if (m.slug === 'tournament') {
      for (const t of tournaments) {
        const card = loadTournamentCard(t);
        if (t.status === 'registration' && !openTournament) openTournament = card;
        else if (t.status === 'completed') pastTournaments.push(card);
      }
    }

    const viewerReg = viewer?.teamId
      ? (m.slug === 'tournament'
        ? (openTournament ? registrations.some((r) => r.teamId === viewer.teamId) : false)
        : registrations.some((r) => r.teamId === viewer.teamId))
      : false;
    if (viewerReg) registrationModeIds.push(m.id);

    const deadlineIso = m.slug === 'tournament' ? openTournament?.registrationDeadline ?? null : m.registration_deadline;
    const deadlinePassed = !deadlineIso || deadlineIso < now;
    const slotsFull = m.slug === 'tournament'
      ? !openTournament || openTournament.registered.length >= openTournament.slotLimit
      : registrations.length >= m.slot_limit;
    const canRegister = seasonActive && !!viewer?.isCaptain && !viewerReg && !deadlinePassed && !slotsFull;

    modes.push({
      id: m.id, slug: m.slug, name: m.name, tagline: m.tagline, description: m.description, schedule: m.schedule,
      slotLimit: m.slot_limit, registrationDeadline: deadlineIso, prizeInfo: m.prize_info,
      registrations: m.slug === 'tournament' && openTournament ? openTournament.registered : registrations,
      recentMatches, openTournament, pastTournaments, isRegistered: viewerReg, canRegister,
    });
  }

  return {
    season, modes,
    viewer: viewer
      ? { authenticated: true, hasPlayer: viewer.playerId !== null, teamId: viewer.teamId, teamName: null, rosterCount: 0, isCaptain: viewer.isCaptain }
      : { authenticated: false, hasPlayer: false, teamId: null, teamName: null, rosterCount: 0, isCaptain: false },
    registrationModeIds,
    seasonActive,
    challengeTeams: listChallengeTeams(viewer?.teamId ?? null),
    myChallenges: viewer?.teamId ? listChallengesForTeam(viewer.teamId, season.id, { isCaptain: viewer.isCaptain }) : [],
  };
}

// ── Профиль команды ──────────────────────────────────────────────────────────

export interface TeamProfileData {
  team: { id: number; name: string; city: string | null; description: string | null; logoUrl: string | null; createdAt: string; status: string; captainPlayerId: number | null };
  captainName: string | null;
  roster: Array<{ playerId: number; name: string; position: string; number: number | null; avatarUrl: string | null; rosterRole: string; isCaptain: boolean; joinedAt: string; goals: number; assists: number; matches: number; points: number }>;
  rating: { points: number; matchPoints: number; bonusPoints: number; matches: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number; cleanSheets: number; trophies: number; rank: number | null; totalTeams: number };
  sponsors: SponsorRow[];
  trophies: Array<{ id: number; title: string; kind: string; place: number | null; awardedAt: string }>;
  registrations: Array<{ id: number; modeName: string; modeSlug: string; tournamentTitle: string | null; status: string; createdAt: string }>;
  matches: UpcomingMatch[];
  season: SeasonRow;
  viewer: { userId: number | null; playerId: number | null; isCaptain: boolean; hasTeam: boolean; pendingRequest: boolean; rosterFull: boolean; isMember: boolean };
}

export function getTeamProfile(teamId: number, viewer: { userId: number; playerId: number | null; teamId: number | null; isCaptain: boolean } | null): TeamProfileData | null {
  const season = ensureCurrentSeason();
  const t = get<{ id: number; name: string; city: string | null; description: string | null; logo_url: string | null; created_at: string; status: string; captain_player_id: number | null }>(
    'SELECT id, name, city, description, logo_url, created_at, status, captain_player_id FROM teams WHERE id = ?', teamId,
  );
  if (!t) return null;
  const captain = t.captain_player_id
    ? get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', t.captain_player_id)
    : undefined;
  const rosterRows = all<{
    player_id: number; display_name: string; position: string; number: number | null; avatar_url: string | null;
    roster_role: string; is_captain: number; joined_at: string;
  }>(
    `SELECT tm.player_id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url,
            tm.roster_role, tm.is_captain, tm.joined_at
     FROM team_members tm JOIN players p ON p.id = tm.player_id LEFT JOIN users u ON u.id = p.user_id
     WHERE tm.team_id = ? AND tm.left_at IS NULL
     ORDER BY tm.is_captain DESC, tm.roster_role ASC, p.position, p.display_name`,
    teamId,
  );
  const roster = rosterRows.map((r) => {
    const pr = get<{ points: number; goals: number; assists: number; matches: number }>(
      'SELECT points, goals, assists, matches FROM player_ratings WHERE season_id = ? AND player_id = ?', season.id, r.player_id,
    );
    return {
      playerId: r.player_id, name: r.display_name, position: r.position, number: r.number, avatarUrl: r.avatar_url,
      rosterRole: r.roster_role, isCaptain: !!r.is_captain, joinedAt: r.joined_at,
      points: pr?.points ?? 0, goals: pr?.goals ?? 0, assists: pr?.assists ?? 0, matches: pr?.matches ?? 0,
    };
  });
  const ratings = getActiveTeamStandings(season.id);
  const myRating = ratings.find((r) => r.teamId === teamId);
  const rating = {
    points: myRating?.points ?? 0, matchPoints: myRating?.matchPoints ?? 0, bonusPoints: myRating?.bonusPoints ?? 0,
    matches: myRating?.matches ?? 0, wins: myRating?.wins ?? 0, draws: myRating?.draws ?? 0, losses: myRating?.losses ?? 0,
    goalsFor: myRating?.goalsFor ?? 0, goalsAgainst: myRating?.goalsAgainst ?? 0, cleanSheets: myRating?.cleanSheets ?? 0,
    trophies: myRating?.trophies ?? 0, rank: myRating?.rank ?? null, totalTeams: ratings.length,
  };
  const sponsors = getActiveSponsors({ teamId });
  const trophies = all<{ id: number; title: string; kind: string; place: number | null; awarded_at: string }>(
    'SELECT id, title, kind, place, awarded_at FROM trophies WHERE team_id = ? ORDER BY awarded_at DESC, id DESC LIMIT 12', teamId,
  ).map((r) => ({ id: r.id, title: r.title, kind: r.kind, place: r.place, awardedAt: r.awarded_at }));
  const registrations = all<{ id: number; mode_name: string; mode_slug: string; tournament_title: string | null; status: string; created_at: string }>(
    `SELECT r.id, mo.name AS mode_name, mo.slug AS mode_slug, tr.title AS tournament_title, r.status, r.created_at
     FROM registrations r JOIN modes mo ON mo.id = r.mode_id LEFT JOIN tournaments tr ON tr.id = r.tournament_id
     WHERE r.team_id = ? AND r.season_id = ? AND r.status IN ('active','waitlist') ORDER BY mo.sort, r.id`,
    teamId, season.id,
  ).map((r) => ({ id: r.id, modeName: r.mode_name, modeSlug: r.mode_slug, tournamentTitle: r.tournament_title, status: r.status, createdAt: r.created_at }));
  const matches = listMatchesForTeam(teamId, season.id, 10);

  let pendingRequest = false;
  if (viewer?.playerId) {
    pendingRequest = !!get(
      "SELECT id FROM team_join_requests WHERE team_id = ? AND player_id = ? AND status = 'pending'", teamId, viewer.playerId,
    );
  }
  return {
    team: { id: t.id, name: t.name, city: t.city, description: t.description, logoUrl: t.logo_url, createdAt: t.created_at, status: t.status, captainPlayerId: t.captain_player_id },
    captainName: captain?.display_name ?? null,
    roster, rating, sponsors, trophies, registrations, matches, season,
    viewer: {
      userId: viewer?.userId ?? null, playerId: viewer?.playerId ?? null,
      isCaptain: !!viewer && viewer.teamId === teamId && viewer.isCaptain,
      hasTeam: !!viewer?.teamId, pendingRequest,
      rosterFull: roster.length >= 8, isMember: !!viewer && viewer.teamId === teamId,
    },
  };
}

// ── Профиль игрока ───────────────────────────────────────────────────────────

export interface PlayerProfileData {
  player: { id: number; name: string; position: string; number: number | null; bio: string | null; avatarUrl: string | null; createdAt: string };
  team: { id: number; name: string; logoUrl: string | null; city: string | null; isCaptain: boolean } | null;
  rating: { points: number; matchPoints: number; bonusPoints: number; matches: number; wins: number; draws: number; losses: number; goals: number; assists: number; mvp: number; cleanSheets: number; yellowCards: number; redCards: number; trophies: number; rank: number | null; totalPlayers: number };
  sponsors: SponsorRow[];
  trophies: Array<{ id: number; title: string; kind: string; place: number | null; awardedAt: string }>;
  recentMatches: Array<{ matchId: number; playedAt: string; opponentName: string; opponentLogo: string | null; scoreFor: number; scoreAgainst: number; result: 'W' | 'D' | 'L'; goals: number; assists: number; points: number; modeName: string; isStarter: boolean }>;
  season: SeasonRow;
  archiveHistory: Array<{ seasonName: string; points: number; goals: number; assists: number; rank: number; teamName: string | null }>;
  likes: { count: number; likedByMe: boolean };
}

export function getPlayerProfile(playerId: number, viewerUserId?: number | null): PlayerProfileData | null {
  const season = ensureCurrentSeason();
  const p = get<{ id: number; display_name: string; position: string; number: number | null; bio: string | null; avatar_url: string | null; created_at: string }>(
    `SELECT p.id, p.display_name, p.position, p.number, p.bio, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url, p.created_at
     FROM players p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?`, playerId,
  );
  if (!p) return null;
  const teamRow = get<{ id: number; name: string; logo_url: string | null; city: string | null; is_captain: number }>(
    `SELECT t.id, t.name, t.logo_url, t.city, tm.is_captain FROM team_members tm JOIN teams t ON t.id = tm.team_id
     WHERE tm.player_id = ? AND tm.left_at IS NULL`, playerId,
  );
  const standings = getActivePlayerStandings(season.id);
  const my = standings.find((s) => s.playerId === playerId);
  const rating = {
    points: my?.points ?? 0, matchPoints: my?.matchPoints ?? 0, bonusPoints: my?.bonusPoints ?? 0,
    matches: my?.matches ?? 0, wins: my?.wins ?? 0, draws: my?.draws ?? 0, losses: my?.losses ?? 0,
    goals: my?.goals ?? 0, assists: my?.assists ?? 0, mvp: my?.mvp ?? 0, cleanSheets: my?.cleanSheets ?? 0,
    yellowCards: my?.yellowCards ?? 0, redCards: my?.redCards ?? 0, trophies: my?.trophies ?? 0,
    rank: my?.rank ?? null, totalPlayers: standings.length,
  };
  const sponsors = getActiveSponsors({ playerId });
  const trophies = all<{ id: number; title: string; kind: string; place: number | null; awarded_at: string }>(
    'SELECT id, title, kind, place, awarded_at FROM trophies WHERE player_id = ? ORDER BY awarded_at DESC, id DESC LIMIT 20', playerId,
  ).map((r) => ({ id: r.id, title: r.title, kind: r.kind, place: r.place, awardedAt: r.awarded_at }));
  const recentMatches = all<{
    match_id: number; played_at: string; mode_name: string; is_starter: number; team_id: number; points: number | null;
    home_team_id: number; away_team_id: number; home_score: number; away_score: number;
    home_name: string; home_logo: string | null; away_name: string; away_logo: string | null;
  }>(
    `SELECT m.id AS match_id, m.played_at, mo.name AS mode_name, ml.is_starter, ml.team_id, mp.points,
            m.home_team_id, m.away_team_id, m.home_score, m.away_score,
            ht.name AS home_name, ht.logo_url AS home_logo, at.name AS away_name, at.logo_url AS away_logo
     FROM match_lineups ml JOIN matches m ON m.id = ml.match_id JOIN modes mo ON mo.id = m.mode_id
     JOIN teams ht ON ht.id = m.home_team_id JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN match_player_points mp ON mp.match_id = m.id AND mp.player_id = ml.player_id
     WHERE ml.player_id = ? AND m.status = 'completed' AND m.deleted_at IS NULL
     ORDER BY m.played_at DESC LIMIT 8`,
    playerId,
  ).map((m) => {
    const isHome = m.team_id === m.home_team_id;
    const scoreFor = isHome ? m.home_score : m.away_score;
    const scoreAgainst = isHome ? m.away_score : m.home_score;
    const result: 'W' | 'D' | 'L' = scoreFor > scoreAgainst ? 'W' : scoreFor === scoreAgainst ? 'D' : 'L';
    const ev = get<{ goals: number; assists: number }>(
      `SELECT COALESCE(SUM(type='goal'),0) AS goals, COALESCE(SUM(type='assist'),0) AS assists FROM match_events WHERE match_id = ? AND player_id = ?`,
      m.match_id, playerId,
    );
    return {
      matchId: m.match_id, playedAt: m.played_at,
      opponentName: isHome ? m.away_name : m.home_name, opponentLogo: isHome ? m.away_logo : m.home_logo,
      scoreFor, scoreAgainst, result, goals: ev?.goals ?? 0, assists: ev?.assists ?? 0, points: m.points ?? 0,
      modeName: m.mode_name, isStarter: !!m.is_starter,
    };
  });

  // История по архивным сезонам
  const archiveHistory: PlayerProfileData['archiveHistory'] = [];
  for (const arch of getArchiveList()) {
    const found = arch.snapshot.players.find((pl) => pl.playerId === playerId);
    if (found) {
      archiveHistory.push({
        seasonName: arch.season.name, points: found.points, goals: found.goals, assists: found.assists,
        rank: found.rank, teamName: found.teamName,
      });
    }
  }

  return {
    player: { id: p.id, name: p.display_name, position: p.position, number: p.number, bio: p.bio, avatarUrl: p.avatar_url, createdAt: p.created_at },
    team: teamRow ? { id: teamRow.id, name: teamRow.name, logoUrl: teamRow.logo_url, city: teamRow.city, isCaptain: !!teamRow.is_captain } : null,
    rating, sponsors, trophies, recentMatches, season, archiveHistory,
    likes: {
      count: get<{ c: number }>('SELECT COUNT(*) AS c FROM player_likes WHERE player_id = ?', playerId)?.c ?? 0,
      likedByMe: viewerUserId
        ? !!get('SELECT player_id FROM player_likes WHERE player_id = ? AND user_id = ?', playerId, viewerUserId)
        : false,
    },
  };
}

// ── Страница поддержки ───────────────────────────────────────────────────────

export interface SupportPageData {
  settings: Record<string, string>;
  limits: { teamMin: number; playerMin: number; maxMonths: number; symbol: string };
  teams: Array<{ id: number; name: string; logoUrl: string | null; city: string | null }>;
  players: Array<{ id: number; name: string; teamName: string | null; avatarUrl: string | null }>;
  sponsors: SponsorRow[];
  recentDonations: Array<{ name: string; amount: number; message: string | null; createdAt: string }>;
  raised: number;
  goal: number;
  donationsCount: number;
  provider: 'demo' | 'stripe' | 'yookassa';
}

export function getSupportPageData(): SupportPageData {
  const settings = getSettings();
  const limits = getSponsorshipLimits();
  const teams = all<{ id: number; name: string; logo_url: string | null; city: string | null }>(
    "SELECT id, name, logo_url, city FROM teams WHERE status = 'active' ORDER BY name",
  ).map((t) => ({ id: t.id, name: t.name, logoUrl: t.logo_url, city: t.city }));
  const players = all<{ id: number; display_name: string; team_name: string | null; avatar_url: string | null }>(
    `SELECT p.id, p.display_name, t.name AS team_name, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url
     FROM players p LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN team_members tm ON tm.player_id = p.id AND tm.left_at IS NULL
     LEFT JOIN teams t ON t.id = tm.team_id
     WHERE p.user_id IS NOT NULL ORDER BY p.display_name`,
  ).map((p) => ({ id: p.id, name: p.display_name, teamName: p.team_name, avatarUrl: p.avatar_url }));
  const sponsors = getActiveSponsors({ limit: 12 });
  const recentDonations = all<{ donor_name: string | null; amount: number; message: string | null; created_at: string }>(
    "SELECT donor_name, amount, message, created_at FROM donations WHERE status = 'paid' AND is_anonymous = 0 ORDER BY paid_at DESC LIMIT 6",
  ).map((d) => ({ name: d.donor_name || 'Болельщик', amount: d.amount, message: d.message, createdAt: d.created_at }));
  const agg = get<{ total: number; cnt: number }>("SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS cnt FROM donations WHERE status = 'paid'");
  const goal = getNumericSetting('donation_goal', 150000);
  return {
    settings, limits, teams, players, sponsors, recentDonations,
    raised: agg?.total ?? 0, goal, donationsCount: agg?.cnt ?? 0, provider: donationProvider(),
  };
}

// ── Служебное ────────────────────────────────────────────────────────────────

export function getRulesData(): { rules: ReturnType<typeof getRuleDefinitions>; map: Record<string, number>; settings: Record<string, string> } {
  return { rules: getRuleDefinitions(), map: getRulesMap(), settings: getSettings() };
}

export function searchFreePlayers(q: string, limit = 8): Array<{ id: number; name: string; position: string; number: number | null; avatarUrl: string | null }> {
  const term = `%${escapeLike(q.trim())}%`;
  return all<{ id: number; display_name: string; position: string; number: number | null; avatar_url: string | null }>(
    `SELECT p.id, p.display_name, p.position, p.number, COALESCE(p.avatar_url, u.avatar_url) AS avatar_url
     FROM players p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.user_id IS NOT NULL AND p.display_name LIKE ? ESCAPE '\\'
       AND NOT EXISTS (SELECT 1 FROM team_members tm WHERE tm.player_id = p.id AND tm.left_at IS NULL)
     ORDER BY p.display_name LIMIT ?`,
    term, limit,
  ).map((r) => ({ id: r.id, name: r.display_name, position: r.position, number: r.number, avatarUrl: r.avatar_url }));
}
