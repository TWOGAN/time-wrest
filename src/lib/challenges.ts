import { all, get, run, withTx } from './db';
import { badRequest, conflict, forbidden, notFound } from './errors';
import { getCurrentSeason } from './season';
import { getActiveMembership, getPlayerByUserId, getTeamById, MIN_ROSTER } from './teams';
import { nowIso } from './utils';
import type {
  ChallengeModeSlug,
  ChallengeStatus,
  ChallengeTeamOption,
  TeamChallengeView,
  TeamMailItem,
} from './challenge-types';

interface ChallengeJoinRow {
  id: number;
  season_id: number;
  mode_id: number;
  mode_slug: string;
  mode_name: string;
  from_team_id: number;
  from_team_name: string;
  from_team_logo: string | null;
  to_team_id: number;
  to_team_name: string;
  to_team_logo: string | null;
  message: string | null;
  status: string;
  response_note: string | null;
  responded_at: string | null;
  responded_by_name: string | null;
  created_at: string;
}

const CHALLENGE_SELECT = `
  SELECT c.id, c.season_id, c.mode_id, mo.slug AS mode_slug, mo.name AS mode_name,
         c.from_team_id, ft.name AS from_team_name, ft.logo_url AS from_team_logo,
         c.to_team_id, tt.name AS to_team_name, tt.logo_url AS to_team_logo,
         c.message, c.status, c.response_note, c.responded_at,
         ru.display_name AS responded_by_name, c.created_at
  FROM team_challenges c
  JOIN modes mo ON mo.id = c.mode_id
  JOIN teams ft ON ft.id = c.from_team_id
  JOIN teams tt ON tt.id = c.to_team_id
  LEFT JOIN users ru ON ru.id = c.responded_by`;

function mapChallenge(r: ChallengeJoinRow, opts: { viewerTeamId?: number | null; isCaptain?: boolean } = {}): TeamChallengeView {
  const status = (['pending', 'accepted', 'declined', 'cancelled'].includes(r.status) ? r.status : 'pending') as ChallengeStatus;
  return {
    id: r.id,
    seasonId: r.season_id,
    modeId: r.mode_id,
    modeSlug: r.mode_slug,
    modeName: r.mode_name,
    fromTeamId: r.from_team_id,
    fromTeamName: r.from_team_name,
    fromTeamLogo: r.from_team_logo,
    toTeamId: r.to_team_id,
    toTeamName: r.to_team_name,
    toTeamLogo: r.to_team_logo,
    message: r.message,
    status,
    responseNote: r.response_note,
    respondedAt: r.responded_at,
    respondedByName: r.responded_by_name,
    createdAt: r.created_at,
    canRespond: !!opts.isCaptain && status === 'pending' && r.to_team_id === opts.viewerTeamId,
    canCancel: !!opts.isCaptain && status === 'pending' && r.from_team_id === opts.viewerTeamId,
  };
}

function rosterCount(teamId: number): number {
  return get<{ c: number }>('SELECT COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL', teamId)?.c ?? 0;
}

function requireActiveCaptain(userId: number): { playerId: number; teamId: number; teamName: string } {
  const player = getPlayerByUserId(userId);
  if (!player) throw badRequest('Нужен игровой профиль.');
  const membership = getActiveMembership(player.id);
  if (!membership) throw forbidden('Вы не состоите в команде.');
  const team = getTeamById(membership.teamId);
  if (!team || team.status !== 'active') throw badRequest('Команда не найдена.');
  if (team.captainPlayerId !== player.id) throw forbidden('Это действие доступно только капитану команды.');
  return { playerId: player.id, teamId: team.id, teamName: team.name };
}

export function getChallengeView(id: number, opts: { viewerTeamId?: number | null; isCaptain?: boolean } = {}): TeamChallengeView | null {
  const row = get<ChallengeJoinRow>(`${CHALLENGE_SELECT} WHERE c.id = ?`, id);
  return row ? mapChallenge(row, opts) : null;
}

/** Команды, которым можно бросить вызов (все активные, кроме своей — фильтр на клиенте/сервере). */
export function listChallengeTeams(excludeTeamId?: number | null): ChallengeTeamOption[] {
  const rows = all<{ id: number; name: string; city: string | null; logo_url: string | null; roster_count: number }>(
    `SELECT t.id, t.name, t.city, t.logo_url,
            (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS roster_count
     FROM teams t WHERE t.status = 'active' ORDER BY t.name COLLATE NOCASE ASC`,
  );
  return rows
    .filter((t) => t.id !== excludeTeamId)
    .map((t) => ({ id: t.id, name: t.name, city: t.city, logoUrl: t.logo_url, rosterCount: t.roster_count }));
}

/** Вызовы команды в сезоне (входящие и исходящие). */
export function listChallengesForTeam(teamId: number, seasonId: number, opts: { isCaptain?: boolean } = {}): TeamChallengeView[] {
  return all<ChallengeJoinRow>(
    `${CHALLENGE_SELECT}
     WHERE c.season_id = ? AND (c.from_team_id = ? OR c.to_team_id = ?)
     ORDER BY CASE c.status WHEN 'pending' THEN 0 ELSE 1 END, c.created_at DESC, c.id DESC
     LIMIT 40`,
    seasonId, teamId, teamId,
  ).map((r) => mapChallenge(r, { viewerTeamId: teamId, isCaptain: opts.isCaptain }));
}

export interface CreateChallengeResult {
  challenge: TeamChallengeView;
  toTeamName: string;
}

/** Капитан бросает вызов другой команде в режиме «Игра» или «Рейтинговый». */
export function createChallenge(
  userId: number,
  input: { modeSlug: ChallengeModeSlug; toTeamId: number; message?: string | null },
): CreateChallengeResult {
  return withTx(() => {
    const captain = requireActiveCaptain(userId);
    const season = getCurrentSeason();
    if (!season) throw conflict('Сезон ещё не запущен администратором. Вызовы команд откроются после старта сезона.');

    const mode = get<{ id: number; slug: string; name: string; is_active: number }>(
      'SELECT id, slug, name, is_active FROM modes WHERE slug = ?', input.modeSlug,
    );
    if (!mode || !mode.is_active || !['game', 'rating'].includes(mode.slug)) {
      throw badRequest('Бросить вызов команде можно только в режимах «Игра» и «Рейтинговый».');
    }

    const ownRoster = rosterCount(captain.teamId);
    if (ownRoster < MIN_ROSTER) {
      throw conflict(`В команде ${ownRoster} ${ownRoster === 1 ? 'игрок' : 'игрока'} — для вызова нужно минимум ${MIN_ROSTER} игроков (основа 6 + 2 запасных).`);
    }

    if (input.toTeamId === captain.teamId) throw badRequest('Нельзя бросить вызов своей команде.');
    const toTeam = getTeamById(input.toTeamId);
    if (!toTeam || toTeam.status !== 'active') throw notFound('Команда для вызова не найдена.');

    const dup = get<{ id: number }>(
      "SELECT id FROM team_challenges WHERE season_id = ? AND mode_id = ? AND from_team_id = ? AND to_team_id = ? AND status = 'pending'",
      season.id, mode.id, captain.teamId, toTeam.id,
    );
    if (dup) throw conflict(`Вы уже бросили вызов команде «${toTeam.name}» в этом режиме — дождитесь ответа.`);

    const message = input.message?.trim() || null;
    const now = nowIso();
    const r = run(
      `INSERT INTO team_challenges (season_id, mode_id, from_team_id, to_team_id, created_by, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      season.id, mode.id, captain.teamId, toTeam.id, userId, message, now,
    );
    const challengeId = r.lastInsertRowid;

    const body = [
      `Команда «${captain.teamName}» вызывает вас на матч в режиме «${mode.name}».`,
      message ? `Сообщение капитана: ${message}` : null,
      `Капитан вашей команды может принять вызов или отклонить его с указанием причины — ответ придёт команде «${captain.teamName}» в командную почту.`,
    ].filter((line): line is string => line !== null).join('\n\n');
    run(
      `INSERT INTO team_messages (team_id, kind, title, body, challenge_id, created_at) VALUES (?, 'challenge', ?, ?, ?, ?)`,
      toTeam.id, `Вызов на матч от «${captain.teamName}»`, body, challengeId, now,
    );

    return { challenge: getChallengeView(challengeId, { viewerTeamId: captain.teamId, isCaptain: true })!, toTeamName: toTeam.name };
  });
}

export interface RespondChallengeResult {
  status: ChallengeStatus;
  fromTeamName: string;
  toTeamName: string;
  responseNote: string | null;
}

/** Капитан приглашённой команды принимает или отклоняет вызов (для отказа причина обязательна). */
export function respondToChallenge(
  userId: number,
  challengeId: number,
  action: 'accept' | 'decline',
  note?: string | null,
): RespondChallengeResult {
  return withTx(() => {
    const captain = requireActiveCaptain(userId);
    const row = get<{ id: number; season_id: number; mode_id: number; from_team_id: number; to_team_id: number; status: string }>(
      'SELECT id, season_id, mode_id, from_team_id, to_team_id, status FROM team_challenges WHERE id = ?', challengeId,
    );
    if (!row) throw notFound('Вызов не найден.');
    if (row.to_team_id !== captain.teamId) throw forbidden('Ответить на вызов может только капитан команды, которой он адресован.');
    if (row.status !== 'pending') throw conflict('На этот вызов уже ответили или он отменён.');

    const season = getCurrentSeason();
    if (!season || season.id !== row.season_id) throw conflict('Сезон, в котором был отправлен вызов, уже завершён.');

    const trimmed = (note ?? '').trim();
    if (action === 'decline' && trimmed.length < 2) {
      throw badRequest('Напишите причину отказа — хотя бы пару слов.', { note: 'Укажите причину отказа' });
    }
    if (trimmed.length > 600) throw badRequest('Комментарий слишком длинный (максимум 600 символов).', { note: 'Максимум 600 символов' });

    if (action === 'accept') {
      const rc = rosterCount(captain.teamId);
      if (rc < MIN_ROSTER) {
        throw conflict(`В вашей команде ${rc} ${rc === 1 ? 'игрок' : 'игрока'} — чтобы принять вызов, нужно минимум ${MIN_ROSTER} игроков.`);
      }
    }

    const fromTeam = getTeamById(row.from_team_id);
    const mode = get<{ name: string }>('SELECT name FROM modes WHERE id = ?', row.mode_id);
    const fromName = fromTeam?.name ?? `Команда #${row.from_team_id}`;
    const modeName = mode?.name ?? 'Матч';
    const status: ChallengeStatus = action === 'accept' ? 'accepted' : 'declined';
    const now = nowIso();

    run(
      `UPDATE team_challenges SET status = ?, response_note = ?, responded_by = ?, responded_at = ?, updated_at = ? WHERE id = ?`,
      status, trimmed || null, userId, now, now, challengeId,
    );

    if (action === 'accept') {
      const body = [
        `Команда «${captain.teamName}» приняла вызов команды «${fromName}» на матч в режиме «${modeName}».`,
        trimmed ? `Комментарий соперника: ${trimmed}` : null,
        'Согласуйте дату и время матча; администратор лиги внесёт игру в расписание и статистику.',
      ].filter((line): line is string => line !== null).join('\n\n');
      run(
        `INSERT INTO team_messages (team_id, kind, title, body, challenge_id, created_at) VALUES (?, 'challenge_accepted', ?, ?, ?, ?)`,
        row.from_team_id, `Вызов принят: «${captain.teamName}»`, body, challengeId, now,
      );
    } else {
      const body = [
        `Команда «${captain.teamName}» отклонила вызов команды «${fromName}» на матч в режиме «${modeName}».`,
        `Причина: ${trimmed}`,
      ].join('\n\n');
      run(
        `INSERT INTO team_messages (team_id, kind, title, body, challenge_id, created_at) VALUES (?, 'challenge_declined', ?, ?, ?, ?)`,
        row.from_team_id, `Вызов отклонён: «${captain.teamName}»`, body, challengeId, now,
      );
    }

    return { status, fromTeamName: fromName, toTeamName: captain.teamName, responseNote: trimmed || null };
  });
}

/** Капитан бросавшей команды отменяет ещё не рассмотренный вызов. */
export function cancelChallenge(userId: number, challengeId: number): { toTeamName: string } {
  return withTx(() => {
    const captain = requireActiveCaptain(userId);
    const row = get<{ id: number; from_team_id: number; to_team_id: number; status: string; mode_id: number }>(
      'SELECT id, from_team_id, to_team_id, status, mode_id FROM team_challenges WHERE id = ?', challengeId,
    );
    if (!row) throw notFound('Вызов не найден.');
    if (row.from_team_id !== captain.teamId) throw forbidden('Отменить вызов может только капитан команды, которая его отправила.');
    if (row.status !== 'pending') throw conflict('Этот вызов уже нельзя отменить — на него ответили или он отменён.');

    const toTeam = getTeamById(row.to_team_id);
    const mode = get<{ name: string }>('SELECT name FROM modes WHERE id = ?', row.mode_id);
    const now = nowIso();
    run("UPDATE team_challenges SET status = 'cancelled', updated_at = ? WHERE id = ?", now, challengeId);
    run(
      `INSERT INTO team_messages (team_id, kind, title, body, challenge_id, created_at) VALUES (?, 'challenge_cancelled', ?, ?, ?, ?)`,
      row.to_team_id, `Вызов отменён: «${captain.teamName}»`,
      `Команда «${captain.teamName}» отменила свой вызов на матч в режиме «${mode?.name ?? 'Матч'}».`,
      challengeId, now,
    );
    return { toTeamName: toTeam?.name ?? `Команда #${row.to_team_id}` };
  });
}

interface MailJoinRow {
  id: number;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  c_id: number | null;
  c_season_id: number | null;
  c_mode_id: number | null;
  c_mode_slug: string | null;
  c_mode_name: string | null;
  c_from_team_id: number | null;
  c_from_team_name: string | null;
  c_from_team_logo: string | null;
  c_to_team_id: number | null;
  c_to_team_name: string | null;
  c_to_team_logo: string | null;
  c_message: string | null;
  c_status: string | null;
  c_response_note: string | null;
  c_responded_at: string | null;
  c_responded_by_name: string | null;
  c_created_at: string | null;
}

/** Единая командная почта: все сообщения команды (вызовы и ответы на них) видны каждому игроку состава. */
export function listTeamMessages(teamId: number, opts: { viewerIsCaptain?: boolean } = {}): TeamMailItem[] {
  const rows = all<MailJoinRow>(
    `SELECT m.id, m.kind, m.title, m.body, m.created_at,
            c.id AS c_id, c.season_id AS c_season_id, c.mode_id AS c_mode_id, mo.slug AS c_mode_slug, mo.name AS c_mode_name,
            c.from_team_id AS c_from_team_id, ft.name AS c_from_team_name, ft.logo_url AS c_from_team_logo,
            c.to_team_id AS c_to_team_id, tt.name AS c_to_team_name, tt.logo_url AS c_to_team_logo,
            c.message AS c_message, c.status AS c_status, c.response_note AS c_response_note,
            c.responded_at AS c_responded_at, ru.display_name AS c_responded_by_name, c.created_at AS c_created_at
     FROM team_messages m
     LEFT JOIN team_challenges c ON c.id = m.challenge_id
     LEFT JOIN modes mo ON mo.id = c.mode_id
     LEFT JOIN teams ft ON ft.id = c.from_team_id
     LEFT JOIN teams tt ON tt.id = c.to_team_id
     LEFT JOIN users ru ON ru.id = c.responded_by
     WHERE m.team_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT 60`,
    teamId,
  );
  return rows.map((r) => {
    const challenge: TeamChallengeView | null = r.c_id != null && r.c_from_team_id != null && r.c_to_team_id != null
      ? mapChallenge({
        id: r.c_id,
        season_id: r.c_season_id ?? 0,
        mode_id: r.c_mode_id ?? 0,
        mode_slug: r.c_mode_slug ?? '',
        mode_name: r.c_mode_name ?? '',
        from_team_id: r.c_from_team_id,
        from_team_name: r.c_from_team_name ?? '',
        from_team_logo: r.c_from_team_logo,
        to_team_id: r.c_to_team_id,
        to_team_name: r.c_to_team_name ?? '',
        to_team_logo: r.c_to_team_logo,
        message: r.c_message,
        status: r.c_status ?? 'pending',
        response_note: r.c_response_note,
        responded_at: r.c_responded_at,
        responded_by_name: r.c_responded_by_name,
        created_at: r.c_created_at ?? r.created_at,
      }, { viewerTeamId: teamId, isCaptain: !!opts.viewerIsCaptain })
      : null;
    return {
      id: r.id,
      kind: (['challenge', 'challenge_accepted', 'challenge_declined', 'challenge_cancelled', 'info'].includes(r.kind) ? r.kind : 'info') as TeamMailItem['kind'],
      title: r.title,
      body: r.body,
      createdAt: r.created_at,
      challenge,
    };
  });
}

/** Число непрочитанных сообщений командной почты для конкретного игрока команды. */
export function unreadTeamMailCount(teamId: number, playerId: number): number {
  return get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM team_messages m
     WHERE m.team_id = ? AND m.created_at > COALESCE((SELECT last_seen_at FROM team_mail_visits WHERE team_id = ? AND player_id = ?), '')`,
    teamId, teamId, playerId,
  )?.c ?? 0;
}

/** Отметить командную почту прочитанной для игрока (общий ящик при этом остаётся общим). */
export function markTeamMailSeen(teamId: number, playerId: number): void {
  run(
    `INSERT INTO team_mail_visits (team_id, player_id, last_seen_at) VALUES (?, ?, ?)
     ON CONFLICT(team_id, player_id) DO UPDATE SET last_seen_at = excluded.last_seen_at`,
    teamId, playerId, nowIso(),
  );
}
