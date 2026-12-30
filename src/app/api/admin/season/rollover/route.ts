import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { getCurrentSeason, rolloverSeason } from '@/lib/season';
import { formatDate } from '@/lib/format';

/**
 * Завершение сезона администратором: архив, награды, обнуление показателей.
 * Следующий сезон создаётся в статусе «ожидает запуска» — его запускают отдельно
 * (кнопка «Запустить сезон» / POST /api/admin/season/start).
 */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'season.manage');
  const current = getCurrentSeason();
  if (!current) {
    return ok({ message: 'Активного сезона сейчас нет — завершать нечего. Запустите ожидающий сезон в разделе «Сезоны и архив».', noActive: true });
  }
  const res = rolloverSeason(current.id, { manual: true, adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({
    message: `Сезон «${current.name}» архивирован. Чемпион: ${res.snapshot.awards.teams[0]?.name ?? '—'}. Создан следующий сезон «${res.newSeason.name}» (${formatDate(res.newSeason.startsAt)} — ${formatDate(res.newSeason.endsAt)}) — запустите его кнопкой «Запустить сезон».`,
    archivedSeasonName: current.name,
    newSeasonName: res.newSeason.name,
    newSeasonId: res.newSeason.id,
    champion: res.snapshot.awards.teams[0]?.name ?? null,
    topPlayer: res.snapshot.awards.players[0]?.name ?? null,
  });
});
