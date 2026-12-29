import { seedDatabase } from '../src/lib/seed';
import { closeDb } from '../src/lib/db';

try {
  seedDatabase({ reset: true });
} catch (err) {
  console.error('[seed] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
