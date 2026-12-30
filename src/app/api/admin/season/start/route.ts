import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { getCurrentSeason, getUpcomingSeason, startSeason, ensureCurrentSeason } from '@/lib/season';
import { conflict } from '@/lib/errors';
import { formatDate } from '@/lib/format';

/**
 * Запуск сезона администратором: переводит сезон из «ожидает запуска» в «активный»
 * (даты: сейчас → +3 месяца, дедлайны записи в режимы: +30 дней).
 * Если сезона, ожидающего запуска, ещё нет — создаёт следующий и сразу запускает его.
 */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'season.manage');
  let seasonId: number | null = null;
  try {
    const body = (await req.json()) as { seasonId?: unknown } | null;
    const n = Number(body?.seasonId);
    if (Number.isInteger(n) && n > 0) seasonId = n;
  } catch {
    /* тело не обязательно */
  }

  const active = getCurrentSeason();
  if (active) throw conflict(`Сейчас уже идёт сезон «${active.name}». Завершите его, чтобы запустить следующий.`);

  let target = seasonId ? null : getUpcomingSeason();
  if (seasonId) {
    // Проверка существования и статуса произойдёт внутри startSeason
  } else if (!target) {
    target = ensureCurrentSeason();
  }
  const id = seasonId ?? target!.id;
  const season = startSeason(id, { adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });

  return ok({
    message: `Сезон «${season.name}» запущен: ${formatDate(season.startsAt)} — ${formatDate(season.endsAt)}. Запись в «Игру» и «Рейтинговый» открыта на 30 дней.`,
    season: { id: season.id, name: season.name, startsAt: season.startsAt, endsAt: season.endsAt },
  });
});
