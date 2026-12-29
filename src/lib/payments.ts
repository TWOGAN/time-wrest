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

function activeProvider(): 'demo' | 'stripe' {
  const envProvider = (process.env.PAYMENT_PROVIDER ?? 'demo').toLowerCase();
  if (envProvider === 'stripe' && process.env.STRIPE_SECRET_KEY) return 'stripe';
  return 'demo';
}

export function donationProvider(): 'demo' | 'stripe' {
  return activeProvider();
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
    params.set('line_items[0][price_data][product_data][name]', 'Донат футбольной лиге ТАЙМ ВРЕСТ');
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
    `Лига: ТАЙМ ВРЕСТ — Время борьбы`,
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
