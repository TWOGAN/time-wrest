import { get, run, withTx, all } from './db';
import { ApiError, badRequest, conflict, forbidden, notFound } from './errors';
import { nowIso } from './utils';

export const MAX_STARTERS = 6;
export const MAX_SUBS = 2;
export const MAX_ROSTER = MAX_STARTERS + MAX_SUBS;
export const MIN_ROSTER = 6;

export interface PlayerRow {
  id: number;
  userId: number | null;
  displayName: string;
  position: string;
  number: number | null;
  bio: string | null;
  avatarUrl: string | null;
}

export interface TeamRow {
  id: number;
  name: string;
  city: string | null;
  description: string | null;
  logoUrl: string | null;
  captainPlayerId: number | null;
  status: 'active' | 'disbanded';
  createdAt: string;
}

export function getPlayerByUserId(userId: number): PlayerRow | null {
  const r = get<{ id: number; user_id: number | null; display_name: string; position: string; number: number | null; bio: string | null; avatar_url: string | null }>(
    'SELECT id, user_id, display_name, position, number, bio, avatar_url FROM players WHERE user_id = ?',
    userId,
  );
  if (!r) return null;
  return { id: r.id, userId: r.user_id, displayName: r.display_name, position: r.position, number: r.number, bio: r.bio, avatarUrl: r.avatar_url };
}

export function getTeamById(teamId: number): TeamRow | null {
  const r = get<{ id: number; name: string; city: string | null; description: string | null; logo_url: string | null; captain_player_id: number | null; status: string; created_at: string }>(
    'SELECT id, name, city, description, logo_url, captain_player_id, status, created_at FROM teams WHERE id = ?',
    teamId,
  );
  if (!r) return null;
  return {
    id: r.id, name: r.name, city: r.city, description: r.description, logoUrl: r.logo_url,
    captainPlayerId: r.captain_player_id, status: r.status as TeamRow['status'], createdAt: r.created_at,
  };
}

export interface ActiveMembership {
  teamId: number;
  playerId: number;
  rosterRole: 'starter' | 'sub';
  isCaptain: boolean;
  joinedAt: string;
}

export function getActiveMembership(playerId: number): ActiveMembership | null {
  const r = get<{ team_id: number; player_id: number; roster_role: string; is_captain: number; joined_at: string }>(
    'SELECT team_id, player_id, roster_role, is_captain, joined_at FROM team_members WHERE player_id = ? AND left_at IS NULL',
    playerId,
  );
  if (!r) return null;
  return {
    teamId: r.team_id, playerId: r.player_id, rosterRole: r.roster_role as 'starter' | 'sub',
    isCaptain: !!r.is_captain, joinedAt: r.joined_at,
  };
}

function requirePlayer(userId: number): PlayerRow {
  const p = getPlayerByUserId(userId);
  if (!p) throw badRequest('Сначала активируйте игровой профиль (вкладка «Команда» в аккаунте).');
  return p;
}

function assertCaptain(player: PlayerRow, team: TeamRow): void {
  if (team.status !== 'active') throw badRequest('Команда расформирована.');
  if (team.captainPlayerId !== player.id) throw forbidden('Управлять командой может только её капитан.');
}

function rosterCounts(teamId: number): { total: number; starters: number; subs: number } {
  const rows = all<{ roster_role: string; c: number }>(
    "SELECT roster_role, COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL GROUP BY roster_role",
    teamId,
  );
  let starters = 0;
  let subs = 0;
  for (const r of rows) {
    if (r.roster_role === 'starter') starters = r.c;
    else subs = r.c;
  }
  return { total: starters + subs, starters, subs };
}

function cancelOtherPending(playerId: number, exceptTeamId?: number): void {
  const now = nowIso();
  if (exceptTeamId) {
    run(
      "UPDATE team_join_requests SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending' AND team_id <> ?",
      now, playerId, exceptTeamId,
    );
    run(
      "UPDATE team_invites SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending' AND team_id <> ?",
      now, playerId, exceptTeamId,
    );
  } else {
    run("UPDATE team_join_requests SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending'", now, playerId);
    run("UPDATE team_invites SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending'", now, playerId);
  }
}

function addMembership(teamId: number, playerId: number, role: 'starter' | 'sub'): void {
  const existing = get<{ id: number }>('SELECT id FROM team_members WHERE team_id = ? AND player_id = ?', teamId, playerId);
  if (existing) {
    run(
      'UPDATE team_members SET left_at = NULL, roster_role = ?, is_captain = 0, joined_at = ? WHERE id = ?',
      role, nowIso(), existing.id,
    );
  } else {
    run(
      'INSERT INTO team_members (team_id, player_id, roster_role, is_captain, joined_at) VALUES (?, ?, ?, 0, ?)',
      teamId, playerId, role, nowIso(),
    );
  }
}

function autoRole(teamId: number): 'starter' | 'sub' {
  const c = rosterCounts(teamId);
  if (c.total >= MAX_ROSTER) throw conflict('В команде уже максимум 8 игроков (6 основа + 2 запасных).');
  return c.starters < MAX_STARTERS ? 'starter' : 'sub';
}

// ── Создание и редактирование команды ────────────────────────────────────────

export function createTeamForUser(userId: number, input: { name: string; city?: string | null; description?: string | null }): number {
  return withTx(() => {
    const player = requirePlayer(userId);
    if (getActiveMembership(player.id)) throw conflict('Вы уже состоите в команде. Один игрок может быть только в одной команде одновременно.');
    const name = input.name.trim();
    if (name.length < 2 || name.length > 40) throw badRequest('Название команды — от 2 до 40 символов.');
    if (get('SELECT id FROM teams WHERE name = ? COLLATE NOCASE', name)) throw conflict('Команда с таким названием уже существует.');
    const now = nowIso();
    const r = run(
      "INSERT INTO teams (name, city, description, captain_player_id, created_by, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)",
      name, input.city?.trim() || null, input.description?.trim() || null, player.id, userId, now,
    );
    const teamId = r.lastInsertRowid;
    run(
      'INSERT INTO team_members (team_id, player_id, roster_role, is_captain, joined_at) VALUES (?, ?, ?, 1, ?)',
      teamId, player.id, 'starter', now,
    );
    cancelOtherPending(player.id);
    return teamId;
  });
}

export function updateTeamInfo(
  teamId: number,
  input: { name?: string; city?: string | null; description?: string | null; logoUrl?: string | null },
): void {
  withTx(() => {
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.length < 2 || name.length > 40) throw badRequest('Название команды — от 2 до 40 символов.');
      const dup = get<{ id: number }>('SELECT id FROM teams WHERE name = ? COLLATE NOCASE AND id <> ?', name, teamId);
      if (dup) throw conflict('Команда с таким названием уже существует.');
    }
    run(
      `UPDATE teams SET
         name = COALESCE(?, name),
         city = CASE WHEN ? THEN ? ELSE city END,
         description = CASE WHEN ? THEN ? ELSE description END,
         logo_url = CASE WHEN ? THEN ? ELSE logo_url END,
         updated_at = ?
       WHERE id = ?`,
      input.name !== undefined ? input.name.trim() : null,
      input.city !== undefined ? 1 : 0, input.city?.trim() || null,
      input.description !== undefined ? 1 : 0, input.description?.trim() || null,
      input.logoUrl !== undefined ? 1 : 0, input.logoUrl,
      nowIso(),
      teamId,
    );
  });
}

// ── Заявки на вступление ─────────────────────────────────────────────────────

export function sendJoinRequest(userId: number, teamId: number, message?: string | null): number {
  return withTx(() => {
    const player = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team || team.status !== 'active') throw notFound('Команда не найдена или расформирована.');
    if (getActiveMembership(player.id)) throw conflict('Вы уже состоите в команде. Сначала покиньте текущую команду.');
    const counts = rosterCounts(teamId);
    if (counts.total >= MAX_ROSTER) throw conflict('В команде уже 8 игроков — свободных мест нет.');
    if (get("SELECT id FROM team_join_requests WHERE team_id = ? AND player_id = ? AND status = 'pending'", teamId, player.id)) {
      throw conflict('Вы уже подали заявку в эту команду. Дождитесь ответа капитана.');
    }
    const invite = get<{ id: number }>("SELECT id FROM team_invites WHERE team_id = ? AND player_id = ? AND status = 'pending'", teamId, player.id);
    if (invite) throw conflict('У вас уже есть приглашение от этой команды — примите его во вкладке «Команда».');
    const r = run(
      "INSERT INTO team_join_requests (team_id, player_id, message, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
      teamId, player.id, message?.trim().slice(0, 300) || null, nowIso(),
    );
    return r.lastInsertRowid;
  });
}

export function decideJoinRequest(userId: number, requestId: number, action: 'approve' | 'reject'): { teamId: number; playerId: number } {
  return withTx(() => {
    const player = requirePlayer(userId);
    const req = get<{ id: number; team_id: number; player_id: number; status: string }>(
      'SELECT id, team_id, player_id, status FROM team_join_requests WHERE id = ?', requestId,
    );
    if (!req) throw notFound('Заявка не найдена.');
    const team = getTeamById(req.team_id);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(player, team);
    if (req.status !== 'pending') throw conflict('Заявка уже обработана.');
    const now = nowIso();
    if (action === 'reject') {
      run("UPDATE team_join_requests SET status = 'rejected', decided_at = ?, decided_by = ? WHERE id = ?", now, userId, req.id);
      return { teamId: req.team_id, playerId: req.player_id };
    }
    if (getActiveMembership(req.player_id)) throw conflict('Игрок уже состоит в другой команде.');
    const role = autoRole(req.team_id);
    addMembership(req.team_id, req.player_id, role);
    run("UPDATE team_join_requests SET status = 'approved', decided_at = ?, decided_by = ? WHERE id = ?", now, userId, req.id);
    cancelOtherPending(req.player_id);
    return { teamId: req.team_id, playerId: req.player_id };
  });
}

// ── Приглашения ──────────────────────────────────────────────────────────────

export function invitePlayer(userId: number, teamId: number, playerId: number): number {
  return withTx(() => {
    const captain = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(captain, team);
    const target = get<{ id: number }>('SELECT id FROM players WHERE id = ?', playerId);
    if (!target) throw notFound('Игрок не найден.');
    if (playerId === captain.id) throw badRequest('Вы уже капитан этой команды.');
    if (getActiveMembership(playerId)) throw conflict('Игрок уже состоит в команде.');
    if (rosterCounts(teamId).total >= MAX_ROSTER) throw conflict('В команде уже 8 игроков — пригласить некого.');
    if (get("SELECT id FROM team_invites WHERE team_id = ? AND player_id = ? AND status = 'pending'", teamId, playerId)) {
      throw conflict('Приглашение этому игроку уже отправлено.');
    }
    if (get("SELECT id FROM team_join_requests WHERE team_id = ? AND player_id = ? AND status = 'pending'", teamId, playerId)) {
      throw conflict('Игрок уже подал заявку в вашу команду — подтвердите её.');
    }
    const r = run(
      "INSERT INTO team_invites (team_id, player_id, status, created_at, created_by) VALUES (?, ?, 'pending', ?, ?)",
      teamId, playerId, nowIso(), userId,
    );
    return r.lastInsertRowid;
  });
}

export function respondInvite(userId: number, inviteId: number, action: 'accept' | 'decline'): { teamId: number } {
  return withTx(() => {
    const player = requirePlayer(userId);
    const inv = get<{ id: number; team_id: number; player_id: number; status: string }>(
      'SELECT id, team_id, player_id, status FROM team_invites WHERE id = ?', inviteId,
    );
    if (!inv) throw notFound('Приглашение не найдено.');
    if (inv.player_id !== player.id) throw forbidden('Это приглашение адресовано другому игроку.');
    if (inv.status !== 'pending') throw conflict('Приглашение уже обработано.');
    const now = nowIso();
    if (action === 'decline') {
      run("UPDATE team_invites SET status = 'declined', decided_at = ? WHERE id = ?", now, inv.id);
      return { teamId: inv.team_id };
    }
    const team = getTeamById(inv.team_id);
    if (!team || team.status !== 'active') throw conflict('Команда больше не существует.');
    if (getActiveMembership(player.id)) throw conflict('Вы уже состоите в команде. Один игрок может быть только в одной команде одновременно.');
    const role = autoRole(inv.team_id);
    addMembership(inv.team_id, player.id, role);
    run("UPDATE team_invites SET status = 'accepted', decided_at = ? WHERE id = ?", now, inv.id);
    cancelOtherPending(player.id);
    return { teamId: inv.team_id };
  });
}

// ── Управление составом ──────────────────────────────────────────────────────

export function excludeMember(userId: number, teamId: number, playerId: number): void {
  withTx(() => {
    const captain = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(captain, team);
    if (playerId === captain.id) throw badRequest('Капитан не может исключить себя. Передайте капитанство или покиньте команду.');
    const m = get<{ id: number }>('SELECT id FROM team_members WHERE team_id = ? AND player_id = ? AND left_at IS NULL', teamId, playerId);
    if (!m) throw notFound('Игрок не состоит в команде.');
    run('UPDATE team_members SET left_at = ?, is_captain = 0 WHERE id = ?', nowIso(), m.id);
  });
}

export function setMemberRole(userId: number, teamId: number, playerId: number, role: 'starter' | 'sub'): void {
  withTx(() => {
    const captain = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(captain, team);
    const m = get<{ id: number; roster_role: string }>(
      'SELECT id, roster_role FROM team_members WHERE team_id = ? AND player_id = ? AND left_at IS NULL', teamId, playerId,
    );
    if (!m) throw notFound('Игрок не состоит в команде.');
    if (m.roster_role === role) return;
    const c = rosterCounts(teamId);
    if (role === 'starter' && c.starters >= MAX_STARTERS) throw conflict('В основе уже 6 игроков. Переведите кого-то в запасные.');
    if (role === 'sub' && c.subs >= MAX_SUBS) throw conflict('В запасе уже 2 игрока. Переведите кого-то в основу.');
    run('UPDATE team_members SET roster_role = ? WHERE id = ?', role, m.id);
  });
}

export function transferCaptaincy(userId: number, teamId: number, newCaptainPlayerId: number): void {
  withTx(() => {
    const captain = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(captain, team);
    if (newCaptainPlayerId === captain.id) throw badRequest('Вы уже капитан.');
    const target = get<{ id: number }>(
      'SELECT id FROM team_members WHERE team_id = ? AND player_id = ? AND left_at IS NULL', teamId, newCaptainPlayerId,
    );
    if (!target) throw badRequest('Новый капитан должен быть игроком вашей команды.');
    run('UPDATE teams SET captain_player_id = ?, updated_at = ? WHERE id = ?', newCaptainPlayerId, nowIso(), teamId);
    run('UPDATE team_members SET is_captain = 0 WHERE team_id = ? AND is_captain = 1', teamId);
    run('UPDATE team_members SET is_captain = 1 WHERE team_id = ? AND player_id = ?', teamId, newCaptainPlayerId);
  });
}

export function disbandTeamInternal(teamId: number): void {
  const now = nowIso();
  run('UPDATE team_members SET left_at = ?, is_captain = 0 WHERE team_id = ? AND left_at IS NULL', now, teamId);
  run("UPDATE registrations SET status = 'cancelled', cancelled_at = ? WHERE team_id = ? AND status IN ('active','waitlist')", now, teamId);
  run("UPDATE teams SET status = 'disbanded', captain_player_id = NULL, updated_at = ? WHERE id = ?", now, teamId);
  run("UPDATE team_join_requests SET status = 'cancelled', decided_at = ? WHERE team_id = ? AND status = 'pending'", now, teamId);
  run("UPDATE team_invites SET status = 'cancelled', decided_at = ? WHERE team_id = ? AND status = 'pending'", now, teamId);
}

export function leaveTeam(userId: number, teamId: number): { disbanded: boolean } {
  return withTx(() => {
    const player = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    const m = get<{ id: number; is_captain: number }>(
      'SELECT id, is_captain FROM team_members WHERE team_id = ? AND player_id = ? AND left_at IS NULL', teamId, player.id,
    );
    if (!m) throw badRequest('Вы не состоите в этой команде.');
    if (m.is_captain) {
      const count = rosterCounts(teamId).total;
      if (count <= 1) {
        disbandTeamInternal(teamId);
        return { disbanded: true };
      }
      throw conflict('Вы капитан команды. Передайте капитанство другому игроку, чтобы покинуть команду.');
    }
    run('UPDATE team_members SET left_at = ? WHERE id = ?', nowIso(), m.id);
    return { disbanded: false };
  });
}

export function disbandTeamByCaptain(userId: number, teamId: number): void {
  withTx(() => {
    const player = requirePlayer(userId);
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    assertCaptain(player, team);
    const count = rosterCounts(teamId).total;
    if (count > 1) throw conflict('В команде есть другие игроки. Сначала исключите их или передайте капитанство.');
    disbandTeamInternal(teamId);
  });
}

export function adminDisbandTeam(teamId: number): void {
  withTx(() => {
    const team = getTeamById(teamId);
    if (!team) throw notFound('Команда не найдена.');
    if (team.status !== 'active') throw badRequest('Команда уже расформирована.');
    disbandTeamInternal(teamId);
  });
}

/** Исключение игрока администратором (капитан должен быть снят/заменён заранее). */
export function adminRemoveMember(teamId: number, playerId: number): void {
  withTx(() => {
    const m = get<{ id: number; is_captain: number }>(
      'SELECT id, is_captain FROM team_members WHERE team_id = ? AND player_id = ? AND left_at IS NULL', teamId, playerId,
    );
    if (!m) throw notFound('Игрок не состоит в команде.');
    if (m.is_captain) {
      const team = getTeamById(teamId);
      if (team) {
        const others = all<{ player_id: number; joined_at: string }>(
          'SELECT player_id, joined_at FROM team_members WHERE team_id = ? AND left_at IS NULL AND player_id <> ? ORDER BY joined_at ASC, player_id ASC',
          teamId, playerId,
        );
        if (others.length > 0) {
          // автоматически передаём капитанство самому старшему по вступлению игроку
          run('UPDATE teams SET captain_player_id = ?, updated_at = ? WHERE id = ?', others[0].player_id, nowIso(), teamId);
          run('UPDATE team_members SET is_captain = 0 WHERE team_id = ?', teamId);
          run('UPDATE team_members SET is_captain = 1 WHERE team_id = ? AND player_id = ?', teamId, others[0].player_id);
          run('UPDATE team_members SET left_at = ? WHERE id = ?', nowIso(), m.id);
          return;
        }
        disbandTeamInternal(teamId);
        return;
      }
    }
    run('UPDATE team_members SET left_at = ? WHERE id = ?', nowIso(), m.id);
  });
}

export function assertTeamCaptainOrAdmin(teamId: number, playerId: number | null, isAdmin: boolean): void {
  if (isAdmin) return;
  const team = getTeamById(teamId);
  if (!team) throw notFound('Команда не найдена.');
  if (!playerId || team.captainPlayerId !== playerId) throw new ApiError(403, 'Действие доступно только капитану команды.');
}
