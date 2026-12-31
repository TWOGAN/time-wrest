'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle, CheckCircle2, Copy, CreditCard, Info, Loader2, Mail, MessageCircle, Plug, Send, Settings2,
} from 'lucide-react';
import { cn, formatDateTimeShort } from '@/lib/format';
import { apiCall } from '@/components/account/shared';

export interface IntegrationsData {
  adminEmail: string;
  vk: {
    tokenSet: boolean;
    target: string;
    groupId: string;
    apiVersion: string;
    log: Array<{ ts?: string; type?: string; ok?: boolean; skipped?: boolean; error?: string; peerId?: string }>;
  };
  payments: {
    requested: string;
    active: 'demo' | 'stripe' | 'yookassa';
    stripeReady: boolean;
    yookassaReady: boolean;
    issues: string[];
    webhooks: { yookassa: string; stripe: string; demo: string };
  };
  mail: {
    resendSet: boolean;
    from: string;
    lastEmails: Array<{ id: number; to: string; subject: string; kind: string; createdAt: string }>;
  };
  system: {
    appUrl: string;
    nodeEnv: string;
    authSecretSet: boolean;
    authSecretLength: number;
    cronSecretSet: boolean;
    cronUrl: string;
    dataDir: string;
    demoSeed: boolean;
    demoHints: boolean;
    cookieSecureFalse: boolean;
  };
}

interface TestResult {
  ok: boolean;
  text: string;
}

function CopyRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard может быть недоступен */ }
  }
  return (
    <div className="field" style={{ marginBottom: 0 }}>
      <div className="label">{label}</div>
      <div className="flex items-stretch gap-2">
        <code style={{ flex: '1 1 auto', minWidth: 0, padding: '0.55rem 0.7rem', border: '1px solid var(--border)', background: 'rgba(255,255,255,.03)', color: 'var(--silver-100)', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{value}</code>
        <button type="button" className="btn btn-outline btn-sm" onClick={copy} aria-label={`Скопировать: ${label}`}>
          {copied ? <CheckCircle2 size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Скопировано' : 'Копировать'}
        </button>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

function StatusTag({ ok, okLabel, failLabel, warn = false }: { ok: boolean; okLabel: string; failLabel: string; warn?: boolean }) {
  return (
    <span className={cn('tag', ok ? 'tag--green' : warn ? 'tag--amber' : 'tag--burgundy')}>
      {ok ? <CheckCircle2 size={12} aria-hidden="true" /> : <AlertCircle size={12} aria-hidden="true" />} {ok ? okLabel : failLabel}
    </span>
  );
}

export function IntegrationsPanel({ data }: { data: IntegrationsData }) {
  const [vkBusy, setVkBusy] = useState(false);
  const [mailBusy, setMailBusy] = useState(false);
  const [vkResult, setVkResult] = useState<TestResult | null>(null);
  const [mailResult, setMailResult] = useState<TestResult | null>(null);

  async function testVk() {
    setVkBusy(true);
    setVkResult(null);
    const res = await apiCall('/api/admin/integrations/test-vk', 'POST', {});
    setVkBusy(false);
    if (!res.ok) { setVkResult({ ok: false, text: res.error || 'Не удалось выполнить проверку.' }); return; }
    setVkResult({ ok: !!res.data.ok, text: String(res.data.message ?? '') });
  }

  async function testMail() {
    setMailBusy(true);
    setMailResult(null);
    const res = await apiCall('/api/admin/integrations/test-mail', 'POST', {});
    setMailBusy(false);
    if (!res.ok) { setMailResult({ ok: false, text: res.error || 'Не удалось выполнить проверку.' }); return; }
    setMailResult({ ok: !!res.data.ok, text: String(res.data.message ?? '') });
  }

  const payLabel = data.payments.active === 'demo' ? 'Демо-режим' : data.payments.active === 'yookassa' ? 'ЮKassa — реальные платежи' : 'Stripe — реальные платежи';

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* Сводка */}
      <div className="kpi-grid" data-testid="integrations-summary">
        <div className="kpi"><b>{data.vk.tokenSet ? 'ON' : 'LOG'}</b><span>ВКонтакте {data.vk.tokenSet ? '— токен задан' : '— только журнал'}</span></div>
        <div className="kpi"><b>{data.payments.active.toUpperCase()}</b><span>Платежи — {data.payments.active === 'demo' ? 'демо' : 'реальные'}</span></div>
        <div className="kpi"><b>{data.mail.resendSet ? 'RESEND' : 'OUTBOX'}</b><span>Почта {data.mail.resendSet ? '— Resend' : '— журнал писем'}</span></div>
        <div className="kpi"><b>{data.system.cronSecretSet ? 'ON' : 'OFF'}</b><span>Cron сезона</span></div>
      </div>

      {/* ВКонтакте */}
      <div className="admin-card" data-testid="integration-vk">
        <div className="admin-card__title">
          <MessageCircle size={17} aria-hidden="true" style={{ color: 'var(--blue-300)' }} /> ВКонтакте — уведомления о заявках, донатах и спонсорстве
          <StatusTag ok={data.vk.tokenSet} okLabel="Токен задан" failLabel="Токен не задан" warn />
        </div>
        <div className="grid grid-2" style={{ gap: '8px 20px', marginBottom: 12 }}>
          <div className="small"><span className="dim">VK_TOKEN: </span>{data.vk.tokenSet ? <strong style={{ color: 'var(--green-400)' }}>задан</strong> : <strong style={{ color: 'var(--amber-400)' }}>не задан</strong>}</div>
          <div className="small"><span className="dim">Получатель: </span><strong style={{ color: 'var(--silver-50)' }}>{data.vk.target}</strong></div>
          <div className="small"><span className="dim">VK_GROUP_ID: </span>{data.vk.groupId ? <strong style={{ color: 'var(--silver-50)' }}>{data.vk.groupId}</strong> : <span className="dim">не указан (необязательно)</span>}</div>
          <div className="small"><span className="dim">Версия API: </span><span className="mono">{data.vk.apiVersion}</span></div>
        </div>
        <p className="small muted" style={{ margin: '0 0 12px' }}>
          Получателя можно изменить в <Link href="/admin/rules" style={{ textDecoration: 'underline' }}>«Досье и правила» → «VK для уведомлений»</Link> (ID или ссылка на личную страницу ВК).
          {!data.vk.tokenSet && ' Пока токена нет, заявки и донаты всё равно сохраняются на сайте, а попытки отправки в ВК пишутся в data/vk-notifications.log.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void testVk()} disabled={vkBusy} data-testid="test-vk-btn">
            {vkBusy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />} Отправить тестовое сообщение в ВК
          </button>
          <Link href="/admin/rules" className="btn btn-outline btn-sm">Изменить получателя</Link>
          <Link href="/admin/applications" className="btn btn-ghost btn-sm">Заявки в лигу</Link>
        </div>
        {vkResult && (
          <div className={cn('alert', vkResult.ok ? 'alert--success' : 'alert--warn')} role="status" style={{ marginTop: 12, marginBottom: 0 }}>
            {vkResult.ok ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
            <span>{vkResult.text}</span>
          </div>
        )}
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--silver-50)' }}>Как включить реальную отправку в ВК (3 шага)</summary>
          <ol className="small muted" style={{ margin: '10px 0 0', paddingLeft: 20, lineHeight: 1.65 }}>
            <li>В сообществе ВК (или новом сообществе лиги) откройте <strong>Управление → Сообщения</strong> и включите «Сообщения сообщества».</li>
            <li>В <strong>Управление → Работа с API → Ключи доступа</strong> создайте ключ с правом «Сообщения сообщества» — это и есть <code>VK_TOKEN</code>.</li>
            <li>Впишите токен в переменную окружения <code>VK_TOKEN</code> (файл <code>.env.local</code> или панель хостинга) и перезапустите сервер. Получатель должен разрешить сообщения от сообщества (написать сообществу первым).</li>
          </ol>
        </details>
        {data.vk.log.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="label">Последние попытки отправки (data/vk-notifications.log)</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Время</th><th>Тип</th><th>Итог</th><th>Получатель</th><th>Ошибка</th></tr></thead>
                <tbody>
                  {data.vk.log.map((l, i) => (
                    <tr key={i}>
                      <td className="nowrap small">{l.ts ? formatDateTimeShort(l.ts) : '—'}</td>
                      <td className="small">{l.type ?? '—'}</td>
                      <td className="small">{l.ok ? <span className="tag tag--green">отправлено</span> : <span className="tag tag--amber">{l.skipped ? 'пропущено' : 'ошибка'}</span>}</td>
                      <td className="small mono">{l.peerId ?? '—'}</td>
                      <td className="small muted">{l.error ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Платежи */}
      <div className="admin-card" data-testid="integration-payments">
        <div className="admin-card__title">
          <CreditCard size={17} aria-hidden="true" style={{ color: 'var(--burgundy-300)' }} /> Платежи — донаты и спонсорство
          <span className={cn('tag', data.payments.active === 'demo' ? 'tag--amber' : 'tag--green')}>{payLabel}</span>
        </div>
        {data.payments.issues.map((issue) => (
          <div key={issue} className="alert alert--warn" style={{ marginBottom: 10 }}><AlertCircle size={17} aria-hidden="true" /><span>{issue}</span></div>
        ))}
        <div className="grid grid-2" style={{ gap: '8px 20px', marginBottom: 12 }}>
          <div className="small"><span className="dim">PAYMENT_PROVIDER: </span><span className="mono">{data.payments.requested}</span> → активен <strong style={{ color: 'var(--silver-50)' }}>{data.payments.active}</strong></div>
          <div className="small"><span className="dim">ЮKassa (YOOKASSA_SHOP_ID + YOOKASSA_SECRET_KEY): </span>{data.payments.yookassaReady ? <strong style={{ color: 'var(--green-400)' }}>ключи заданы</strong> : <span className="dim">не заданы</span>}</div>
          <div className="small"><span className="dim">Stripe (STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET): </span>{data.payments.stripeReady ? <strong style={{ color: 'var(--green-400)' }}>ключи заданы</strong> : <span className="dim">не заданы</span>}</div>
          <div className="small"><span className="dim">Демо-режим: </span><strong style={{ color: 'var(--silver-50)' }}>всегда доступен без ключей</strong></div>
        </div>
        {data.payments.active === 'demo' ? (
          <div className="alert alert--info" style={{ marginBottom: 12 }}>
            <Info size={17} aria-hidden="true" />
            <span>
              Сейчас включён <strong>демо-режим</strong>: форма доната работает полностью (создание платежа → страница оплаты → кнопка «Оплатить (демо)» → чек на email/в журнал),
              но реальные деньги не списываются. Для реальных платежей подключите <strong>ЮKassa</strong> (рекомендуется для РФ) или Stripe — ключи берутся в личном кабинете провайдера.
            </span>
          </div>
        ) : (
          <div className="alert alert--success" style={{ marginBottom: 12 }}>
            <CheckCircle2 size={17} aria-hidden="true" />
            <span>Включён реальный провайдер <strong>{data.payments.active === 'yookassa' ? 'ЮKassa' : 'Stripe'}</strong>. После оплаты статус доната подтверждается только через webhook (подпись/перепроверка через API), кнопка демо-оплаты отключена.</span>
          </div>
        )}
        <div style={{ display: 'grid', gap: 10 }}>
          <CopyRow
            label="Webhook ЮKassa (HTTP-уведомления в личном кабинете ЮKassa)"
            value={data.payments.webhooks.yookassa}
            hint="События: payment.succeeded и payment.canceled. Для PAYMENT_PROVIDER=yookassa задайте YOOKASSA_SHOP_ID (shopId) и YOOKASSA_SECRET_KEY (секретный ключ) в окружении и перезапустите сервер."
          />
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--silver-50)' }}>Stripe и демо-webhook (для справки)</summary>
            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
              <CopyRow label="Webhook Stripe (событие checkout.session.completed)" value={data.payments.webhooks.stripe} hint="Нужны STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET и PAYMENT_PROVIDER=stripe." />
              <CopyRow label="Демо-webhook (проверка подписи x-demo-signature)" value={data.payments.webhooks.demo} hint="Используется тестами и примером проверки HMAC-подписи (PAYMENT_WEBHOOK_SECRET)." />
            </div>
          </details>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--silver-50)' }}>Как включить ЮKassa (реальные платежи в РФ)</summary>
            <ol className="small muted" style={{ margin: '10px 0 0', paddingLeft: 20, lineHeight: 1.65 }}>
              <li>Зарегистрируйте магазин в ЮKassa (<code>yookassa.ru</code>), подключите приём платежей (карты, СБП).</li>
              <li>В личном кабинете: <strong>Интеграция → Ключи API</strong> — скопируйте <code>shopId</code> и <code>секретный ключ</code>.</li>
              <li>В окружении задайте: <code>PAYMENT_PROVIDER=yookassa</code>, <code>YOOKASSA_SHOP_ID=…</code>, <code>YOOKASSA_SECRET_KEY=…</code> и перезапустите сервер. В <code>.env.local</code> уже есть заготовки этих переменных.</li>
              <li>В настройках магазина ЮKassa укажите <strong>HTTP-уведомления</strong> на адрес выше (события payment.succeeded, payment.canceled).</li>
              <li>Сделайте тестовый донат на сайте: после оплаты ЮKassa пришлёт webhook, сайт перепроверит платёж через API ЮKassa и отправит чек на email.</li>
            </ol>
          </details>
        </div>
      </div>

      {/* Почта */}
      <div className="admin-card" data-testid="integration-mail">
        <div className="admin-card__title">
          <Mail size={17} aria-hidden="true" style={{ color: 'var(--accent)' }} /> Почта — чеки, восстановление пароля, уведомления
          <StatusTag ok={data.mail.resendSet} okLabel="Resend — отправка" failLabel="Журнал писем" warn />
        </div>
        <div className="grid grid-2" style={{ gap: '8px 20px', marginBottom: 12 }}>
          <div className="small"><span className="dim">RESEND_API_KEY: </span>{data.mail.resendSet ? <strong style={{ color: 'var(--green-400)' }}>задан</strong> : <strong style={{ color: 'var(--amber-400)' }}>не задан</strong>}</div>
          <div className="small"><span className="dim">Отправитель (MAIL_FROM): </span><span className="mono" style={{ overflowWrap: 'anywhere' }}>{data.mail.from}</span></div>
        </div>
        <p className="small muted" style={{ margin: '0 0 12px' }}>
          Все письма в любом случае сохраняются в журнале писем (таблица <code>emails</code>). При заданном <code>RESEND_API_KEY</code> они дополнительно отправляются через Resend
          (домен отправителя <code>MAIL_FROM</code> должен быть подтверждён в Resend).
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void testMail()} disabled={mailBusy} data-testid="test-mail-btn">
            {mailBusy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Mail size={15} aria-hidden="true" />} Отправить тестовое письмо
          </button>
          <span className="tiny dim">Получатель: {data.adminEmail}</span>
        </div>
        {mailResult && (
          <div className={cn('alert', mailResult.ok ? 'alert--success' : 'alert--warn')} role="status" style={{ marginTop: 12, marginBottom: 0 }}>
            {mailResult.ok ? <CheckCircle2 size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
            <span>{mailResult.text}</span>
          </div>
        )}
        {data.mail.lastEmails.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="label">Последние письма в журнале</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Время</th><th>Кому</th><th>Тема</th><th>Тип</th></tr></thead>
                <tbody>
                  {data.mail.lastEmails.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap small">{formatDateTimeShort(e.createdAt)}</td>
                      <td className="small">{e.to}</td>
                      <td className="small">{e.subject}</td>
                      <td className="small muted">{e.kind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--silver-50)' }}>Как включить реальную отправку писем (Resend)</summary>
          <ol className="small muted" style={{ margin: '10px 0 0', paddingLeft: 20, lineHeight: 1.65 }}>
            <li>Зарегистрируйтесь в Resend (<code>resend.com</code>) и добавьте домен отправителя (например, <code>timewrest.ru</code>), подтвердив DNS-записи.</li>
            <li>Создайте API-ключ и впишите его в <code>RESEND_API_KEY</code>; при необходимости поправьте <code>MAIL_FROM</code> (например, <code>TIME WREST &lt;no-reply@ваш-домен&gt;</code>).</li>
            <li>Перезапустите сервер и нажмите «Отправить тестовое письмо» — письмо должно прийти на почту администратора.</li>
          </ol>
        </details>
      </div>

      {/* Система */}
      <div className="admin-card" data-testid="integration-system">
        <div className="admin-card__title"><Settings2 size={17} aria-hidden="true" style={{ color: 'var(--silver-300)' }} /> Система и служебные адреса</div>
        <div className="grid grid-2" style={{ gap: '8px 20px', marginBottom: 12 }}>
          <div className="small"><span className="dim">AUTH_SECRET: </span>{data.system.authSecretSet ? <strong style={{ color: 'var(--green-400)' }}>задан ({data.system.authSecretLength} симв.)</strong> : <strong style={{ color: 'var(--burgundy-400)' }}>не задан / короче 32 символов</strong>}</div>
          <div className="small"><span className="dim">APP_URL: </span><span className="mono">{data.system.appUrl}</span></div>
          <div className="small"><span className="dim">NODE_ENV: </span><span className="mono">{data.system.nodeEnv}</span></div>
          <div className="small"><span className="dim">CRON_SECRET: </span>{data.system.cronSecretSet ? <strong style={{ color: 'var(--green-400)' }}>задан</strong> : <span className="dim">не задан</span>}</div>
          <div className="small"><span className="dim">DATA_DIR: </span><span className="mono" style={{ overflowWrap: 'anywhere' }}>{data.system.dataDir}</span></div>
          <div className="small"><span className="dim">Флаги: </span>DEMO_SEED={String(data.system.demoSeed)}, DEMO_HINTS={String(data.system.demoHints)}, COOKIE_SECURE=false: {String(data.system.cookieSecureFalse)}</div>
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          <CopyRow label="Cron-задача сезона (POST, заголовок x-cron-secret: CRON_SECRET)" value={data.system.cronUrl} hint="Завершает истёкший сезон и создаёт следующий (ожидающий запуска). Можно вызывать из Render Cron Job / GitHub Actions / cron на VPS." />
          <CopyRow label="Проверка состояния (health-check)" value={`${data.system.appUrl}/api/health`} hint="Используется хостингом для проверки живости сервиса." />
        </div>
        <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
          Переменные окружения задаются в <code>.env.local</code> (локально) или в панели хостинга (production), после изменения переменных перезапустите сервер.
          Резервные копии: <code>npm run backup</code>. Все настройки контактов и VK-получателя — в <Link href="/admin/rules" style={{ textDecoration: 'underline' }}>«Досье и правила»</Link>.
        </p>
      </div>
    </div>
  );
}
