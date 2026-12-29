import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { get, run } from './db';
import { nowIso, randomCode } from './utils';
import { forbidden, unauthorized, ApiError } from './errors';
import { hasPermission, isStaff, type Permission } from './permissions';

export const SESSION_COOKIE = 'tv_session';
export const STAFF_TICKET_COOKIE = 'tv_staff_ticket';
const BCRYPT_ROUNDS = 11;

// ── Секрет ───────────────────────────────────────────────────────────────────

const globalSecrets = globalThis as unknown as { __twEphemeralSecret?: string };

export function getAuthSecret(): string {
  const fromEnv = process.env.AUTH_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET не задан. Укажите секрет длиной не менее 32 символов в переменных окружения.');
  }
  if (!globalSecrets.__twEphemeralSecret) {
    globalSecrets.__twEphemeralSecret = crypto.randomBytes(48).toString('hex');
    console.warn('[auth] AUTH_SECRET не задан — используется временный секрет процесса (только для разработки).');
  }
  return globalSecrets.__twEphemeralSecret;
}

// ── Пароли (bcrypt) ──────────────────────────────────────────────────────────

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}

// ── Подписанные токены (JWT HS256) ───────────────────────────────────────────

function b64url(data: string | Buffer): string {
  return Buffer.from(data).toString('base64url');
}

function hmac(data: string): string {
  return crypto.createHmac('sha256', getAuthSecret()).update(data).digest('base64url');
}

export function signToken(payload: Record<string, unknown>, ttlSeconds: number): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  return `${header}.${body}.${hmac(`${header}.${body}`)}`;
}

export function verifyToken<T = Record<string, unknown>>(token: string | undefined | null): T | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = hmac(`${header}.${body}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & { exp?: number };
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// ── HMAC-хэши для одноразовых кодов/токенов ──────────────────────────────────

export function hmacHex(value: string): string {
  return crypto.createHmac('sha256', getAuthSecret()).update(value).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// ── Сессии ───────────────────────────────────────────────────────────────────

export interface SessionUser {
  id: number;
  email: string;
  login: string | null;
  role: 'guest' | 'player' | 'admin';
  adminLevel: 'superadmin' | 'admin' | 'moderator' | null;
  displayName: string;
  avatarUrl: string | null;
  birthDate: string | null;
  parentalConsent: boolean;
  tokenVersion: number;
  createdAt: string;
}

interface UserRow {
  id: number;
  email: string;
  login: string | null;
  role: string;
  admin_level: string | null;
  display_name: string;
  avatar_url: string | null;
  birth_date: string | null;
  parental_consent: number;
  token_version: number;
  is_blocked: number;
  created_at: string;
}

export function mapUserRow(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    login: row.login,
    role: row.role as SessionUser['role'],
    adminLevel: (row.admin_level as SessionUser['adminLevel']) ?? null,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    birthDate: row.birth_date,
    parentalConsent: !!row.parental_consent,
    tokenVersion: row.token_version,
    createdAt: row.created_at,
  };
}

function sessionTtlSeconds(): number {
  const days = Number(process.env.SESSION_TTL_DAYS ?? '7');
  return Math.max(1, Number.isFinite(days) ? days : 7) * 24 * 60 * 60;
}

/** Текущий пользователь по cookie сессии (кэшируется в пределах запроса). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    const payload = verifyToken<{ sub?: number; ver?: number; typ?: string }>(token);
    if (!payload || payload.typ !== 'session' || typeof payload.sub !== 'number') return null;
    const row = get<UserRow>(
      'SELECT id, email, login, role, admin_level, display_name, avatar_url, birth_date, parental_consent, token_version, is_blocked, created_at FROM users WHERE id = ?',
      payload.sub,
    );
    if (!row || row.is_blocked || row.token_version !== payload.ver) return null;
    return mapUserRow(row);
  } catch {
    return null;
  }
});

/**
 * Флаг Secure для cookie: в production всегда включён.
 * Переменная COOKIE_SECURE=false нужна только для локальной демонстрации по HTTP-туннелю/в локальной сети без TLS.
 */
function cookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export async function setSessionCookie(userId: number, tokenVersion: number): Promise<void> {
  const token = signToken({ sub: userId, ver: tokenVersion, typ: 'session' }, sessionTtlSeconds());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(),
    path: '/',
    maxAge: sessionTtlSeconds(),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: cookieSecure(), path: '/', maxAge: 0 });
}

export async function setStaffTicket(userId: number, tokenVersion: number, codeId: number): Promise<void> {
  const token = signToken({ sub: userId, ver: tokenVersion, codeId, typ: 'staff_ticket' }, 300);
  const jar = await cookies();
  jar.set(STAFF_TICKET_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(),
    path: '/',
    maxAge: 300,
  });
}

export async function getStaffTicket(): Promise<{ userId: number; ver: number; codeId: number } | null> {
  try {
    const jar = await cookies();
    const payload = verifyToken<{ sub?: number; ver?: number; codeId?: number; typ?: string }>(jar.get(STAFF_TICKET_COOKIE)?.value);
    if (!payload || payload.typ !== 'staff_ticket' || typeof payload.sub !== 'number' || typeof payload.ver !== 'number' || typeof payload.codeId !== 'number') return null;
    return { userId: payload.sub, ver: payload.ver, codeId: payload.codeId };
  } catch {
    return null;
  }
}

export async function clearStaffTicket(): Promise<void> {
  const jar = await cookies();
  jar.set(STAFF_TICKET_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: cookieSecure(), path: '/', maxAge: 0 });
}

/** Инвалидировать все сессии пользователя (смена пароля, «выйти со всех устройств»). */
export function bumpTokenVersion(userId: number): number {
  run('UPDATE users SET token_version = token_version + 1, updated_at = ? WHERE id = ?', nowIso(), userId);
  const row = get<{ token_version: number }>('SELECT token_version FROM users WHERE id = ?', userId);
  return row?.token_version ?? 1;
}

// ── Одноразовые коды работников ──────────────────────────────────────────────

export function normalizeAdminCode(code: string): string {
  const cleaned = code.trim().toUpperCase().replace(/\s+/g, '');
  return cleaned;
}

export function hashAdminCode(code: string): string {
  return hmacHex(`admin-code:${normalizeAdminCode(code)}`);
}

/**
 * Сгенерировать одноразовый код входа для сотрудника.
 * Все предыдущие неиспользованные коды сотрудника отзываются.
 */
export function generateAdminCode(userId: number, createdBy: number | null): string {
  const code = `TW-${randomCode(4)}-${randomCode(4)}`;
  const hash = hashAdminCode(code);
  run(
    'UPDATE admin_codes SET revoked_at = ? WHERE user_id = ? AND used_at IS NULL AND revoked_at IS NULL',
    nowIso(),
    userId,
  );
  run(
    'INSERT INTO admin_codes (user_id, code_hash, created_at, created_by) VALUES (?, ?, ?, ?)',
    userId,
    hash,
    nowIso(),
    createdBy,
  );
  return code;
}

export interface ActiveAdminCode {
  codeId: number;
  userId: number;
  tokenVersion: number;
  displayName: string;
  adminLevel: string;
}

/** Найти сотрудника по активному одноразовому коду (код ещё не использован и не отозван). */
export function findActiveAdminCode(code: string): ActiveAdminCode | null {
  const hash = hashAdminCode(code);
  const row = get<{
    code_id: number; user_id: number; token_version: number; display_name: string; admin_level: string | null;
  }>(
    `SELECT c.id AS code_id, u.id AS user_id, u.token_version, u.display_name, u.admin_level
     FROM admin_codes c JOIN users u ON u.id = c.user_id
     WHERE c.code_hash = ? AND c.used_at IS NULL AND c.revoked_at IS NULL
       AND (c.expires_at IS NULL OR c.expires_at > ?)
       AND u.role = 'admin' AND u.is_blocked = 0`,
    hash,
    nowIso(),
  );
  if (!row) return null;
  return {
    codeId: row.code_id,
    userId: row.user_id,
    tokenVersion: row.token_version,
    displayName: row.display_name,
    adminLevel: row.admin_level ?? 'admin',
  };
}

/** Погасить код (одноразовый). Возвращает true, если код действительно был активен. */
export function consumeAdminCode(codeId: number): boolean {
  const r = run('UPDATE admin_codes SET used_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL', nowIso(), codeId);
  return r.changes === 1;
}

// ── Проверки доступа для API ─────────────────────────────────────────────────

export function assertUser(user: SessionUser | null): SessionUser {
  if (!user) throw unauthorized();
  return user;
}

export function assertStaff(user: SessionUser | null): SessionUser {
  if (!user) throw unauthorized();
  if (!isStaff(user)) throw forbidden('Доступ только для сотрудников лиги.');
  return user;
}

export function assertPermission(user: SessionUser | null, perm: Permission): SessionUser {
  assertStaff(user);
  if (!hasPermission(user, perm)) throw forbidden();
  return user!;
}

export function assertRole(user: SessionUser | null, roles: Array<SessionUser['role']>): SessionUser {
  if (!user) throw unauthorized();
  if (!roles.includes(user.role)) throw new ApiError(403, 'Недостаточно прав для этого действия.');
  return user;
}
