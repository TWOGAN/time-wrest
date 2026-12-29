import { all, get, run, withTx } from './db';
import { badRequest, notFound } from './errors';
import { getNumericSetting, getSetting } from './settings';
import { formatMoney, nowIso } from './utils';

export interface SponsorInput {
  name: string;
  kind: 'company' | 'person';
  entityType: 'team' | 'player';
  teamId?: number | null;
  playerId?: number | null;
  logoUrl?: string | null;
  amount: number;
  startsAt: string;
  endsAt: string;
  status?: 'active' | 'completed' | 'hidden';
  notes?: string | null;
}

export interface SponsorRow {
  id: number;
  name: string;
  kind: 'company' | 'person';
  entityType: 'team' | 'player';
  teamId: number | null;
  playerId: number | null;
  logoUrl: string | null;
  amount: number;
  currency: string;
  startsAt: string;
  endsAt: string;
  status: 'active' | 'completed' | 'hidden';
  notes: string | null;
  createdAt: string;
  isActiveNow: boolean;
  entityName: string | null;
}

type RawSponsor = {
  id: number; name: string; kind: string; entity_type: string; team_id: number | null; player_id: number | null;
  logo_url: string | null; amount: number; currency: string; starts_at: string; ends_at: string; status: string;
  notes: string | null; created_at: string; entity_name?: string | null;
};

function mapSponsor(r: RawSponsor, now = nowIso()): SponsorRow {
  const active = r.status === 'active' && r.starts_at <= now && r.ends_at >= now;
  return {
    id: r.id, name: r.name, kind: r.kind as SponsorRow['kind'], entityType: r.entity_type as SponsorRow['entityType'],
    teamId: r.team_id, playerId: r.player_id, logoUrl: r.logo_url, amount: r.amount, currency: r.currency,
    startsAt: r.starts_at, endsAt: r.ends_at, status: r.status as SponsorRow['status'], notes: r.notes,
    createdAt: r.created_at, isActiveNow: active, entityName: r.entity_name ?? null,
  };
}

const SPONSOR_SELECT = `SELECT s.*, COALESCE(t.name, p.display_name) AS entity_name
  FROM sponsors s
  LEFT JOIN teams t ON t.id = s.team_id
  LEFT JOIN players p ON p.id = s.player_id`;

/** Автоматически помечает истёкшие спонсорские контракты завершёнными. */
export function expireSponsors(): void {
  run("UPDATE sponsors SET status = 'completed', updated_at = ? WHERE status = 'active' AND ends_at < ?", nowIso(), nowIso());
}

export function listSponsors(): SponsorRow[] {
  expireSponsors();
  const now = nowIso();
  return all<RawSponsor>(`${SPONSOR_SELECT} ORDER BY (s.status = 'active') DESC, s.ends_at DESC, s.id DESC`).map((r) => mapSponsor(r, now));
}

/** Активные спонсоры для публичных страниц (логотип скрывается автоматически по окончании срока). */
export function getActiveSponsors(opts: { teamId?: number; playerId?: number; limit?: number } = {}): SponsorRow[] {
  expireSponsors();
  const now = nowIso();
  const where: string[] = ["s.status = 'active'", 's.starts_at <= ?', 's.ends_at >= ?'];
  const params: Array<string | number> = [now, now];
  if (opts.teamId) { where.push('s.entity_type = ? AND s.team_id = ?'); params.push('team', opts.teamId); }
  if (opts.playerId) { where.push('s.entity_type = ? AND s.player_id = ?'); params.push('player', opts.playerId); }
  const limit = opts.limit ? `LIMIT ${Math.max(1, Math.floor(opts.limit))}` : '';
  return all<RawSponsor>(`${SPONSOR_SELECT} WHERE ${where.join(' AND ')} ORDER BY s.amount DESC, s.id DESC ${limit}`, ...params).map((r) => mapSponsor(r, now));
}

function validateSponsorInput(input: SponsorInput): void {
  if (input.name.trim().length < 2) throw badRequest('Укажите имя спонсора/компании.');
  if (!['company', 'person'].includes(input.kind)) throw badRequest('Некорректный тип спонсора.');
  if (!['team', 'player'].includes(input.entityType)) throw badRequest('Некорректный объект спонсорства.');
  if (input.entityType === 'team') {
    if (!input.teamId || !get('SELECT id FROM teams WHERE id = ?', input.teamId)) throw badRequest('Выберите команду.');
  } else if (!input.playerId || !get('SELECT id FROM players WHERE id = ?', input.playerId)) {
    throw badRequest('Выберите игрока.');
  }
  const s = new Date(input.startsAt).getTime();
  const e = new Date(input.endsAt).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) throw badRequest('Некорректные даты спонсорства.');
  if (e <= s) throw badRequest('Дата окончания должна быть позже даты начала.');
  if (!Number.isFinite(input.amount) || input.amount < 0) throw badRequest('Некорректная сумма.');
}

export function createSponsor(input: SponsorInput, adminId: number | null): number {
  return withTx(() => {
    validateSponsorInput(input);
    const r = run(
      `INSERT INTO sponsors (name, kind, entity_type, team_id, player_id, logo_url, amount, currency, starts_at, ends_at, status, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.name.trim(), input.kind, input.entityType,
      input.entityType === 'team' ? input.teamId ?? null : null,
      input.entityType === 'player' ? input.playerId ?? null : null,
      input.logoUrl ?? null, Math.round(input.amount), getSetting('currency', 'RUB'),
      input.startsAt, input.endsAt, input.status ?? 'active', input.notes?.trim() || null, adminId, nowIso(),
    );
    return r.lastInsertRowid;
  });
}

export function updateSponsor(id: number, input: SponsorInput): void {
  return withTx(() => {
    const cur = get<RawSponsor>('SELECT * FROM sponsors WHERE id = ?', id);
    if (!cur) throw notFound('Спонсор не найден.');
    validateSponsorInput(input);
    run(
      `UPDATE sponsors SET name = ?, kind = ?, entity_type = ?, team_id = ?, player_id = ?, logo_url = ?, amount = ?,
         starts_at = ?, ends_at = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?`,
      input.name.trim(), input.kind, input.entityType,
      input.entityType === 'team' ? input.teamId ?? null : null,
      input.entityType === 'player' ? input.playerId ?? null : null,
      input.logoUrl ?? null, Math.round(input.amount), input.startsAt, input.endsAt,
      input.status ?? 'active', input.notes?.trim() || null, nowIso(), id,
    );
  });
}

export function deleteSponsor(id: number): void {
  const r = run('DELETE FROM sponsors WHERE id = ?', id);
  if (r.changes === 0) throw notFound('Спонсор не найден.');
}

// ── Заявки на спонсорство ────────────────────────────────────────────────────

export interface SponsorshipApplicationInput {
  applicantName: string;
  company?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  targetType: 'team' | 'player';
  targetTeamId?: number | null;
  targetPlayerId?: number | null;
  amount: number;
  durationMonths: number;
  message?: string | null;
}

export interface SponsorshipLimits {
  teamMin: number;
  playerMin: number;
  maxMonths: number;
  symbol: string;
}

export function getSponsorshipLimits(): SponsorshipLimits {
  return {
    teamMin: getNumericSetting('team_sponsor_min', 80000),
    playerMin: getNumericSetting('player_sponsor_min', 15000),
    maxMonths: getNumericSetting('sponsor_max_months', 6),
    symbol: getSetting('currency_symbol', '₽'),
  };
}

export function submitSponsorshipApplication(input: SponsorshipApplicationInput): { id: number; minAmount: number } {
  const limits = getSponsorshipLimits();
  const minAmount = input.targetType === 'team' ? limits.teamMin : limits.playerMin;
  if (input.applicantName.trim().length < 2) throw badRequest('Укажите имя или название компании.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.contactEmail)) throw badRequest('Укажите корректный email для связи.');
  if (input.targetType === 'team') {
    if (!input.targetTeamId || !get('SELECT id FROM teams WHERE id = ?', input.targetTeamId)) throw badRequest('Выберите команду для спонсорства.');
  } else if (input.targetType === 'player') {
    if (!input.targetPlayerId || !get('SELECT id FROM players WHERE id = ?', input.targetPlayerId)) throw badRequest('Выберите игрока для спонсорства.');
  } else {
    throw badRequest('Выберите объект спонсорства: команду или игрока.');
  }
  if (!Number.isFinite(input.amount) || input.amount < minAmount) {
    throw badRequest(`Минимальная сумма спонсорства: ${formatMoney(minAmount, limits.symbol)}.`);
  }
  if (!Number.isInteger(input.durationMonths) || input.durationMonths < 1 || input.durationMonths > limits.maxMonths) {
    throw badRequest(`Срок спонсорства — от 1 до ${limits.maxMonths} месяцев (не более двух сезонов).`);
  }
  const r = run(
    `INSERT INTO sponsorship_applications (applicant_name, company, contact_email, contact_phone, target_type,
       target_team_id, target_player_id, amount, duration_months, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
    input.applicantName.trim().slice(0, 120), input.company?.trim().slice(0, 120) || null, input.contactEmail.trim().toLowerCase(),
    input.contactPhone?.trim().slice(0, 40) || null, input.targetType,
    input.targetType === 'team' ? input.targetTeamId ?? null : null,
    input.targetType === 'player' ? input.targetPlayerId ?? null : null,
    Math.round(input.amount), input.durationMonths, input.message?.trim().slice(0, 1000) || null, nowIso(),
  );
  return { id: r.lastInsertRowid, minAmount };
}

export function updateApplicationStatus(
  id: number,
  input: { status: 'new' | 'negotiating' | 'active' | 'completed' | 'rejected'; adminNotes?: string | null },
  adminId: number | null,
): void {
  const cur = get<{ id: number }>('SELECT id FROM sponsorship_applications WHERE id = ?', id);
  if (!cur) throw notFound('Заявка не найдена.');
  run(
    'UPDATE sponsorship_applications SET status = ?, admin_notes = ?, updated_at = ?, processed_by = ? WHERE id = ?',
    input.status, input.adminNotes?.trim() || null, nowIso(), adminId, id,
  );
}
