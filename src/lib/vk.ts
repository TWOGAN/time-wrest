import fs from 'node:fs';
import path from 'node:path';
import { get, getDataDir } from './db';
import { appUrl } from './mailer';
import { formatMoney } from './format';

/**
 * Уведомления в личные сообщения ВК через сообщество (VK API messages.send).
 * Нужны переменные окружения:
 *   VK_TOKEN           — токен сообщества с правом «Сообщения сообщества» (обязателен для отправки)
 *   VK_NOTIFY_PEER_ID  — ID получателя (по умолчанию 104427143 — страница vk.com/id104427143)
 *   VK_API_VERSION     — версия API (по умолчанию 5.199)
 *   VK_GROUP_ID        — ID сообщества (необязательно, если токен уже привязан к сообществу)
 * Если токен не задан или VK вернул ошибку, уведомление всё равно сохраняется в data/vk-notifications.log.
 */

const DEFAULT_PEER_ID = '104427143';

export interface VkNotifyResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export function vkNotifyPeerId(): string {
  const raw = (process.env.VK_NOTIFY_PEER_ID ?? '').trim();
  const cleaned = raw.replace(/[^\d-]/g, '');
  return cleaned || DEFAULT_PEER_ID;
}

export function vkConfigured(): boolean {
  return !!process.env.VK_TOKEN?.trim();
}

function appendLog(entry: Record<string, unknown>): void {
  try {
    const dir = getDataDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'vk-notifications.log'), `${JSON.stringify(entry)}\n`, 'utf8');
  } catch (err) {
    console.error('[vk] не удалось записать журнал уведомлений', err);
  }
}

export async function sendVkNotification(text: string, type = 'info'): Promise<VkNotifyResult> {
  const token = process.env.VK_TOKEN?.trim();
  const peerId = vkNotifyPeerId();
  const ts = new Date().toISOString();
  if (!token) {
    const error = 'VK_TOKEN не задан';
    appendLog({ ts, type, ok: false, skipped: true, peerId, error, text });
    console.warn('[vk] VK_TOKEN не задан — уведомление записано в data/vk-notifications.log');
    return { ok: false, skipped: true, error };
  }
  try {
    const params = new URLSearchParams({
      peer_id: peerId,
      random_id: String(Math.floor(Math.random() * 2_000_000_000)),
      message: text.slice(0, 4000),
      access_token: token,
      v: (process.env.VK_API_VERSION ?? '5.199').trim() || '5.199',
    });
    const groupId = (process.env.VK_GROUP_ID ?? '').trim();
    if (groupId) params.set('group_id', groupId);
    const res = await fetch('https://api.vk.com/method/messages.send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(6000),
    });
    const raw = await res.text();
    let json: { response?: number; error?: { error_code?: number; error_msg?: string } } = {};
    try { json = JSON.parse(raw) as typeof json; } catch { /* ответ не JSON */ }
    if (!res.ok || json.error || typeof json.response !== 'number') {
      const error = json.error
        ? `VK API ${json.error.error_code}: ${json.error.error_msg}`
        : `HTTP ${res.status}: ${raw.slice(0, 200)}`;
      appendLog({ ts, type, ok: false, peerId, error, text });
      console.error(`[vk] отправка не удалась: ${error}`);
      return { ok: false, error };
    }
    appendLog({ ts, type, ok: true, peerId, messageId: json.response, text });
    return { ok: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    appendLog({ ts, type, ok: false, peerId, error, text });
    console.error('[vk] отправка не удалась:', error);
    return { ok: false, error };
  }
}

export function vkTargetLabel(targetType: string | null | undefined, teamId?: number | null, playerId?: number | null): string {
  if (targetType === 'team' && teamId) {
    const team = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', teamId);
    return team ? `команда «${team.name}»` : `команда #${teamId}`;
  }
  if (targetType === 'player' && playerId) {
    const player = get<{ display_name: string }>('SELECT display_name FROM players WHERE id = ?', playerId);
    return player ? `игрок ${player.display_name}` : `игрок #${playerId}`;
  }
  return 'общий сбор лиги';
}

export interface VkDonationPayload {
  publicId: string;
  donorName: string | null;
  donorEmail: string;
  isAnonymous: boolean;
  amount: number;
  targetType: string | null;
  targetTeamId?: number | null;
  targetPlayerId?: number | null;
  message?: string | null;
  provider: string;
}

export async function notifyVkNewDonation(d: VkDonationPayload): Promise<VkNotifyResult> {
  const donor = d.isAnonymous
    ? `Анонимно на сайте${d.donorName ? ` (имя в анкете: ${d.donorName})` : ''}`
    : (d.donorName || 'Без имени');
  const lines = [
    '💸 Новый запрос на донат (ожидает оплаты)',
    '',
    `Сумма: ${formatMoney(d.amount)}`,
    `От кого: ${donor}`,
    `Email: ${d.donorEmail}`,
    `Назначение: ${vkTargetLabel(d.targetType ?? 'league', d.targetTeamId, d.targetPlayerId)}`,
    d.message ? `Сообщение: ${d.message}` : null,
    `Номер: ${d.publicId} · ${d.provider === 'stripe' ? 'Stripe' : 'демо-оплата'}`,
    '',
    `Админка: ${appUrl()}/admin/sponsors#donations`,
    d.provider === 'stripe' ? null : `Страница оплаты: ${appUrl()}/support/checkout/${d.publicId}`,
  ].filter((line): line is string => line !== null);
  return sendVkNotification(lines.join('\n'), 'donation');
}

export interface VkSponsorshipPayload {
  id: number;
  applicantName: string;
  company?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  targetType: string;
  targetTeamId?: number | null;
  targetPlayerId?: number | null;
  amount: number;
  durationMonths: number;
  message?: string | null;
}

export async function notifyVkNewSponsorship(a: VkSponsorshipPayload): Promise<VkNotifyResult> {
  const lines = [
    `🤝 Новая заявка на спонсорство №${a.id}`,
    '',
    `Заявитель: ${a.applicantName}${a.company ? ` (${a.company})` : ''}`,
    `Email: ${a.contactEmail}`,
    a.contactPhone ? `Телефон: ${a.contactPhone}` : null,
    `Объект: ${vkTargetLabel(a.targetType, a.targetTeamId, a.targetPlayerId)}`,
    `Сумма: ${formatMoney(a.amount)} · срок: ${a.durationMonths} мес.`,
    a.message ? `Сообщение: ${a.message}` : null,
    '',
    `Админка: ${appUrl()}/admin/sponsors`,
  ].filter((line): line is string => line !== null);
  return sendVkNotification(lines.join('\n'), 'sponsorship');
}
