import { get, closeDb } from '../src/lib/db';
import { seedDatabase } from '../src/lib/seed';
import { cleanLeagueDatabase } from '../src/lib/clean-start';
import { seedScoringRules } from '../src/lib/settings';

/**
 * Первичная инициализация пустой базы (вызывается predev и при старте в Docker/Render с AUTO_SEED=true).
 *  - локально / в development — демо-данные для разработки и тестов;
 *  - в production — чистый старт: пустая лига, сезон 1, режимы, настройки и один администратор
 *    (если явно не задано DEMO_SEED=true).
 * Для ручной очистки базы в любой момент: npm run clean
 */
try {
  const count = get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c ?? 0;
  if (count === 0) {
    const useDemo = process.env.DEMO_SEED === 'true' || process.env.NODE_ENV !== 'production';
    if (useDemo) {
      console.log('[ensure-db] База пуста — выполняю первичное наполнение демо-данными…');
      seedDatabase({ reset: true });
    } else {
      console.log('[ensure-db] База пуста — выполняю чистый старт (без демо-данных)…');
      const res = cleanLeagueDatabase({
        adminLogin: process.env.ADMIN_LOGIN?.trim() || undefined,
        adminEmail: process.env.ADMIN_EMAIL?.trim() || undefined,
        adminName: process.env.ADMIN_NAME?.trim() || undefined,
        adminPassword: process.env.ADMIN_PASSWORD?.trim() || undefined,
        resetAdminPassword: !process.env.ADMIN_PASSWORD?.trim(),
        quiet: false,
      });
      console.log(`[ensure-db] Чистый старт готов: «${res.seasonName}», администратор ${res.adminLogin}.`);
    }
  } else {
    seedScoringRules();
  }
} catch (err) {
  console.error('[ensure-db] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
