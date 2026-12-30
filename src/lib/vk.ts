import fs from 'node:fs';
import path from 'node:path';
import { get, getDataDir } from './db';
import { appUrl } from './mailer';
import { formatMoney, POSITIONS } from './format';
import { getSetting } from './settings';
import {
  LEAGUE_APPLICATION_GOAL_LABELS,
  parseVkTarget,
  type LeagueApplicationGoal,
} from './league-applications-shared';

/**
 * Уведомления в личные сообщения ВК через сообщество (VK API messages.send).
 *
 * Получатель (в порядке приоритета):
 *   1) настройка «VK для уведомлений» в админке («Досье и правила» → `vk_notify_target`) —
 *      ID, ссылка вида vk.com/id123456 или короткое имя личной страницы;
 *   2) переменная окружения VK_NOTIFY_PEER_ID;
 *   3) 104427143 (страница vk.com/id104427143) — значение по умолчанию.
 *
 * Токен сообщества: VK_TOKEN (право «Сообщения сообщества»), при необходимости VK_GROUP_ID.
 * VK_API_VERSION — по умолчанию 5.199. Если токен не задан или VK вернул ошибку,
 * уведомление всё равно сохраняется в data/vk-notifications.log.
 */

const DEFAULT_PEER_ID = '104427143';

export interface VkNotifyResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

/** Сырое значение получателя: настройка админки → env → значение по умолчанию. */
export function vkNotifyTargetRaw(): string {
  let fromSettings = '';
  try {
    fromSettings = getSetting('vk_notify_target', '').trim();
  } catch {
    /* БД может быть ещё не готова — используем env */
  }
  return fromSettings || (process.env.VK_NOTIFY_PEER_ID ?? '').trim() || DEFAULT_PEER_ID;
}

/** Совместимость со старым именем: возвращает указанный контакт (для отображения в админке). */
export function vkNotifyPeerId(): string {
  return vkNotifyTargetRaw();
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

interface VkResolveCacheEntry {
  peerId: string | null;
  error?: string;
  at: number;
}

const cacheStore = globalThis as unknown as { __twVkResolveCache?: Map<string, VkResolveCacheEntry> };
if (!cacheStore.__twVkResolveCache) cacheStore.__twVkResolveCache = new Map();

async function resolvePeerId(raw: string): Promise<{ peerId: string | null; error?: string }> {
  const parsed = parseVkTarget(raw);
  if (parsed.kind === 'empty') {
    return { peerId: null, error: 'Не указан VK-контакт для уведомлений (настройка «VK для уведомлений» в «Досье»)' };
  }
  if (parsed.kind === 'numeric') return { peerId: parsed.value };

  const token = process.env.VK_TOKEN?.trim();
  if (!token) return { peerId: null, error: 'VK_TOKEN не задан' };

  const cache = cacheStore.__twVkResolveCache!;
  const cacheKey = parsed.value.toLowerCase();
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.at < 10 * 60 * 1000) return { peerId: hit.peerId, error: hit.error };

  try {
    const params = new URLSearchParams({
      screen_name: parsed.value,
      access_token: token,
      v: (process.env.VK_API_VERSION ?? '5.199').trim() || '5.199',
    });
    const res = await fetch('https://api.vk.com/method/utils.resolveScreenName', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(6000),
    });
    const rawBody = await res.text();
    type ResolveResponse = {
      response?: { object_id?: number; type?: string } | unknown[];
      error?: { error_code?: number; error_msg?: string };
    };
    let json: ResolveResponse = {};
    try { json = JSON.parse(rawBody) as ResolveResponse; } catch { /* ответ не JSON */ }

    if (!res.ok || json.error) {
      const detail = json.error ? `VK API ${json.error.error_code}: ${json.error.error_msg}` : `HTTP ${res.status}`;
      const error = `не удалось определить VK ID для «${parsed.raw}»: ${detail}`;
      cache.set(cacheKey, { peerId: null, error, at: now });
      return { peerId: null, error };
    }
    const obj = Array.isArray(json.response) ? null : json.response;
    if (!obj || !obj.object_id) {
      const error = `Страница ВК «${parsed.raw}» не найдена`;
      cache.set(cacheKey, { peerId: null, error, at: now });
      return { peerId: null, error };
    }
    if (obj.type && obj.type !== 'user') {
      const error = `«${parsed.raw}» — это не личная страница ВК (${obj.type}). Укажите ID или ссылку на личную страницу администратора.`;
      cache.set(cacheKey, { peerId: null, error, at: now });
      return { peerId: null, error };
    }
    const peerId = String(obj.object_id);
    cache.set(cacheKey, { peerId, at: now });
    return { peerId };
  } catch (err) {
    const error = `не удалось определить VK ID для «${parsed.raw}»: ${err instanceof Error ? err.message : String(err)}`;
    cache.set(cacheKey, { peerId: null, error, at: now });
    return { peerId: null, error };
  }
}

export async function sendVkNotification(text: string, type = 'info'): Promise<VkNotifyResult> {
  const token = process.env.VK_TOKEN?.trim();
  const rawTarget = vkNotifyTargetRaw();
  const ts = new Date().toISOString();
  if (!token) {
    const error = 'VK_TOKEN не задан';
    appendLog({ ts, type, ok: false, skipped: true, peerId: rawTarget, error, text });
    console.warn('[vk] VK_TOKEN не задан — уведомление записано в data/vk-notifications.log');
    return { ok: false, skipped: true, error };
  }

  const resolved = await resolvePeerId(rawTarget);
  if (!resolved.peerId) {
    const error = resolved.error ?? 'Не удалось определить получателя ВК';
    appendLog({ ts, type, ok: false, peerId: rawTarget, error, text });
    console.error(`[vk] отправка не удалась: ${error}`);
    return { ok: false, error };
  }
  const peerId = resolved.peerId;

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

export interface VkLeagueApplicationPayload {
  id: number;
  name: string;
  contact: string;
  email?: string | null;
  goal: string;
  position?: string | null;
  message?: string | null;
  source?: string | null;
}

export async function notifyVkNewLeagueApplication(a: VkLeagueApplicationPayload): Promise<VkNotifyResult> {
  const goalKey = a.goal as LeagueApplicationGoal;
  const goalLabel = LEAGUE_APPLICATION_GOAL_LABELS[goalKey] ?? 'Заявка в лигу';
  const positionLabel = a.position ? (POSITIONS[a.position] ?? a.position) : null;
  const lines = [
    `⚽ Новая заявка на вступление в лигу №${a.id}`,
    '',
    `Имя: ${a.name}`,
    `Контакт: ${a.contact}`,
    a.email ? `Email: ${a.email}` : null,
    `Цель: ${goalLabel}`,
    positionLabel ? `Позиция: ${positionLabel}` : null,
    a.message ? `Сообщение: ${a.message}` : null,
    `Источник: ${a.source && a.source !== 'site' ? a.source : 'форма на сайте (/join)'}`,
    '',
    `Админка: ${appUrl()}/admin/applications`,
  ].filter((line): line is string => line !== null);
  return sendVkNotification(lines.join('\n'), 'league_application');
}
