import fs from 'node:fs';
import path from 'node:path';
import { getDb, getDbPath, closeDb } from '../src/lib/db';

/**
 * Резервная копия SQLite-базы (безопасно на «живой» базе: VACUUM INTO).
 * Хранит последние 14 копий в каталоге backups/.
 * Использование: npm run backup   (рекомендуется в cron/планировщике, например раз в сутки)
 */
try {
  const db = getDb();
  const src = getDbPath();
  const backupsDir = process.env.BACKUP_DIR ? path.resolve(process.env.BACKUP_DIR) : path.join(process.cwd(), 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(backupsDir, `timewrest-${stamp}.db`);
  const escaped = target.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  console.log(`[backup] Резервная копия создана: ${target} (${(fs.statSync(target).size / 1024).toFixed(1)} КБ) из ${src}`);

  // Ротация: оставляем 14 самых свежих копий
  const files = fs.readdirSync(backupsDir).filter((f) => /^timewrest-.*\.db$/.test(f)).sort();
  while (files.length > 14) {
    const old = files.shift()!;
    fs.unlinkSync(path.join(backupsDir, old));
    console.log(`[backup] Удалена старая копия: ${old}`);
  }
} catch (err) {
  console.error('[backup] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
