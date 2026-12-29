import { route } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { all, get } from '@/lib/db';

/** Выгрузка персональных данных пользователя (право на доступ, GDPR / 152-ФЗ). */
export const GET = route(async () => {
  const user = assertUser(await getSessionUser());
  const account = get<Record<string, unknown>>(
    'SELECT id, email, login, role, admin_level, display_name, avatar_url, birth_date, parental_consent, created_at, updated_at FROM users WHERE id = ?', user.id,
  );
  const player = get<Record<string, unknown>>('SELECT id, display_name, position, number, bio, avatar_url, created_at FROM players WHERE user_id = ?', user.id);
  const playerId = player ? (player.id as number) : -1;
  const memberships = all('SELECT tm.team_id, t.name AS team_name, tm.roster_role, tm.is_captain, tm.joined_at, tm.left_at FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.player_id = ?', playerId);
  const ratings = all('SELECT s.name AS season_name, pr.points, pr.matches, pr.goals, pr.assists, pr.mvp, pr.trophies FROM player_ratings pr JOIN seasons s ON s.id = pr.season_id WHERE pr.player_id = ?', playerId);
  const trophies = all('SELECT title, kind, place, awarded_at FROM trophies WHERE player_id = ?', playerId);
  const joinRequests = all('SELECT team_id, message, status, created_at FROM team_join_requests WHERE player_id = ?', playerId);
  const invites = all('SELECT team_id, status, created_at FROM team_invites WHERE player_id = ?', playerId);
  const likes = all('SELECT news_id, created_at FROM news_likes WHERE user_id = ?', user.id);
  const codes = all('SELECT created_at, used_at, revoked_at FROM admin_codes WHERE user_id = ?', user.id);
  const donations = all('SELECT public_id, amount, currency, status, created_at, paid_at FROM donations WHERE donor_email = ?', user.email);
  const payload = {
    exportedAt: new Date().toISOString(),
    note: 'Выгрузка персональных данных из сервиса «ТАЙМ ВРЕСТ». Пароли и секреты не включаются.',
    account, player,
    teamMemberships: memberships, ratings, trophies, joinRequests, invites, likes, adminCodeHistory: codes, donations,
  };
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="time-wrest-data-${user.id}.json"`,
      'Cache-Control': 'no-store',
    },
  });
});
