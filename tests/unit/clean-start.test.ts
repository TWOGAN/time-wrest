import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Изолированная БД и каталог данных для тестов чистого старта
const dbFile = path.join(os.tmpdir(), `tw-clean-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
const dataDir = path.join(os.tmpdir(), `tw-clean-data-${Date.now()}-${Math.random().toString(36).slice(2)}`);
process.env.DB_PATH = dbFile;
process.env.DATA_DIR = dataDir;
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-clean-start-0123456789abcdef';

import { all, closeDb, get, run } from '../../src/lib/db';
import { hashPassword, verifyPassword } from '../../src/lib/auth';
import { cleanLeagueDatabase } from '../../src/lib/clean-start';
import { getCurrentSeason, startSeason } from '../../src/lib/season';

afterAll(() => {
  closeDb();
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

function seedDirtyDemoData(): void {
  const now = new Date().toISOString();
  const adminId = run(
    "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES ('old-admin@example.com', 'admin', ?, 'admin', 'admin', 'Старый Админ', ?)",
    hashPassword('OldPass123'), now,
  ).lastInsertRowid;
  run("INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES ('admin2@example.com', 'admin2', 'x', 'admin', 'admin', 'Второй Админ', ?)", now);
  const userId = run("INSERT INTO users (email, password_hash, role, display_name, created_at) VALUES ('player@example.com', 'x', 'player', 'Игрок', ?)", now).lastInsertRowid;
  const playerId = run("INSERT INTO players (user_id, display_name, position, created_at) VALUES (?, 'Игрок', 'MID', ?)", userId, now).lastInsertRowid;
  const teamId = run("INSERT INTO teams (name, city, created_by, created_at) VALUES ('Демо-команда', 'Москва', ?, ?)", userId, now).lastInsertRowid;
  run('INSERT INTO team_members (team_id, player_id, roster_role, is_captain, joined_at) VALUES (?, ?, ?, 1, ?)', teamId, playerId, 'starter', now);
  run("INSERT INTO seasons (name, slug, starts_at, ends_at, status, created_at) VALUES ('Старый сезон', 'old', ?, ?, 'archived', ?)", now, now, now);
  run("INSERT INTO news (slug, title, category, body, is_published, published_at, created_at) VALUES ('demo', 'Демо-новость', 'news', 'Текст', 1, ?, ?)", now, now);
  run("INSERT INTO league_applications (name, contact, goal, source, consent_at, status, created_at) VALUES ('Демо Заявитель', '+7 900 000-00-00', 'player', 'site', ?, 'new', ?)", now, now);
  run("INSERT INTO audit_log (admin_id, admin_name, action, summary, created_at) VALUES (?, 'Старый Админ', 'demo.action', 'Демо', ?)", adminId, now);
  run("INSERT INTO emails (to_email, subject, body, created_at) VALUES ('a@b.c', 'Тема', 'Текст', ?)", now);
  run("INSERT INTO settings (key, value, updated_at) VALUES ('currency', 'EUR', ?) ON CONFLICT(key) DO UPDATE SET value = 'EUR'", now);
  run("INSERT INTO scoring_rules (key, value, label, category, sort) VALUES ('goal_player', 999, 'Тест', 'player', 1) ON CONFLICT(key) DO UPDATE SET value = 999");
  const uploads = path.join(dataDir, 'uploads');
  fs.mkdirSync(path.join(uploads, 'news'), { recursive: true });
  fs.writeFileSync(path.join(uploads, 'news', 'demo.png'), 'x');
  fs.writeFileSync(path.join(dataDir, 'vk-notifications.log'), '{"demo":true}\n');
}

describe('Чистый старт лиги (удаление всех данных и сезон 1)', () => {
  it('удаляет все демо-данные, сохраняет администратора и создаёт сезон 1, режимы и настройки', () => {
    seedDirtyDemoData();
    const res = cleanLeagueDatabase({ quiet: true, resetAdminPassword: true });

    // Администратор: прежний логин/email, новый пароль
    expect(res.adminLogin).toBe('admin');
    expect(res.adminEmail).toBe('old-admin@example.com');
    expect(res.adminName).toBe('Администратор лиги');
    expect(res.adminPassword).toBeTruthy();
    expect(res.adminPassword).not.toBe('OldPass123');
    expect(res.adminCode).toMatch(/^TW-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const users = all<{ email: string; login: string; role: string; admin_level: string; display_name: string; password_hash: string }>('SELECT * FROM users');
    expect(users).toHaveLength(1);
    expect(users[0].login).toBe('admin');
    expect(users[0].role).toBe('admin');
    expect(users[0].admin_level).toBe('admin');
    expect(users[0].display_name).toBe('Администратор лиги');
    expect(verifyPassword(res.adminPassword!, users[0].password_hash)).toBe(true);
    expect(verifyPassword('OldPass123', users[0].password_hash)).toBe(false);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM admin_codes')?.c).toBe(1);

    // Все контентные таблицы пусты
    for (const table of ['players', 'teams', 'team_members', 'news', 'league_applications', 'audit_log', 'emails', 'sponsors', 'donations', 'matches', 'tournaments', 'season_archives', 'trophies', 'consent_log']) {
      expect(get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`)?.c, table).toBe(0);
    }

    // Сезон 1 стартует сейчас
    const seasons = all<{ id: number; name: string; slug: string; status: string }>('SELECT id, name, slug, status FROM seasons');
    expect(seasons).toHaveLength(1);
    expect(seasons[0].name).toMatch(/^Сезон 1 · /);
    expect(seasons[0].slug).toBe('season-1');
    // сезон создан, но ждёт запуска администратором
    expect(seasons[0].status).toBe('upcoming');
    expect(getCurrentSeason()).toBeNull();
    expect(res.seasonName).toBe(seasons[0].name);

    // Режимы
    const modes = all<{ slug: string; registration_deadline: string | null }>('SELECT slug, registration_deadline FROM modes ORDER BY sort');
    expect(modes.map((m) => m.slug)).toEqual(['game', 'rating', 'tournament']);
    expect(modes[0].registration_deadline).toBeTruthy();
    expect(modes[1].registration_deadline).toBeTruthy();
    expect(modes[2].registration_deadline).toBeNull();

    // Настройки и коэффициенты сброшены к значениям по умолчанию
    expect(get<{ value: string }>("SELECT value FROM settings WHERE key = 'currency'")?.value).toBe('RUB');
    expect(get<{ value: number }>("SELECT value FROM scoring_rules WHERE key = 'goal_player'")?.value).toBe(3);

    // Загрузки и журнал ВК очищены
    const uploadsDir = path.join(dataDir, 'uploads');
    expect(fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : []).toEqual([]);
    expect(fs.existsSync(path.join(dataDir, 'vk-notifications.log'))).toBe(false);
    expect(fs.readFileSync(path.join(dataDir, 'seed-credentials.txt'), 'utf8')).toContain('ЧИСТЫЙ СТАРТ');

    // запуск сезона администратором переводит его в активный и обновляет дедлайны режимов
    const started = startSeason(seasons[0].id, { adminName: 'Тест' });
    expect(started.status).toBe('active');
    expect(getCurrentSeason()?.id).toBe(seasons[0].id);
    expect(get<{ registration_deadline: string }>("SELECT registration_deadline FROM modes WHERE slug = 'game'")?.registration_deadline).toBeTruthy();
  });

  it('без --reset-password сохраняет прежний пароль администратора', () => {
    const res = cleanLeagueDatabase({ quiet: true });
    expect(res.adminPassword).toBeNull();
    expect(res.adminLogin).toBe('admin');
    expect(res.adminEmail).toBe('old-admin@example.com');
    const u = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE login = 'admin'");
    expect(u).toBeTruthy();
  });

  it('с явными параметрами создаёт администратора с указанными логином, email и паролем', () => {
    const res = cleanLeagueDatabase({ quiet: true, adminLogin: 'chief', adminEmail: 'Chief@Example.com', adminName: 'Руководитель лиги', adminPassword: 'Strongpass9' });
    expect(res.adminLogin).toBe('chief');
    expect(res.adminEmail).toBe('chief@example.com');
    expect(res.adminName).toBe('Руководитель лиги');
    expect(res.adminPassword).toBe('Strongpass9');
    const users = all<{ login: string; display_name: string; password_hash: string }>('SELECT login, display_name, password_hash FROM users');
    expect(users).toHaveLength(1);
    expect(users[0].login).toBe('chief');
    expect(verifyPassword('Strongpass9', users[0].password_hash)).toBe(true);
    expect(get<{ c: number }>('SELECT COUNT(*) AS c FROM seasons')?.c).toBe(1);
  });
});
