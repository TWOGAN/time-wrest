/**
 * Схема БД «TIME WREST» (SQLite через встроенный модуль node:sqlite).
 * Все сущности из ТЗ: users, players, teams, team_members, matches, match_events,
 * seasons, modes, tournaments, registrations, ratings, scoring_rules, news, likes,
 * sponsors, donations, admin_codes, audit_log + служебные таблицы.
 */
export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  login TEXT UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('guest','player','admin')),
  admin_level TEXT CHECK(admin_level IN ('superadmin','admin','moderator')),
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  birth_date TEXT,
  parental_consent INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 1,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  position TEXT NOT NULL DEFAULT 'MID' CHECK(position IN ('GK','DEF','MID','FWD')),
  number INTEGER,
  bio TEXT,
  avatar_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  city TEXT,
  description TEXT,
  logo_url TEXT,
  captain_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disbanded')),
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  roster_role TEXT NOT NULL DEFAULT 'starter' CHECK(roster_role IN ('starter','sub')),
  is_captain INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  left_at TEXT,
  UNIQUE(team_id, player_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_one_active_team
  ON team_members(player_id) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_members_team_active
  ON team_members(team_id) WHERE left_at IS NULL;

CREATE TABLE IF NOT EXISTS team_join_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_join_pending
  ON team_join_requests(team_id, player_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS team_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled')),
  created_at TEXT NOT NULL,
  decided_at TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invite_pending
  ON team_invites(team_id, player_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS seasons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('upcoming','active','archived')),
  archived_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS modes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT,
  description TEXT NOT NULL,
  schedule TEXT,
  slot_limit INTEGER NOT NULL DEFAULT 8,
  registration_deadline TEXT,
  prize_info TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tournaments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  month TEXT NOT NULL,
  description TEXT,
  registration_deadline TEXT NOT NULL,
  slot_limit INTEGER NOT NULL DEFAULT 8,
  status TEXT NOT NULL DEFAULT 'registration'
    CHECK(status IN ('upcoming','registration','ongoing','completed','cancelled')),
  prize_info TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode_id INTEGER NOT NULL REFERENCES modes(id) ON DELETE CASCADE,
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','waitlist','cancelled')),
  registered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  cancelled_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reg_mode_season ON registrations(mode_id, season_id, status);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  mode_id INTEGER NOT NULL REFERENCES modes(id),
  tournament_id INTEGER REFERENCES tournaments(id) ON DELETE SET NULL,
  home_team_id INTEGER NOT NULL REFERENCES teams(id),
  away_team_id INTEGER NOT NULL REFERENCES teams(id),
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  played_at TEXT NOT NULL,
  venue TEXT,
  video_url TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('scheduled','completed','cancelled')),
  mvp_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT,
  CHECK(home_team_id <> away_team_id)
);
CREATE INDEX IF NOT EXISTS idx_matches_season ON matches(season_id, status, deleted_at);

CREATE TABLE IF NOT EXISTS match_lineups (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  is_starter INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(match_id, player_id)
);

CREATE TABLE IF NOT EXISTS match_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('goal','assist','yellow','red')),
  minute INTEGER
);
CREATE INDEX IF NOT EXISTS idx_events_match ON match_events(match_id);

CREATE TABLE IF NOT EXISTS match_team_points (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL,
  points INTEGER NOT NULL,
  breakdown TEXT,
  PRIMARY KEY(match_id, team_id)
);

CREATE TABLE IF NOT EXISTS match_player_points (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL,
  points INTEGER NOT NULL,
  breakdown TEXT,
  PRIMARY KEY(match_id, player_id)
);

CREATE TABLE IF NOT EXISTS match_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  version INTEGER NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('create','update','rollback','delete')),
  snapshot TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_revisions_match ON match_revisions(match_id, version);

CREATE TABLE IF NOT EXISTS player_ratings (
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  points INTEGER NOT NULL DEFAULT 0,
  match_points INTEGER NOT NULL DEFAULT 0,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  goals INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  mvp INTEGER NOT NULL DEFAULT 0,
  clean_sheets INTEGER NOT NULL DEFAULT 0,
  yellow_cards INTEGER NOT NULL DEFAULT 0,
  red_cards INTEGER NOT NULL DEFAULT 0,
  trophies INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(season_id, player_id)
);
CREATE INDEX IF NOT EXISTS idx_player_ratings_points ON player_ratings(season_id, points DESC, goals DESC, assists DESC);

CREATE TABLE IF NOT EXISTS team_ratings (
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  points INTEGER NOT NULL DEFAULT 0,
  match_points INTEGER NOT NULL DEFAULT 0,
  bonus_points INTEGER NOT NULL DEFAULT 0,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  goals_for INTEGER NOT NULL DEFAULT 0,
  goals_against INTEGER NOT NULL DEFAULT 0,
  clean_sheets INTEGER NOT NULL DEFAULT 0,
  trophies INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(season_id, team_id)
);
CREATE INDEX IF NOT EXISTS idx_team_ratings_points ON team_ratings(season_id, points DESC);

CREATE TABLE IF NOT EXISTS tournament_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  place INTEGER NOT NULL CHECK(place IN (1,2,3)),
  team_id INTEGER NOT NULL REFERENCES teams(id),
  roster_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(tournament_id, place),
  UNIQUE(tournament_id, team_id)
);

CREATE TABLE IF NOT EXISTS trophies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('monthly_cup','season_award')),
  title TEXT NOT NULL,
  season_id INTEGER REFERENCES seasons(id) ON DELETE SET NULL,
  tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
  team_id INTEGER REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER REFERENCES players(id) ON DELETE CASCADE,
  place INTEGER,
  awarded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trophies_player ON trophies(player_id);
CREATE INDEX IF NOT EXISTS idx_trophies_team ON trophies(team_id);

CREATE TABLE IF NOT EXISTS season_archives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_id INTEGER NOT NULL UNIQUE REFERENCES seasons(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  archived_at TEXT NOT NULL,
  snapshot_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'news' CHECK(category IN ('news','announcement','match','event')),
  excerpt TEXT,
  body TEXT NOT NULL,
  image_url TEXT,
  link_url TEXT,
  link_label TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news(is_published, published_at DESC);

CREATE TABLE IF NOT EXISTS news_likes (
  news_id INTEGER NOT NULL REFERENCES news(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(news_id, user_id)
);

CREATE TABLE IF NOT EXISTS sponsors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'company' CHECK(kind IN ('company','person')),
  entity_type TEXT NOT NULL CHECK(entity_type IN ('team','player')),
  team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  logo_url TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'RUB',
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','hidden')),
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS sponsorship_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  applicant_name TEXT NOT NULL,
  company TEXT,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  target_type TEXT NOT NULL CHECK(target_type IN ('team','player')),
  target_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  target_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  duration_months INTEGER NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','negotiating','active','completed','rejected')),
  admin_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  processed_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT NOT NULL UNIQUE,
  donor_name TEXT,
  donor_email TEXT NOT NULL,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'RUB',
  message TEXT,
  target_type TEXT CHECK(target_type IN ('league','team','player')),
  target_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  target_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','refunded')),
  provider TEXT NOT NULL DEFAULT 'demo',
  provider_payment_id TEXT,
  receipt_sent_at TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS admin_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  used_at TEXT,
  revoked_at TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_codes_user ON admin_codes(user_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  admin_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  summary TEXT NOT NULL,
  details_json TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);

CREATE TABLE IF NOT EXISTS scoring_rules (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'player' CHECK(category IN ('player','team','match','tournament','rating')),
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visitor_id TEXT,
  necessary INTEGER NOT NULL DEFAULT 1,
  analytics INTEGER NOT NULL DEFAULT 0,
  marketing INTEGER NOT NULL DEFAULT 0,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS league_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  email TEXT,
  goal TEXT NOT NULL DEFAULT 'player' CHECK(goal IN ('player','team','other')),
  position TEXT CHECK(position IS NULL OR position IN ('GK','DEF','MID','FWD')),
  message TEXT,
  source TEXT NOT NULL DEFAULT 'site',
  consent_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','in_progress','accepted','rejected')),
  admin_note TEXT,
  processed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  processed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_league_applications_status ON league_applications(status, created_at DESC);

CREATE TABLE IF NOT EXISTS player_likes (
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_player_likes_player ON player_likes(player_id);

CREATE TABLE IF NOT EXISTS team_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  mode_id INTEGER NOT NULL REFERENCES modes(id) ON DELETE CASCADE,
  from_team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  to_team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled')),
  response_note TEXT,
  responded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  responded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_team_challenges_to ON team_challenges(to_team_id, status);
CREATE INDEX IF NOT EXISTS idx_team_challenges_from ON team_challenges(from_team_id, status);
CREATE INDEX IF NOT EXISTS idx_team_challenges_season ON team_challenges(season_id, mode_id);

CREATE TABLE IF NOT EXISTS team_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'info' CHECK(kind IN ('challenge','challenge_accepted','challenge_declined','challenge_cancelled','info')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  challenge_id INTEGER REFERENCES team_challenges(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_team_messages_team ON team_messages(team_id, created_at DESC);

CREATE TABLE IF NOT EXISTS team_mail_visits (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY (team_id, player_id)
);
`;
