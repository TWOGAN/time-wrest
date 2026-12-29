import { closeDb, withTx } from '../src/lib/db';
import { ensureCurrentSeason, getCurrentSeason, rolloverSeason } from '../src/lib/season';
import { formatDate } from '../src/lib/utils';

/**
 * Проверка сезона: если срок текущего сезона истёк — архивирует его и запускает новый.
 * Флаг --force завершает текущий сезон досрочно.
 * Использование: npm run season:rollover [-- --force]
 */
try {
  const force = process.argv.includes('--force');
  if (force) {
    const current = getCurrentSeason();
    if (!current) {
      console.log('Активного сезона нет — создаю новый.');
      const s = ensureCurrentSeason();
      console.log(`Запущен сезон «${s.name}» (${formatDate(s.startsAt)} — ${formatDate(s.endsAt)}).`);
    } else {
      const res = rolloverSeason(current.id, { manual: true, adminName: 'CLI (--force)' });
      console.log(`Сезон «${current.name}» архивирован. Чемпион: ${res.snapshot.awards.teams[0]?.name ?? '—'}.`);
      console.log(`Запущен новый сезон «${res.newSeason.name}» (${formatDate(res.newSeason.startsAt)} — ${formatDate(res.newSeason.endsAt)}).`);
    }
  } else {
    const before = getCurrentSeason();
    const after = withTx(() => ensureCurrentSeason());
    if (before && before.id !== after.id) {
      console.log(`Сезон «${before.name}» автоматически архивирован. Запущен «${after.name}».`);
    } else {
      console.log(`Актуальный сезон: «${after.name}» (${formatDate(after.startsAt)} — ${formatDate(after.endsAt)}).`);
    }
  }
} catch (err) {
  console.error('[season] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
