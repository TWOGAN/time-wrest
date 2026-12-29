import { get, closeDb } from '../src/lib/db';
import { seedDatabase } from '../src/lib/seed';
import { seedScoringRules } from '../src/lib/settings';

/** Если база пустая — автоматически наполняет её демо-данными (удобно для первого запуска). */
try {
  const count = get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c ?? 0;
  if (count === 0) {
    console.log('[ensure-db] База пуста — выполняю первичное наполнение демо-данными…');
    seedDatabase({ reset: true });
  } else {
    seedScoringRules();
  }
} catch (err) {
  console.error('[ensure-db] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
