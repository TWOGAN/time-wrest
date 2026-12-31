import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { sendVkNotification, vkConfigured, vkNotifyPeerId } from '@/lib/vk';
import { logAudit } from '@/lib/audit';

/** Проверка VK-интеграции из админки: отправляет тестовое сообщение получателю из настроек. */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'integrations.manage');
  enforceRateLimit(`test-vk:${admin.id}`, 8, 10 * 60 * 1000, 'Слишком много тестовых отправок. Попробуйте позже.');
  const target = vkNotifyPeerId();
  const res = await sendVkNotification('✅ Тестовое уведомление с сайта TIME WREST: связь с ВК работает.', 'test');
  let okFlag = res.ok;
  let message: string;
  if (res.ok) {
    message = `Сообщение отправлено в ВК (получатель: ${target}). Проверьте личные сообщения — обычно доставка занимает несколько секунд.`;
  } else if (res.skipped) {
    okFlag = false;
    message = 'VK_TOKEN не задан — сообщение не отправлено в ВК, а записано только в data/vk-notifications.log. Укажите токен сообщества в переменной окружения VK_TOKEN и перезапустите сервер.';
  } else {
    okFlag = false;
    message = `ВК не принял сообщение: ${res.error ?? 'неизвестная ошибка'}. Проверьте права токена («Сообщения сообщества»), получателя (${target}) и то, что получатель разрешил сообщения от сообщества.`;
  }
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'integration.test_vk', entityType: 'integration', entityId: null,
    summary: `Тест VK-уведомлений: ${okFlag ? 'отправлено' : 'не отправлено'} (${vkConfigured() ? 'токен задан' : 'токен не задан'}, контакт ${target})`,
    details: { ok: okFlag, skipped: res.skipped ?? false, error: res.error ?? null, target },
    ip: getIp(req),
  });
  return ok({ ok: okFlag, skipped: !!res.skipped, error: res.error ?? null, target, message });
});
