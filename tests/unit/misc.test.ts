import { describe, it, expect } from 'vitest';
import {
  formatMoney, formatSigned, fromLocalInput, toLocalInput, plural, slugify, safeHttpUrl, monthName, cn, formatDate, toDateInput,
} from '../../src/lib/format';
import { hasPermission, LEVEL_PERMISSIONS, isStaff } from '../../src/lib/permissions';
import { verifyStripeSignature, demoWebhookSignature, verifyDemoWebhookSignature } from '../../src/lib/payments';
import { hashPassword, verifyPassword, signToken, verifyToken, normalizeAdminCode, hashAdminCode } from '../../src/lib/auth';

describe('Форматирование и утилиты', () => {
  it('форматирует деньги, числа и склонения по-русски', () => {
    expect(formatMoney(15000)).toMatch(/15\s?000\s₽/);
    expect(formatSigned(3)).toBe('+3');
    expect(formatSigned(-2)).toBe('-2');
    expect(plural(1, 'игрок', 'игрока', 'игроков')).toBe('игрок');
    expect(plural(3, 'игрок', 'игрока', 'игроков')).toBe('игрока');
    expect(plural(11, 'игрок', 'игрока', 'игроков')).toBe('игроков');
    expect(plural(21, 'игрок', 'игрока', 'игроков')).toBe('игрок');
  });

  it('переводит локальное время лиги (UTC+3) в UTC и обратно', () => {
    const iso = fromLocalInput('2026-12-30T19:00');
    expect(iso).toBe('2026-12-30T16:00:00.000Z');
    expect(toLocalInput(iso)).toBe('2026-12-30T19:00');
    expect(toDateInput('2026-01-10T21:30:00.000Z')).toBe('2026-01-11');
    expect(formatDate('2026-12-30T16:00:00.000Z')).toBe('30 декабря 2026');
  });

  it('транслитерирует заголовки в slug', () => {
    expect(slugify('Кубок января: запись открыта!')).toBe('kubok-yanvarya-zapis-otkryta');
    expect(slugify('   ')).toBe('item');
  });

  it('пропускает только безопасные ссылки', () => {
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHttpUrl('/matches/5')).toBe('/matches/5');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('//evil.com')).toBeNull();
    expect(safeHttpUrl('data:text/html,hi')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
  });

  it('названия месяцев и cn', () => {
    expect(monthName('2027-01')).toBe('Январь 2027');
    expect(cn('a', false, 'b', null, 'c')).toBe('a b c');
  });
});

describe('Роли и права (RBAC)', () => {
  it('суперадмин имеет все права, администратор — без досье и сезона, модератор — только новости', () => {
    const superUser = { role: 'admin', adminLevel: 'superadmin' };
    const admin = { role: 'admin', adminLevel: 'admin' };
    const moderator = { role: 'admin', adminLevel: 'moderator' };
    expect(hasPermission(superUser, 'rules.manage')).toBe(true);
    expect(hasPermission(superUser, 'season.manage')).toBe(true);
    expect(hasPermission(admin, 'matches.manage')).toBe(true);
    expect(hasPermission(admin, 'staff.manage')).toBe(true);
    expect(hasPermission(admin, 'rules.manage')).toBe(false);
    expect(hasPermission(admin, 'season.manage')).toBe(false);
    expect(LEVEL_PERMISSIONS.moderator).toEqual(['news.manage']);
    expect(hasPermission(moderator, 'news.manage')).toBe(true);
    expect(hasPermission(moderator, 'matches.manage')).toBe(false);
    expect(hasPermission({ role: 'player' }, 'news.manage')).toBe(false);
    expect(isStaff({ role: 'player', adminLevel: 'admin' })).toBe(false);
    expect(isStaff(superUser)).toBe(true);
  });
});

describe('Подписи webhook и безопасность', () => {
  it('проверяет подпись Stripe: валидная проходит, поддельная и устаревшая — нет', async () => {
    const crypto = await import('node:crypto');
    const payload = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } });
    const secret = 'whsec_test_secret';
    const ts = 1_800_000_000;
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
    expect(verifyStripeSignature(payload, `t=${ts},v1=${sig}`, secret, 300, ts + 10)).toBe(true);
    expect(verifyStripeSignature(payload, `t=${ts},v1=${'0'.repeat(64)}`, secret, 300, ts + 10)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${ts},v1=${sig}`, secret, 300, ts + 400)).toBe(false);
    expect(verifyStripeSignature(payload + 'x', `t=${ts},v1=${sig}`, secret, 300, ts + 10)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret, 300, ts)).toBe(false);
  });

  it('проверяет HMAC demo-webhook', () => {
    const payload = JSON.stringify({ event: 'payment.succeeded', publicId: 'don_1' });
    const sig = demoWebhookSignature(payload);
    expect(verifyDemoWebhookSignature(payload, sig)).toBe(true);
    expect(verifyDemoWebhookSignature(payload + ' ', sig)).toBe(false);
  });

  it('хеширует пароли bcrypt и проверяет их', () => {
    const hash = hashPassword('Player123!');
    expect(hash.startsWith('$2')).toBe(true);
    expect(hash).not.toContain('Player123!');
    expect(verifyPassword('Player123!', hash)).toBe(true);
    expect(verifyPassword('wrong', hash)).toBe(false);
  });

  it('подписывает и проверяет токены (JWT HS256), истечение и подмена отклоняются', () => {
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-unit-tests-0123456789abcdef';
    const token = signToken({ sub: 42, ver: 1, typ: 'session' }, 60);
    const payload = verifyToken<{ sub: number; typ: string }>(token);
    expect(payload?.sub).toBe(42);
    expect(payload?.typ).toBe('session');
    const [h, b, s] = token.split('.');
    expect(verifyToken(`${h}.${b}.${s.slice(0, -2)}xx`)).toBeNull();
    const expired = signToken({ sub: 1 }, -10);
    expect(verifyToken(expired)).toBeNull();
  });

  it('нормализует и хеширует одноразовые коды одинаково независимо от регистра и пробелов', () => {
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-for-unit-tests-0123456789abcdef';
    expect(normalizeAdminCode(' tw-abcd-efgh ')).toBe('TW-ABCD-EFGH');
    expect(hashAdminCode('tw-abcd-efgh')).toBe(hashAdminCode('TW-ABCD-EFGH'));
    expect(hashAdminCode('TW-AAAA-BBBB')).not.toBe(hashAdminCode('TW-CCCC-DDDD'));
  });
});
