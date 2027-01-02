import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Изолированная БД для теста сброса пароля администратором
const dbFile = path.join(os.tmpdir(), `tw-admin-reset-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const dataDir = path.join(os.tmpdir(), `tw-admin-reset-data-${Date.now()}-${Math.random().toString(36).slice(2)}`);
process.env.DB_PATH = dbFile;
process.env.DATA_DIR = dataDir;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-admin-reset-0123456789abcdef';

import { exec, get, run, closeDb } from '../../src/lib/db';
import { SCHEMA_SQL } from '../../src/lib/schema';
import { hashPassword, verifyPassword } from '../../src/lib/auth';
import { adminResetUserPassword, isStrongPassword } from '../../src/lib/users';

afterAll(() => {
  closeDb();
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('Сброс пароля пользователя администратором', () => {
  it('генерирует новый пароль, завершает сессии и отзывает ссылки сброса', () => {
    exec(SCHEMA_SQL);
    const now = new Date().toISOString();
    const adminId = run(
      "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES ('admin@test.local', 'admin', ?, 'admin', 'admin', 'Админ', ?)",
      hashPassword('AdminPass1'), now,
    ).lastInsertRowid;
    const userId = run(
      "INSERT INTO users (email, password_hash, role, display_name, token_version, created_at) VALUES ('user@test.local', ?, 'player', 'Игрок', 3, ?)",
      hashPassword('OldPass123'), now,
    ).lastInsertRowid;
    run("INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, 'h', ?, ?)", userId, now, now);
    const admBefore = get<{ password_hash: string; token_version: number }>('SELECT password_hash, token_version FROM users WHERE id = ?', adminId)!;

    const pwd = adminResetUserPassword(userId);
    expect(isStrongPassword(pwd)).toBe(true);
    expect(pwd).not.toBe('OldPass123');

    const row = get<{ password_hash: string; token_version: number }>('SELECT password_hash, token_version FROM users WHERE id = ?', userId)!;
    expect(verifyPassword(pwd, row.password_hash)).toBe(true);
    expect(verifyPassword('OldPass123', row.password_hash)).toBe(false);
    expect(row.token_version).toBe(4);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM password_resets WHERE user_id = ?', userId)!.c).toBe(0);

    // Администратор не затронут
    const adm = get<{ password_hash: string; token_version: number }>('SELECT password_hash, token_version FROM users WHERE id = ?', adminId)!;
    expect(adm.token_version).toBe(admBefore.token_version);
    expect(adm.password_hash).toBe(admBefore.password_hash);
    expect(verifyPassword('AdminPass1', adm.password_hash)).toBe(true);
  });

  it('бросает ошибку для несуществующего пользователя', () => {
    expect(() => adminResetUserPassword(999999)).toThrow();
  });
});
