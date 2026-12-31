import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dbFile = path.join(os.tmpdir(), `tw-payments-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_PATH = dbFile;
process.env.DATA_DIR = path.join(os.tmpdir(), `tw-payments-data-${Date.now()}`);
process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-payments-0123456789abcdef';

import { all, closeDb, get, run } from '../../src/lib/db';
import {
  cancelYooKassaPayment,
  confirmYooKassaPayment,
  createDonation,
  donationProvider,
  getDonationByPublicId,
  paymentProviderStatus,
} from '../../src/lib/payments';

afterAll(() => {
  closeDb();
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
});

beforeEach(() => {
  delete process.env.PAYMENT_PROVIDER;
  delete process.env.YOOKASSA_SHOP_ID;
  delete process.env.YOOKASSA_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.RESEND_API_KEY;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockJson(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

describe('Выбор платёжного провайдера', () => {
  it('по умолчанию — demo', () => {
    const st = paymentProviderStatus();
    expect(st.active).toBe('demo');
    expect(st.issues).toEqual([]);
    expect(donationProvider()).toBe('demo');
  });

  it('yookassa без ключей откатывается в demo с пояснением', () => {
    process.env.PAYMENT_PROVIDER = 'yookassa';
    const st = paymentProviderStatus();
    expect(st.active).toBe('demo');
    expect(st.issues[0]).toMatch(/YOOKASSA_SHOP_ID/);
    process.env.YOOKASSA_SHOP_ID = '123456';
    expect(paymentProviderStatus().active).toBe('demo');
    process.env.YOOKASSA_SECRET_KEY = 'test_secret';
    expect(paymentProviderStatus().active).toBe('yookassa');
    expect(paymentProviderStatus().issues).toEqual([]);
  });

  it('stripe требует и секретный ключ, и webhook-секрет', () => {
    process.env.PAYMENT_PROVIDER = 'stripe';
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    expect(paymentProviderStatus().active).toBe('demo');
    expect(paymentProviderStatus().issues[0]).toMatch(/STRIPE_WEBHOOK_SECRET/);
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_123';
    expect(paymentProviderStatus().active).toBe('stripe');
  });

  it('неизвестный провайдер — demo и предупреждение', () => {
    process.env.PAYMENT_PROVIDER = 'paypal';
    const st = paymentProviderStatus();
    expect(st.active).toBe('demo');
    expect(st.issues[0]).toMatch(/Неизвестный PAYMENT_PROVIDER/);
  });
});

describe('ЮKassa: создание платежа и подтверждение через webhook', () => {
  beforeEach(() => {
    process.env.PAYMENT_PROVIDER = 'yookassa';
    process.env.YOOKASSA_SHOP_ID = '123456';
    process.env.YOOKASSA_SECRET_KEY = 'test_secret_key';
  });

  it('createDonation создаёт платёж в ЮKassa и сохраняет provider_payment_id и confirmation_url', async () => {
    const fetchMock = vi.fn(async () => mockJson({
      id: 'yk-pay-1', status: 'pending',
      confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/payments/v2/contract?orderId=yk-pay-1' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await createDonation({ donorEmail: 'Donor@Example.com', amount: 500, isAnonymous: false, donorName: 'Иван', targetType: 'league' });
    expect(res.provider).toBe('yookassa');
    expect(res.checkoutUrl).toContain('yoomoney.ru/checkout');
    expect(res.publicId).toMatch(/^don_/);

    const call = fetchMock.mock.calls[0] as unknown[];
    expect(call[0]).toBe('https://api.yookassa.ru/v3/payments');
    const init = call[1] as { method: string; headers: Record<string, string>; body: string };
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from('123456:test_secret_key').toString('base64')}`);
    expect(init.headers['Idempotence-Key']).toBeTruthy();
    const body = JSON.parse(init.body) as { amount: { value: string; currency: string }; capture: boolean; confirmation: { return_url: string }; metadata: { public_id: string } };
    expect(body.amount).toEqual({ value: '500.00', currency: 'RUB' });
    expect(body.capture).toBe(true);
    expect(body.metadata.public_id).toBe(res.publicId);
    expect(body.confirmation.return_url).toContain(`/support?donate=success&id=${res.publicId}`);

    const d = getDonationByPublicId(res.publicId)!;
    expect(d.provider).toBe('yookassa');
    expect(d.providerPaymentId).toBe('yk-pay-1');
    expect(d.status).toBe('pending');
  });

  it('ошибка API ЮKassa помечает донат failed и возвращает понятную ошибку', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ error: { code: 'invalid_credentials', description: 'Bad key' } }, 401)));
    await expect(createDonation({ donorEmail: 'fail@example.com', amount: 300, isAnonymous: true })).rejects.toThrow(/временно недоступен/);
    const row = get<{ status: string; provider: string }>("SELECT status, provider FROM donations WHERE donor_email = 'fail@example.com'");
    expect(row?.status).toBe('failed');
    expect(row?.provider).toBe('yookassa');
  });

  it('confirmYooKassaPayment перепроверяет платёж через API и идемпотентно отмечает донат оплаченным', async () => {
    const created = await (async () => {
      vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-2', status: 'pending', confirmation: { confirmation_url: 'https://yoomoney.ru/pay' } })));
      const d = await createDonation({ donorEmail: 'receipt@example.com', amount: 1200, isAnonymous: false, targetType: 'league' });
      vi.unstubAllGlobals();
      return d;
    })();

    const payment = { id: 'yk-pay-2', status: 'succeeded', paid: true, metadata: { public_id: created.publicId } };
    const fetchMock = vi.fn(async () => mockJson(payment));
    vi.stubGlobal('fetch', fetchMock);
    const first = await confirmYooKassaPayment('yk-pay-2');
    expect(first).toEqual({ ok: true, publicId: created.publicId });
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toBe('https://api.yookassa.ru/v3/payments/yk-pay-2');
    const d1 = getDonationByPublicId(created.publicId)!;
    expect(d1.status).toBe('paid');
    expect(d1.paidAt).toBeTruthy();
    expect(d1.receiptSentAt).toBeTruthy();

    // повторный webhook не создаёт второй чек
    const second = await confirmYooKassaPayment('yk-pay-2');
    expect(second.ok).toBe(true);
    const receipts = all<{ kind: string }>("SELECT kind FROM emails WHERE to_email = 'receipt@example.com' AND kind = 'receipt'");
    expect(receipts).toHaveLength(1);
  });

  it('confirmYooKassaPayment не подтверждает платёж со статусом pending и чужого провайдера', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-3', status: 'pending', confirmation: { confirmation_url: 'https://yoomoney.ru/pay' } })));
    const created = await createDonation({ donorEmail: 'wait@example.com', amount: 200, isAnonymous: true });
    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-3', status: 'pending', paid: false, metadata: { public_id: created.publicId } })));
    const res = await confirmYooKassaPayment('yk-pay-3');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/не подтверждён/);
    expect(getDonationByPublicId(created.publicId)?.status).toBe('pending');
    // чужой public_id не трогаем
    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-3', status: 'succeeded', paid: true, metadata: { public_id: 'don_nonexistent' } })));
    const res2 = await confirmYooKassaPayment('yk-pay-3');
    expect(res2.ok).toBe(false);
    expect(res2.error).toMatch(/Донат не найден/);
  });

  it('cancelYooKassaPayment помечает pending-донат failed только после подтверждения статуса canceled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-4', status: 'pending', confirmation: { confirmation_url: 'https://yoomoney.ru/pay' } })));
    const created = await createDonation({ donorEmail: 'cancel@example.com', amount: 250, isAnonymous: true });

    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-4', status: 'pending' })));
    const wrong = await cancelYooKassaPayment('yk-pay-4');
    expect(wrong.ok).toBe(false);
    expect(getDonationByPublicId(created.publicId)?.status).toBe('pending');

    vi.stubGlobal('fetch', vi.fn(async () => mockJson({ id: 'yk-pay-4', status: 'canceled' })));
    const res = await cancelYooKassaPayment('yk-pay-4');
    expect(res).toEqual({ ok: true, changed: true });
    expect(getDonationByPublicId(created.publicId)?.status).toBe('failed');
  });

  it('без ключей ЮKassa подтверждение и отмена возвращают ошибку', async () => {
    delete process.env.YOOKASSA_SHOP_ID;
    const res = await confirmYooKassaPayment('yk-pay-1');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/не заданы/);
    const c = await cancelYooKassaPayment('yk-pay-1');
    expect(c.ok).toBe(false);
  });
});
