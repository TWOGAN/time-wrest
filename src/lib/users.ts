import { all, get, run, withTx } from './db';
import { badRequest, conflict, forbidden, notFound } from './errors';
import { generateAdminCode, hashPassword, verifyPassword, bumpTokenVersion } from './auth';
import { disbandTeamInternal, getActiveMembership, getPlayerByUserId, getTeamById } from './teams';
import { randomToken, nowIso, POSITIONS } from './utils';

export function isStrongPassword(pw: string): boolean {
  return typeof pw === 'string' && pw.length >= 8 && pw.length <= 72 && /[A-Za-zА-Яа-яЁё]/.test(pw) && /\d/.test(pw);
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const LOGIN_RE = /^[a-zA-Z0-9._-]{3,32}$/;

export interface RegisterInput {
  role: 'guest' | 'player';
  email: string;
  password: string;
  displayName: string;
  birthDate?: string | null;
  parentalConsent?: boolean;
  position?: string | null;
}

export function ageAt(dateStr: string, at: Date = new Date()): number | null {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  let age = at.getUTCFullYear() - d.getUTCFullYear();
  const m = at.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && at.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export function registerUser(input: RegisterInput): { userId: number; playerId: number | null } {
  return withTx(() => {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw badRequest('Некорректный email.');
    const displayName = input.displayName.trim();
    if (displayName.length < 2 || displayName.length > 50) throw badRequest('Имя — от 2 до 50 символов.');
    if (!isStrongPassword(input.password)) throw badRequest('Пароль должен быть от 8 символов и содержать буквы и цифры.');
    if (get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', email)) {
      throw conflict('Пользователь с таким email уже зарегистрирован. Войдите или восстановите пароль.', { email: 'Email уже занят' });
    }
    let birthDate: string | null = null;
    let parentalConsent = 0;
    if (input.birthDate) {
      const d = new Date(input.birthDate);
      if (Number.isNaN(d.getTime())) throw badRequest('Некорректная дата рождения.');
      const age = ageAt(input.birthDate);
      if (age === null || age < 6 || age > 100) throw badRequest('Проверьте дату рождения.');
      birthDate = input.birthDate;
      if (age < 18) {
        if (!input.parentalConsent) {
          throw badRequest('Для игроков младше 18 лет требуется согласие родителей (законных представителей).');
        }
        parentalConsent = 1;
      }
    }
    const now = nowIso();
    const r = run(
      `INSERT INTO users (email, password_hash, role, display_name, birth_date, parental_consent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      email, hashPassword(input.password), input.role, displayName, birthDate, parentalConsent, now,
    );
    const userId = r.lastInsertRowid;
    let playerId: number | null = null;
    if (input.role === 'player') {
      const position = input.position && input.position in POSITIONS ? input.position : 'MID';
      const p = run(
        'INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, ?, ?, ?)',
        userId, displayName, position, now,
      );
      playerId = p.lastInsertRowid;
    }
    return { userId, playerId };
  });
}

/** Гость может «стать игроком» — создаём игровой профиль. */
export function ensurePlayerProfile(userId: number): number {
  return withTx(() => {
    const user = get<{ id: number; display_name: string }>('SELECT id, display_name FROM users WHERE id = ?', userId);
    if (!user) throw notFound('Пользователь не найден.');
    const existing = getPlayerByUserId(userId);
    if (existing) return existing.id;
    const r = run(
      "INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, ?, 'MID', ?)",
      userId, user.display_name, nowIso(),
    );
    return r.lastInsertRowid;
  });
}

export function getFullUser(userId: number): {
  id: number; email: string; login: string | null; role: string; adminLevel: string | null; displayName: string;
  avatarUrl: string | null; birthDate: string | null; parentalConsent: boolean; isBlocked: boolean; createdAt: string;
  passwordHash: string;
} | null {
  const r = get<{
    id: number; email: string; login: string | null; role: string; admin_level: string | null; display_name: string;
    avatar_url: string | null; birth_date: string | null; parental_consent: number; is_blocked: number; created_at: string;
    password_hash: string;
  }>('SELECT * FROM users WHERE id = ?', userId);
  if (!r) return null;
  return {
    id: r.id, email: r.email, login: r.login, role: r.role, adminLevel: r.admin_level, displayName: r.display_name,
    avatarUrl: r.avatar_url, birthDate: r.birth_date, parentalConsent: !!r.parental_consent, isBlocked: !!r.is_blocked,
    createdAt: r.created_at, passwordHash: r.password_hash,
  };
}

export function verifyUserPassword(userId: number, password: string): boolean {
  const u = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', userId);
  return !!u && verifyPassword(password, u.password_hash);
}

/** Смена пароля: все остальные сессии инвалидируются (token_version++). */
export function changePassword(userId: number, currentPassword: string, newPassword: string): number {
  if (!verifyUserPassword(userId, currentPassword)) throw badRequest('Текущий пароль указан неверно.', { currentPassword: 'Неверный пароль' });
  if (!isStrongPassword(newPassword)) throw badRequest('Новый пароль должен быть от 8 символов и содержать буквы и цифры.');
  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(newPassword), nowIso(), userId);
  return bumpTokenVersion(userId);
}

export interface ProfileUpdateInput {
  displayName?: string;
  avatarUrl?: string | null;
  birthDate?: string | null;
  parentalConsent?: boolean;
  position?: string;
  number?: number | null;
  bio?: string | null;
}

export function updateProfile(userId: number, input: ProfileUpdateInput): void {
  withTx(() => {
    const user = get<{ id: number; display_name: string }>('SELECT id, display_name FROM users WHERE id = ?', userId);
    if (!user) throw notFound('Пользователь не найден.');
    if (input.displayName !== undefined) {
      const name = input.displayName.trim();
      if (name.length < 2 || name.length > 50) throw badRequest('Имя — от 2 до 50 символов.');
      run('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?', name, nowIso(), userId);
    }
    if (input.avatarUrl !== undefined) {
      run('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?', input.avatarUrl, nowIso(), userId);
    }
    if (input.birthDate !== undefined) {
      if (input.birthDate) {
        const age = ageAt(input.birthDate);
        if (age === null || age < 6 || age > 100) throw badRequest('Проверьте дату рождения.');
        if (age < 18 && !input.parentalConsent) throw badRequest('Для несовершеннолетнего игрока нужно согласие родителей.');
        run('UPDATE users SET birth_date = ?, parental_consent = ?, updated_at = ? WHERE id = ?', input.birthDate, input.parentalConsent ? 1 : 0, nowIso(), userId);
      } else {
        run('UPDATE users SET birth_date = NULL, parental_consent = 0, updated_at = ? WHERE id = ?', nowIso(), userId);
      }
    }
    const player = getPlayerByUserId(userId);
    if (player) {
      const nextName = input.displayName !== undefined ? input.displayName.trim() : player.displayName;
      const position = input.position && input.position in POSITIONS ? input.position : player.position;
      const number = input.number !== undefined ? input.number : player.number;
      if (number != null && (!Number.isInteger(number) || number < 0 || number > 99)) throw badRequest('Игровой номер — от 0 до 99.');
      const bio = input.bio !== undefined ? input.bio?.trim().slice(0, 500) || null : player.bio;
      run(
        'UPDATE players SET display_name = ?, position = ?, number = ?, bio = ? WHERE id = ?',
        nextName, position, number, bio, player.id,
      );
    }
  });
}

/**
 * Полное удаление аккаунта (право на удаление данных). Спортивная история сохраняется
 * обезличенной (имя → «Удалённый игрок #N»), чтобы не разрушать статистику матчей.
 */
export function deleteUserAccount(userId: number): void {
  withTx(() => {
    const user = get<{ id: number; role: string; admin_level: string | null }>('SELECT id, role, admin_level FROM users WHERE id = ?', userId);
    if (!user) throw notFound('Пользователь не найден.');
    if (user.role === 'admin' && user.admin_level === 'superadmin') {
      const others = get<{ c: number }>(
        "SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND admin_level = 'superadmin' AND id <> ?", userId,
      )?.c ?? 0;
      if (others < 1) throw conflict('Нельзя удалить единственного суперадмина.');
    }
    const now = nowIso();
    const player = getPlayerByUserId(userId);
    if (player) {
      const m = getActiveMembership(player.id);
      if (m) {
        const team = getTeamById(m.teamId);
        if (team && team.captainPlayerId === player.id) {
          const others = get<{ c: number }>(
            'SELECT COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL AND player_id <> ?', team.id, player.id,
          )?.c ?? 0;
          if (others > 0) {
            throw conflict('Вы капитан команды. Передайте капитанство другому игроку, прежде чем удалять аккаунт.');
          }
          disbandTeamInternal(team.id);
        } else {
          run('UPDATE team_members SET left_at = ?, is_captain = 0 WHERE team_id = ? AND player_id = ? AND left_at IS NULL', now, m.teamId, player.id);
        }
      }
      run("UPDATE team_join_requests SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending'", now, player.id);
      run("UPDATE team_invites SET status = 'cancelled', decided_at = ? WHERE player_id = ? AND status = 'pending'", now, player.id);
      run(
        "UPDATE players SET user_id = NULL, display_name = ?, avatar_url = NULL, bio = NULL, number = NULL WHERE id = ?",
        `Удалённый игрок #${player.id}`, player.id,
      );
    }
    run('DELETE FROM users WHERE id = ?', userId);
  });
}

// ── Администрирование пользователей и сотрудников ────────────────────────────

export interface AdminCreateUserInput {
  role: 'guest' | 'player';
  email: string;
  password: string;
  displayName: string;
  position?: string | null;
}

export function adminCreateUser(input: AdminCreateUserInput): number {
  const res = registerUser({
    role: input.role, email: input.email, password: input.password, displayName: input.displayName,
    position: input.position,
  });
  return res.userId;
}

export function adminSetBlocked(userId: number, blocked: boolean): void {
  const u = get<{ id: number; role: string }>('SELECT id, role FROM users WHERE id = ?', userId);
  if (!u) throw notFound('Пользователь не найден.');
  run('UPDATE users SET is_blocked = ?, updated_at = ? WHERE id = ?', blocked ? 1 : 0, nowIso(), userId);
  if (blocked) run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', userId);
}

export interface CreateStaffInput {
  displayName: string;
  email: string;
  login: string;
  password?: string | null;
  adminLevel: 'superadmin' | 'admin' | 'moderator';
}

export function createStaff(
  input: CreateStaffInput,
  actor: { id: number; adminLevel: string | null },
): { userId: number; login: string; email: string; generatedPassword: string | null; code: string } {
  return withTx(() => {
    if (input.adminLevel === 'superadmin' && actor.adminLevel !== 'superadmin') {
      throw forbidden('Создавать суперадминов может только суперадмин.');
    }
    const email = input.email.trim().toLowerCase();
    const login = input.login.trim();
    if (!EMAIL_RE.test(email)) throw badRequest('Некорректный email.');
    if (!LOGIN_RE.test(login)) throw badRequest('Логин — от 3 до 32 символов: латиница, цифры, точка, дефис, подчёркивание.');
    if (get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', email)) throw conflict('Email уже используется.');
    if (get('SELECT id FROM users WHERE login = ? COLLATE NOCASE', login)) throw conflict('Логин уже занят.');
    const displayName = input.displayName.trim();
    if (displayName.length < 2 || displayName.length > 50) throw badRequest('Имя — от 2 до 50 символов.');
    let password = input.password?.trim() || '';
    let generatedPassword: string | null = null;
    if (!password) {
      generatedPassword = `${randomToken(4)}A1!`;
      password = generatedPassword;
    }
    if (!isStrongPassword(password)) throw badRequest('Пароль должен быть от 8 символов и содержать буквы и цифры.');
    const now = nowIso();
    const r = run(
      "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES (?, ?, ?, 'admin', ?, ?, ?)",
      email, login, hashPassword(password), input.adminLevel, displayName, now,
    );
    const userId = r.lastInsertRowid;
    const code = generateAdminCode(userId, actor.id);
    return { userId, login, email, generatedPassword, code };
  });
}

export function regenerateStaffCode(staffId: number, actor: { id: number; adminLevel: string | null }): string {
  const target = get<{ id: number; role: string; admin_level: string | null }>('SELECT id, role, admin_level FROM users WHERE id = ?', staffId);
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  if (target.admin_level === 'superadmin' && actor.adminLevel !== 'superadmin') {
    throw forbidden('Менять код суперадмина может только суперадмин.');
  }
  return generateAdminCode(staffId, actor.id);
}

export function updateStaffLevel(staffId: number, level: 'superadmin' | 'admin' | 'moderator', actor: { id: number; adminLevel: string | null }): void {
  const target = get<{ id: number; role: string; admin_level: string | null }>('SELECT id, role, admin_level FROM users WHERE id = ?', staffId);
  if (!target || target.role !== 'admin') throw notFound('Сотрудник не найден.');
  if (level === 'superadmin' && actor.adminLevel !== 'superadmin') throw forbidden('Назначать суперадминов может только суперадмин.');
  if (target.admin_level === 'superadmin' && actor.adminLevel !== 'superadmin') throw forbidden('Изменять суперадмина может только суперадмин.');
  if (target.id === actor.id && level !== 'superadmin' && target.admin_level === 'superadmin') {
    const others = get<{ c: number }>("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND admin_level='superadmin' AND id <> ?", actor.id)?.c ?? 0;
    if (others < 1) throw conflict('Нельзя понизить единственного суперадмина.');
  }
  run('UPDATE users SET admin_level = ?, updated_at = ? WHERE id = ?', level, nowIso(), staffId);
}

export function listStaff(): Array<{
  id: number; displayName: string; email: string; login: string | null; adminLevel: string | null; createdAt: string;
  codeActive: boolean; codeCreatedAt: string | null; codeUsedAt: string | null; isBlocked: boolean;
}> {
  const rows = all<{
    id: number; display_name: string; email: string; login: string | null; admin_level: string | null; created_at: string;
    is_blocked: number; code_created_at: string | null; code_used_at: string | null; code_revoked_at: string | null;
  }>(
    `SELECT u.id, u.display_name, u.email, u.login, u.admin_level, u.created_at, u.is_blocked,
            c.created_at AS code_created_at, c.used_at AS code_used_at, c.revoked_at AS code_revoked_at
     FROM users u
     LEFT JOIN admin_codes c ON c.id = (
       SELECT id FROM admin_codes WHERE user_id = u.id ORDER BY id DESC LIMIT 1
     )
     WHERE u.role = 'admin'
     ORDER BY CASE u.admin_level WHEN 'superadmin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.id ASC`,
  );
  return rows.map((r) => ({
    id: r.id, displayName: r.display_name, email: r.email, login: r.login, adminLevel: r.admin_level, createdAt: r.created_at,
    codeActive: !!r.code_created_at && !r.code_used_at && !r.code_revoked_at,
    codeCreatedAt: r.code_created_at, codeUsedAt: r.code_used_at, isBlocked: !!r.is_blocked,
  }));
}
