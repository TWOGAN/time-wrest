import { closeDb, withTx } from '../src/lib/db';
import { ensureCurrentSeason, getCurrentSeason, getUpcomingSeason, rolloverSeason, startSeason } from '../src/lib/season';
import { formatDate } from '../src/lib/utils';

/**
 * Проверка сезона: если срок активного сезона истёк — архивирует его; следующий сезон
 * создаётся ожидающим запуска (запуск — администратором в админке).
 * Флаг --force завершает текущий сезон досрочно.
 * Флаг --start запускает ожидающий сезон (например, из cron/CLI).
 * Использование: npm run season:rollover [-- --force | --start]
 */
try {
  const force = process.argv.includes('--force');
  const start = process.argv.includes('--start');
  if (start) {
    const active = getCurrentSeason();
    if (active) {
      console.log(`Активный сезон уже идёт: «${active.name}» (${formatDate(active.startsAt)} — ${formatDate(active.endsAt)}).`);
    } else {
      const pending = getUpcomingSeason() ?? ensureCurrentSeason();
      const s = startSeason(pending.id, { adminName: 'CLI (--start)' });
      console.log(`Запущен сезон «${s.name}» (${formatDate(s.startsAt)} — ${formatDate(s.endsAt)}).`);
    }
  } else if (force) {
    const current = getCurrentSeason();
    if (!current) {
      const pending = getUpcomingSeason() ?? ensureCurrentSeason();
      console.log(`Активного сезона нет. Сезон «${pending.name}» ожидает запуска — запустите его в админке («Сезоны и архив») или командой npm run season:rollover -- --start.`);
    } else {
      const res = rolloverSeason(current.id, { manual: true, adminName: 'CLI (--force)' });
      console.log(`Сезон «${current.name}» архивирован. Чемпион: ${res.snapshot.awards.teams[0]?.name ?? '—'}.`);
      console.log(`Создан следующий сезон «${res.newSeason.name}» — он ожидает запуска (админка → «Сезоны и архив» → «Запустить сезон»).`);
    }
  } else {
    const before = getCurrentSeason();
    const after = withTx(() => ensureCurrentSeason());
    if (before && before.id !== after.id) {
      console.log(`Сезон «${before.name}» автоматически архивирован. Создан «${after.name}» — ожидает запуска администратором.`);
    } else if (after.status === 'active') {
      console.log(`Актуальный сезон: «${after.name}» (${formatDate(after.startsAt)} — ${formatDate(after.endsAt)}).`);
    } else {
      console.log(`Сезон «${after.name}» ожидает запуска — запустите его в админке («Сезоны и архив»).`);
    }
  }
} catch (err) {
  console.error('[season] Ошибка:', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
