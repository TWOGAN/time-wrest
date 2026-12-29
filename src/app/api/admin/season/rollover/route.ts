import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { ensureCurrentSeason, getCurrentSeason, rolloverSeason } from '@/lib/season';
import { formatDate } from '@/lib/format';

/** Досрочное завершение сезона: архив, награды, обнуление и запуск нового сезона (только суперадмин). */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'season.manage');
  const current = getCurrentSeason();
  if (!current) {
    const fresh = ensureCurrentSeason();
    return ok({ message: `Активного сезона не было — создан новый сезон «${fresh.name}».`, newSeasonName: fresh.name });
  }
  const res = rolloverSeason(current.id, { manual: true, adminId: admin.id, adminName: admin.displayName, ip: getIp(req) });
  return ok({
    message: `Сезон «${current.name}» архивирован. Чемпион: ${res.snapshot.awards.teams[0]?.name ?? '—'}. Запущен новый сезон «${res.newSeason.name}» (${formatDate(res.newSeason.startsAt)} — ${formatDate(res.newSeason.endsAt)}).`,
    archivedSeasonName: current.name,
    newSeasonName: res.newSeason.name,
    champion: res.snapshot.awards.teams[0]?.name ?? null,
    topPlayer: res.snapshot.awards.players[0]?.name ?? null,
  });
});
