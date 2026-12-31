import crypto from 'node:crypto';
import { get, run, withTx } from './db';
import { badRequest, notFound } from './errors';
import { appUrl, sendMail } from './mailer';
import { getSetting, getSettings, getNumericSetting } from './settings';
import { formatDateTime, formatMoney, nowIso, publicId } from './utils';

export interface DonationInput {
  donorName?: string | null;
  donorEmail: string;
  isAnonymous: boolean;
  amount: number;
  message?: string | null;
  targetType?: 'league' | 'team' | 'player' | null;
  targetTeamId?: number | null;
  targetPlayerId?: number | null;
}

export interface DonationRow {
  id: number;
  publicId: string;
  donorName: string | null;
  donorEmail: string;
  isAnonymous: boolean;
  amount: number;
  currency: string;
  message: string | null;
  targetType: string | null;
  targetTeamId: number | null;
  targetPlayerId: number | null;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  provider: string;
  providerPaymentId: string | null;
  receiptSentAt: string | null;
  createdAt: string;
  paidAt: string | null;
}

export function getDonationByPublicId(pid: string): DonationRow | null {
  const r = get<{
    id: number; public_id: string; donor_name: string | null; donor_email: string; is_anonymous: number; amount: number;
    currency: string; message: string | null; target_type: string | null; target_team_id: number | null;
    target_player_id: number | null; status: string; provider: string; provider_payment_id: string | null;
    receipt_sent_at: string | null; created_at: string; paid_at: string | null;
  }>('SELECT * FROM donations WHERE public_id = ?', pid);
  if (!r) return null;
  return {
    id: r.id, publicId: r.public_id, donorName: r.donor_name, donorEmail: r.donor_email, isAnonymous: !!r.is_anonymous,
    amount: r.amount, currency: r.currency, message: r.message, targetType: r.target_type, targetTeamId: r.target_team_id,
    targetPlayerId: r.target_player_id, status: r.status as DonationRow['status'], provider: r.provider,
    providerPaymentId: r.provider_payment_id, receiptSentAt: r.receipt_sent_at, createdAt: r.created_at, paidAt: r.paid_at,
  };
}

export type PaymentProvider = 'demo' | 'stripe' | 'yookassa';

export interface PaymentProviderStatus {
  /** Значение PAYMENT_PROVIDER из окружения */
  requested: string;
  /** Реально используемый провайдер (если ключей нет — demo) */
  active: PaymentProvider;
  stripeReady: boolean;
  yookassaReady: boolean;
  issues: string[];
}

/**
 * Определяет активного платёжного провайдера и проверяет наличие ключей.
 * Если выбран stripe/yookassa, но ключей нет — безопасно откатывается на demo и пишет причину в issues.
 */
export function paymentProviderStatus(): PaymentProviderStatus {
  const requested = (process.env.PAYMENT_PROVIDER ?? 'demo').trim().toLowerCase() || 'demo';
  const stripeReady = !!(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const yookassaReady = !!(process.env.YOOKASSA_SHOP_ID?.trim() && process.env.YOOKASSA_SECRET_KEY?.trim());
  const issues: string[] = [];
  let active: PaymentProvider = 'demo';
  if (requested === 'stripe') {
    if (stripeReady) active = 'stripe';
    else issues.push('PAYMENT_PROVIDER=stripe, но не заданы STRIPE_SECRET_KEY и/или STRIPE_WEBHOOK_SECRET — используется демо-режим.');
  } else if (requested === 'yookassa') {
    if (yookassaReady) active = 'yookassa';
    else issues.push('PAYMENT_PROVIDER=yookassa, но не заданы YOOKASSA_SHOP_ID и/или YOOKASSA_SECRET_KEY — используется демо-режим.');
  } else if (requested !== 'demo') {
    issues.push(`Неизвестный PAYMENT_PROVIDER=${requested} — используется демо-режим (доступны demo, yookassa, stripe).`);
  }
  return { requested, active, stripeReady, yookassaReady, issues };
}

function activeProvider(): PaymentProvider {
  return paymentProviderStatus().active;
}

export function donationProvider(): PaymentProvider {
  return activeProvider();
}

function yookassaAuthHeader(): string {
  const shopId = (process.env.YOOKASSA_SHOP_ID ?? '').trim();
  const secret = (process.env.YOOKASSA_SECRET_KEY ?? '').trim();
  return `Basic ${Buffer.from(`${shopId}:${secret}`).toString('base64')}`;
}

/**
 * Создать донат (статус pending) и вернуть ссылку на оплату.
 * Данные банковских карт сайт не принимает и не хранит: оплата происходит на стороне провайдера.
 */
export async function createDonation(input: DonationInput): Promise<{ publicId: string; checkoutUrl: string; provider: string }> {
  const min = getNumericSetting('donation_min', 100);
  if (!Number.isFinite(input.amount) || input.amount < min) throw badRequest(`Минимальная сумма доната — ${formatMoney(min, getSetting('currency_symbol', '₽'))}.`);
  if (input.amount > 5_000_000) throw badRequest('Слишком большая сумма. Свяжитесь с лигой напрямую.');
  if (input.targetType === 'team') {
    if (!input.targetTeamId || !get('SELECT id FROM teams WHERE id = ?', input.targetTeamId)) throw badRequest('Команда для доната не найдена.');
  } else if (input.targetType === 'player') {
    if (!input.targetPlayerId || !get('SELECT id FROM players WHERE id = ?', input.targetPlayerId)) throw badRequest('Игрок для доната не найден.');
  }
  const currency = getSetting('currency', 'RUB');
  const pid = publicId('don');
  const provider = activeProvider();
  run(
    `INSERT INTO donations (public_id, donor_name, donor_email, is_anonymous, amount, currency, message, target_type,
       target_team_id, target_player_id, status, provider, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    pid, input.donorName?.trim().slice(0, 80) || null, input.donorEmail.trim().toLowerCase(), input.isAnonymous ? 1 : 0,
    Math.round(input.amount), currency, input.message?.trim().slice(0, 300) || null,
    input.targetType ?? null,
    input.targetType === 'team' ? input.targetTeamId ?? null : null,
    input.targetType === 'player' ? input.targetPlayerId ?? null : null,
    provider, nowIso(),
  );

  if (provider === 'stripe') {
    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', `${appUrl()}/support?donate=success&id=${pid}`);
    params.set('cancel_url', `${appUrl()}/support?donate=cancel&id=${pid}`);
    params.set('client_reference_id', pid);
    params.set('customer_email', input.donorEmail.trim().toLowerCase());
    params.set('line_items[0][price_data][currency]', currency.toLowerCase());
    params.set('line_items[0][price_data][product_data][name]', 'Донат футбольной лиге TIME WREST');
    params.set('line_items[0][price_data][unit_amount]', String(Math.round(input.amount) * 100));
    params.set('line_items[0][quantity]', '1');
    params.set('metadata[public_id]', pid);
    try {
      const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const json = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!res.ok || !json.url) {
        console.error('[payments] Stripe error', json.error);
        run("UPDATE donations SET status = 'failed' WHERE public_id = ?", pid);
        throw badRequest('Платёжный провайдер временно недоступен. Попробуйте позже.');
      }
      if (json.id) run('UPDATE donations SET provider_payment_id = ? WHERE public_id = ?', json.id, pid);
      return { publicId: pid, checkoutUrl: json.url, provider };
    } catch (err) {
      if ((err as { name?: string }).name === 'ApiError') throw err;
      console.error('[payments] Stripe request failed', err);
      run("UPDATE donations SET status = 'failed' WHERE public_id = ?", pid);
      throw badRequest('Не удалось связаться с платёжным провайдером.');
    }
  }

  if (provider === 'yookassa') {
    const amountValue = (Math.round(input.amount)).toFixed(2);
    try {
      const res = await fetch('https://api.yookassa.ru/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: yookassaAuthHeader(),
          'Idempotence-Key': crypto.randomUUID(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: { value: amountValue, currency: currency.toUpperCase() },
          capture: true,
          confirmation: {
            type: 'redirect',
            return_url: `${appUrl()}/support?donate=success&id=${pid}`,
          },
          description: `Донат футбольной лиге TIME WREST (${pid})`,
          metadata: { public_id: pid },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await res.json().catch(() => null)) as {
        id?: string;
        status?: string;
        confirmation?: { confirmation_url?: string };
        error?: { code?: string; description?: string };
      } | null;
      const confirmUrl = json?.confirmation?.confirmation_url;
      if (!res.ok || !json?.id || !confirmUrl) {
        console.error('[payments] YooKassa error', res.status, json?.error ?? json);
        run("UPDATE donations SET status = 'failed' WHERE public_id = ?", pid);
        throw badRequest('Платёжный провайдер временно недоступен. Попробуйте позже.');
      }
      run('UPDATE donations SET provider_payment_id = ? WHERE public_id = ?', json.id, pid);
      return { publicId: pid, checkoutUrl: confirmUrl, provider };
    } catch (err) {
      if ((err as { name?: string }).name === 'ApiError') throw err;
      console.error('[payments] YooKassa request failed', err);
      run("UPDATE donations SET status = 'failed' WHERE public_id = ?", pid);
      throw badRequest('Не удалось связаться с платёжным провайдером.');
    }
  }

  return { publicId: pid, checkoutUrl: `/support/checkout/${pid}`, provider };
}

function receiptText(d: DonationRow): string {
  const s = getSettings();
  const target = d.targetType === 'team'
    ? `Команда: ${get<{ name: string }>('SELECT name FROM teams WHERE id = ?', d.targetTeamId ?? 0)?.name ?? '—'}`
    : d.targetType === 'player'
      ? `Игрок: ${get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', d.targetPlayerId ?? 0)?.display_name ?? '—'}`
      : 'Общий сбор лиги';
  return [
    `Чек об оплате доната`,
    `Лига: TIME WREST`,
    `Номер операции: ${d.publicId}`,
    `Дата оплаты: ${formatDateTime(d.paidAt ?? nowIso())} (МСК)`,
    `Плательщик: ${d.isAnonymous ? 'Анонимно' : d.donorName || 'Болельщик'}`,
    `Email: ${d.donorEmail}`,
    `Сумма: ${formatMoney(d.amount, s.currency_symbol ?? '₽')}`,
    `Назначение: ${target}`,
    d.message ? `Сообщение: ${d.message}` : '',
    '',
    'Платёжные данные карт на сайте не хранятся — оплата проведена через платёжного провайдера.',
    'Спасибо за поддержку лиги!',
  ].filter(Boolean).join('\n');
}

/**
 * Пометить донат оплаченным (идемпотентно) и отправить чек на почту.
 * Вызывается из demo-оплаты или webhook после проверки подписи.
 */
export async function markDonationPaid(pid: string, providerPaymentId?: string | null): Promise<{ donation: DonationRow; alreadyPaid: boolean } | null> {
  const outcome = withTx(() => {
    const row = get<{ id: number; status: string }>('SELECT id, status FROM donations WHERE public_id = ?', pid);
    if (!row) return null;
    if (row.status === 'paid') return { alreadyPaid: true };
    const now = nowIso();
    run(
      "UPDATE donations SET status = 'paid', paid_at = ?, provider_payment_id = COALESCE(?, provider_payment_id) WHERE id = ?",
      now, providerPaymentId ?? null, row.id,
    );
    return { alreadyPaid: false };
  });
  if (!outcome) return null;
  const donation = getDonationByPublicId(pid)!;
  if (!outcome.alreadyPaid) {
    await sendMail({
      to: donation.donorEmail,
      subject: `Чек об оплате доната · ${donation.publicId}`,
      text: receiptText(donation),
      kind: 'receipt',
    });
    run('UPDATE donations SET receipt_sent_at = ? WHERE id = ?', nowIso(), donation.id);
    const fresh = getDonationByPublicId(pid)!;
    return { donation: fresh, alreadyPaid: false };
  }
  return { donation, alreadyPaid: true };
}

// ── Проверка подписей webhook ────────────────────────────────────────────────

/**
 * Проверка подписи Stripe: заголовок `Stripe-Signature: t=...,v1=...`.
 * HMAC-SHA256(secret, `${t}.${payload}`) должен совпасть с одним из v1 и быть свежим.
 */
export function verifyStripeSignature(
  payload: string,
  header: string | null | undefined,
  secret: string,
  toleranceSec = 300,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !secret) return false;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return signatures.some((sig) => {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

/**
 * Подтверждение платежа ЮKassa по данным webhook: перепроверяем платёж через API ЮKassa
 * (GET /v3/payments/{id}) и только при статусе succeeded отмечаем донат оплаченным.
 * Так webhook нельзя подделать, даже не имея подписи: доверяем только ответу API с нашими ключами.
 */
export async function confirmYooKassaPayment(paymentId: string): Promise<{ ok: boolean; publicId?: string; error?: string }> {
  const shopId = (process.env.YOOKASSA_SHOP_ID ?? '').trim();
  const secret = (process.env.YOOKASSA_SECRET_KEY ?? '').trim();
  if (!shopId || !secret) return { ok: false, error: 'Ключи ЮKassa не заданы' };
  if (!/^[A-Za-z0-9_-]{4,100}$/.test(paymentId)) return { ok: false, error: 'Некорректный идентификатор платежа' };
  try {
    const res = await fetch(`https://api.yookassa.ru/v3/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: yookassaAuthHeader() },
      signal: AbortSignal.timeout(12000),
    });
    const json = (await res.json().catch(() => null)) as {
      id?: string;
      status?: string;
      paid?: boolean;
      metadata?: { public_id?: string };
    } | null;
    if (!res.ok || !json) return { ok: false, error: `ЮKassa API вернул HTTP ${res.status}` };
    if (json.status !== 'succeeded' || json.paid === false) {
      return { ok: false, error: `Платёж не подтверждён (статус: ${json.status ?? '—'})` };
    }
    const pid = json.metadata?.public_id;
    if (!pid) return { ok: false, error: 'В платеже нет metadata.public_id' };
    const donation = getDonationByPublicId(pid);
    if (!donation) return { ok: false, error: 'Донат не найден' };
    if (donation.provider !== 'yookassa') return { ok: false, error: 'Донат оформлен через другого провайдера' };
    if (donation.providerPaymentId && donation.providerPaymentId !== paymentId) {
      return { ok: false, error: 'Платёж не соответствует донату' };
    }
    await markDonationPaid(pid, paymentId);
    return { ok: true, publicId: pid };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Отмена платежа ЮKassa (webhook payment.canceled): перепроверяем статус и помечаем pending-донат ошибкой. */
export async function cancelYooKassaPayment(paymentId: string): Promise<{ ok: boolean; changed: boolean; error?: string }> {
  const shopId = (process.env.YOOKASSA_SHOP_ID ?? '').trim();
  const secret = (process.env.YOOKASSA_SECRET_KEY ?? '').trim();
  if (!shopId || !secret) return { ok: false, changed: false, error: 'Ключи ЮKassa не заданы' };
  if (!/^[A-Za-z0-9_-]{4,100}$/.test(paymentId)) return { ok: false, changed: false, error: 'Некорректный идентификатор платежа' };
  try {
    const res = await fetch(`https://api.yookassa.ru/v3/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: yookassaAuthHeader() },
      signal: AbortSignal.timeout(12000),
    });
    const json = (await res.json().catch(() => null)) as { id?: string; status?: string } | null;
    if (!res.ok || !json) return { ok: false, changed: false, error: `ЮKassa API вернул HTTP ${res.status}` };
    if (json.status !== 'canceled') return { ok: false, changed: false, error: `Платёж не отменён (статус: ${json.status ?? '—'})` };
    const r = run(
      "UPDATE donations SET status = 'failed' WHERE provider = 'yookassa' AND provider_payment_id = ? AND status = 'pending'",
      paymentId,
    );
    return { ok: true, changed: r.changes > 0 };
  } catch (err) {
    return { ok: false, changed: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function demoWebhookSignature(payload: string): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET || 'demo-webhook-secret-change-me';
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyDemoWebhookSignature(payload: string, signature: string | null | undefined): boolean {
  if (!signature) return false;
  const expected = demoWebhookSignature(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
