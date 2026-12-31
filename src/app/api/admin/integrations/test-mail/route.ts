import { route, ok, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { sendMail } from '@/lib/mailer';
import { logAudit } from '@/lib/audit';

/** Проверка почтовой интеграции из админки: отправляет тестовое письмо на email администратора. */
export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'integrations.manage');
  enforceRateLimit(`test-mail:${admin.id}`, 8, 10 * 60 * 1000, 'Слишком много тестовых отправок. Попробуйте позже.');
  const to = admin.email;
  const delivered = await sendMail({
    to,
    subject: 'Тестовое письмо с сайта TIME WREST',
    text: [
      'Это тестовое письмо с сайта футбольной лиги TIME WREST.',
      '',
      `Получатель: ${to}`,
      `Время: ${new Date().toISOString()}`,
      '',
      'Если вы получили это письмо на почту — интеграция писем (Resend) настроена и работает.',
      'Если письма нет во входящих — проверьте RESEND_API_KEY, MAIL_FROM (домен должен быть подтверждён в Resend) и папку «Спам».',
      '',
      'В любом случае копия письма сохранена в журнале писем сайта (таблица emails).',
    ].join('\n'),
    kind: 'test',
  });
  const message = delivered.delivered
    ? `Письмо отправлено через Resend на ${to}. Проверьте входящие и папку «Спам».`
    : `RESEND_API_KEY не задан или Resend вернул ошибку — письмо не ушло на реальную почту, но сохранено в журнале писем (таблица emails) для ${to}.`;
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'integration.test_mail', entityType: 'integration', entityId: null,
    summary: `Тест почты: ${delivered.delivered ? 'отправлено через Resend' : 'записано в журнал (outbox)'} на ${to}`,
    details: { to, delivered: delivered.delivered, mode: delivered.mode },
    ip: getIp(req),
  });
  return ok({ ok: delivered.delivered, delivered: delivered.delivered, mode: delivered.mode, to, message });
});
