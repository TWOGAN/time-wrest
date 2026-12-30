import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dropAllTables, exec, get, getDataDir, run } from './db';
import { SCHEMA_SQL } from './schema';
import { generateAdminCode, hashPassword } from './auth';
import { seedScoringRules, SETTING_DEFINITIONS } from './settings';
import { insertDefaultModes } from './default-modes';
import { ensureCurrentSeason } from './season';
import { addDays } from './utils';

/**
 * Чистый старт лиги: удаляет ВСЕ данные (игроков, команды, матчи, новости, спонсоров,
 * заявки, архивы сезонов, донаты, аудит и т. д.), пересоздаёт схему и наполняет только
 * необходимым для работы: коэффициенты и настройки по умолчанию, три режима,
 * сезон 1 (стартует сейчас) и один аккаунт администратора.
 */

export interface CleanLeagueOptions {
  adminLogin?: string;
  adminEmail?: string;
  adminName?: string;
  /** Явный пароль администратора (если не задан — сохраняется пароль существующего admin или генерируется новый) */
  adminPassword?: string;
  /** Принудительно сгенерировать новый пароль администратору */
  resetAdminPassword?: boolean;
  quiet?: boolean;
}

export interface CleanLeagueResult {
  adminLogin: string;
  adminEmail: string;
  adminName: string;
  /** Новый пароль, если он был сгенерирован или задан; null — если сохранён прежний пароль */
  adminPassword: string | null;
  adminCode: string;
  seasonName: string;
  seasonStartsAt: string;
  seasonEndsAt: string;
  credentialsText: string;
}

function generateStrongPassword(): string {
  for (;;) {
    const pwd = crypto.randomBytes(9).toString('base64url');
    if (/[A-Za-z]/.test(pwd) && /\d/.test(pwd)) return pwd;
  }
}

function cleanUploadsDir(): void {
  try {
    const uploads = path.join(getDataDir(), 'uploads');
    if (!fs.existsSync(uploads)) return;
    for (const name of fs.readdirSync(uploads)) {
      if (name.startsWith('.')) continue;
      fs.rmSync(path.join(uploads, name), { recursive: true, force: true });
    }
  } catch {
    /* не критично */
  }
}

export function cleanLeagueDatabase(opts: CleanLeagueOptions = {}): CleanLeagueResult {
  const log = (...args: unknown[]) => { if (!opts.quiet) console.log(...args); };

  // Пробуем сохранить доступ существующего главного администратора (логин admin или первого по id)
  let existing: { email: string; login: string; password_hash: string } | undefined;
  try {
    existing = get<{ email: string; login: string; password_hash: string }>(
      "SELECT email, login, password_hash FROM users WHERE role = 'admin' AND login IS NOT NULL ORDER BY CASE WHEN login = 'admin' THEN 0 ELSE 1 END, id LIMIT 1",
    );
  } catch {
    existing = undefined;
  }

  const login = (opts.adminLogin ?? existing?.login ?? 'admin').trim() || 'admin';
  const email = (opts.adminEmail ?? existing?.email ?? 'admin@timewrest.ru').trim().toLowerCase();
  const name = (opts.adminName ?? 'Администратор лиги').trim();
  const now = new Date();
  const nowIsoStr = now.toISOString();

  let passwordHash = existing?.password_hash ?? '';
  let newPassword: string | null = null;
  if (opts.adminPassword) {
    newPassword = opts.adminPassword;
    passwordHash = hashPassword(newPassword);
  } else if (!passwordHash || opts.resetAdminPassword) {
    newPassword = generateStrongPassword();
    passwordHash = hashPassword(newPassword);
  }

  // 1. Полная очистка БД и пересоздание схемы
  dropAllTables();
  exec(SCHEMA_SQL);

  // 2. Коэффициенты и настройки по умолчанию
  seedScoringRules();
  for (const def of SETTING_DEFINITIONS) {
    run('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)', def.key, def.defaultValue, nowIsoStr);
  }

  // 3. Три базовых режима (дедлайн записи — через 25 дней, администратор сможет изменить)
  insertDefaultModes(addDays(now, 25).toISOString());

  // 4. Единственный администратор
  const adminId = run(
    "INSERT INTO users (email, login, password_hash, role, admin_level, display_name, created_at) VALUES (?, ?, ?, 'admin', 'admin', ?, ?)",
    email, login, passwordHash, name, nowIsoStr,
  ).lastInsertRowid;
  const adminCode = generateAdminCode(adminId, null);

  // 5. Первый сезон стартует сейчас (3 месяца, название по календарю)
  const season = ensureCurrentSeason(now);

  // 6. Чистим загрузки пользователей и журнал ВК-уведомлений
  cleanUploadsDir();
  try {
    fs.rmSync(path.join(getDataDir(), 'vk-notifications.log'), { force: true });
  } catch {
    /* ignore */
  }

  const dateLabel = nowIsoStr.slice(0, 10);
  const passwordLine = newPassword ? newPassword : '(прежний пароль администратора — не менялся)';
  const credentialsText = [
    '╔══════════════════════════════════════════════════════════════════════╗',
    '║                 TIME WREST · ЧИСТЫЙ СТАРТ (релиз)                    ║',
    '╚══════════════════════════════════════════════════════════════════════╝',
    '',
    `Дата: ${dateLabel}`,
    'Демо-данные удалены: игроки, команды, матчи, турниры, новости, спонсоры, донаты, заявки, архив сезонов и журнал аудита.',
    `Создано: сезон «${season.name}» — ожидает запуска (админка → «Сезоны и архив» → «Запустить сезон»), 3 игровых режима, коэффициенты и настройки по умолчанию.`,
    '',
    'АДМИНИСТРАТОР (вход через «Работник»: сначала одноразовый код, затем логин и пароль):',
    `  логин:  ${login}`,
    `  email:  ${email}`,
    `  пароль: ${passwordLine}`,
    `  одноразовый код входа: ${adminCode}`,
    '',
    'Код одноразовый: после успешного входа он погашается. Новый код: npm run admin:code -- admin',
    'Смените пароль в личном кабинете после первого входа и не публикуйте этот файл.',
    '',
  ].join('\n');

  try {
    fs.writeFileSync(path.join(getDataDir(), 'seed-credentials.txt'), credentialsText, 'utf8');
  } catch {
    /* ignore */
  }

  log(`[clean] Чистый старт выполнен: удалены все демо-данные, создан «${season.name}» (ожидает запуска администратором), режимов: 3, администратор: ${login}.`);
  log(`[clean] Одноразовый код входа администратора: ${adminCode}`);
  if (newPassword) log(`[clean] Новый пароль администратора: ${newPassword}`);
  log('[clean] Данные для входа сохранены в data/seed-credentials.txt');

  return {
    adminLogin: login,
    adminEmail: email,
    adminName: name,
    adminPassword: newPassword,
    adminCode,
    seasonName: season.name,
    seasonStartsAt: season.startsAt,
    seasonEndsAt: season.endsAt,
    credentialsText,
  };
}
