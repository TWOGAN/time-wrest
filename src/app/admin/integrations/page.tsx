import fs from 'node:fs';
import path from 'node:path';
import { guardAdminPage } from '@/lib/admin-guard';
import { all, getDataDir } from '@/lib/db';
import { paymentProviderStatus } from '@/lib/payments';
import { vkConfigured, vkNotifyPeerId } from '@/lib/vk';
import { appUrl } from '@/lib/mailer';
import { IntegrationsPanel, type IntegrationsData } from '@/components/admin/IntegrationsPanel';

export const metadata = { title: 'Интеграции' };

interface VkLogEntry {
  ts?: string;
  type?: string;
  ok?: boolean;
  skipped?: boolean;
  error?: string;
  peerId?: string;
}

function readVkLog(): VkLogEntry[] {
  try {
    const file = path.join(getDataDir(), 'vk-notifications.log');
    if (!fs.existsSync(file)) return [];
    const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).filter(Boolean).slice(-6).reverse();
    return lines.map((line) => {
      try {
        const j = JSON.parse(line) as VkLogEntry;
        return { ts: j.ts, type: j.type, ok: j.ok, skipped: j.skipped, error: j.error, peerId: j.peerId };
      } catch {
        return { ts: line.slice(0, 80), ok: false, error: 'нечитаемая строка журнала' };
      }
    });
  } catch {
    return [];
  }
}

export default async function AdminIntegrationsPage() {
  const admin = await guardAdminPage('integrations.manage');
  const pay = paymentProviderStatus();
  const base = appUrl();
  const authSecret = process.env.AUTH_SECRET ?? '';
  const lastEmails = all<{ id: number; to_email: string; subject: string; kind: string | null; created_at: string }>(
    'SELECT id, to_email, subject, kind, created_at FROM emails ORDER BY id DESC LIMIT 6',
  ).map((e) => ({ id: e.id, to: e.to_email, subject: e.subject, kind: e.kind ?? 'generic', createdAt: e.created_at }));

  const data: IntegrationsData = {
    adminEmail: admin.email,
    vk: {
      tokenSet: vkConfigured(),
      target: vkNotifyPeerId(),
      groupId: (process.env.VK_GROUP_ID ?? '').trim(),
      apiVersion: (process.env.VK_API_VERSION ?? '5.199').trim() || '5.199',
      log: readVkLog(),
    },
    payments: {
      requested: pay.requested,
      active: pay.active,
      stripeReady: pay.stripeReady,
      yookassaReady: pay.yookassaReady,
      issues: pay.issues,
      webhooks: {
        yookassa: `${base}/api/payments/webhook/yookassa`,
        stripe: `${base}/api/payments/webhook/stripe`,
        demo: `${base}/api/payments/webhook/demo`,
      },
    },
    mail: {
      resendSet: !!process.env.RESEND_API_KEY?.trim(),
      from: process.env.MAIL_FROM || 'TIME WREST <no-reply@timewrest.ru>',
      lastEmails,
    },
    system: {
      appUrl: base,
      nodeEnv: process.env.NODE_ENV ?? 'development',
      authSecretSet: authSecret.length >= 32,
      authSecretLength: authSecret.length,
      cronSecretSet: !!process.env.CRON_SECRET?.trim(),
      cronUrl: `${base}/api/cron/season`,
      dataDir: getDataDir(),
      demoSeed: process.env.DEMO_SEED === 'true',
      demoHints: process.env.DEMO_HINTS === 'true',
      cookieSecureFalse: process.env.COOKIE_SECURE === 'false',
    },
  };

  return (
    <>
      <div className="admin-head">
        <div>
          <div className="eyebrow">Внешние сервисы</div>
          <h1 className="admin-title">Интеграции</h1>
          <div className="admin-sub">
            Состояние ВКонтакте, платежей, почты и системных переменных. Здесь видно, что уже работает, чего не хватает для реального режима,
            и можно отправить тестовое сообщение/письмо. Без ключей сайт продолжает работать в безопасном режиме: демо-оплата, письма в журнал, ВК-уведомления в лог.
          </div>
        </div>
      </div>
      <IntegrationsPanel data={data} />
    </>
  );
}
