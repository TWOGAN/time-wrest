import { all, get, run, withTx } from './db';
import { badRequest, conflict, forbidden, notFound } from './errors';
import { getCurrentSeason } from './season';
import { getActiveMembership, getPlayerByUserId, getTeamById, MIN_ROSTER } from './teams';
import { nowIso } from './utils';

export interface RegistrationResult {
  registrationId: number;
  modeName: string;
  tournamentId: number | null;
}

/**
 * Записать команду капитана в игровой режим (или в открытый месячный турнир).
 * Проверки: капитан, активная команда, минимум 6 игроков, дедлайн, лимит слотов, дубликаты.
 */
export function registerTeamInMode(userId: number, modeSlug: string): RegistrationResult {
  return withTx(() => {
    const player = getPlayerByUserId(userId);
    if (!player) throw badRequest('Нужен игровой профиль.');
    const membership = getActiveMembership(player.id);
    if (!membership) throw badRequest('Вы не состоите в команде. Создайте команду или вступите в существующую.');
    const team = getTeamById(membership.teamId);
    if (!team || team.status !== 'active') throw badRequest('Команда не найдена.');
    if (team.captainPlayerId !== player.id) throw forbidden('Записывать команду в режимы может только капитан.');

    const now = new Date();
    const nowStr = nowIso();
    const season = getCurrentSeason();
    if (!season) throw conflict('Сезон ещё не запущен администратором. Запись в режимы откроется после старта сезона.');

    const mode = get<{ id: number; slug: string; name: string; slot_limit: number; registration_deadline: string | null; is_active: number }>(
      'SELECT id, slug, name, slot_limit, registration_deadline, is_active FROM modes WHERE slug = ?', modeSlug,
    );
    if (!mode || !mode.is_active) throw notFound('Режим не найден или отключён.');

    const roster = get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM team_members WHERE team_id = ? AND left_at IS NULL', team.id,
    )?.c ?? 0;
    if (roster < MIN_ROSTER) {
      throw conflict(`В команде ${roster} ${roster === 1 ? 'игрок' : 'игрока'}. Для записи нужно минимум ${MIN_ROSTER} игроков (основа 6 + 2 запасных).`);
    }

    let tournamentId: number | null = null;
    let deadline: Date;
    let slotLimit: number;

    if (mode.slug === 'tournament') {
      const tournament = get<{ id: number; title: string; registration_deadline: string; slot_limit: number; status: string }>(
        "SELECT id, title, registration_deadline, slot_limit, status FROM tournaments WHERE season_id = ? AND status = 'registration' ORDER BY registration_deadline ASC, id ASC LIMIT 1",
        season.id,
      );
      if (!tournament) throw conflict('Сейчас нет открытой записи на месячный турнир. Следите за анонсами.');
      tournamentId = tournament.id;
      deadline = new Date(tournament.registration_deadline);
      slotLimit = tournament.slot_limit;
      if (now.getTime() > deadline.getTime()) throw conflict('Дедлайн записи на турнир уже прошёл.');
    } else {
      if (!mode.registration_deadline) throw conflict('Запись в этот режим закрыта.');
      deadline = new Date(mode.registration_deadline);
      slotLimit = mode.slot_limit;
      if (now.getTime() > deadline.getTime()) throw conflict('Дедлайн записи в этот режим уже прошёл.');
    }

    const dup = tournamentId
      ? get("SELECT id FROM registrations WHERE mode_id = ? AND tournament_id = ? AND team_id = ? AND status IN ('active','waitlist')", mode.id, tournamentId, team.id)
      : get("SELECT id FROM registrations WHERE mode_id = ? AND season_id = ? AND tournament_id IS NULL AND team_id = ? AND status IN ('active','waitlist')", mode.id, season.id, team.id);
    if (dup) throw conflict('Команда уже записана в этот режим.');

    const taken = tournamentId
      ? get<{ c: number }>("SELECT COUNT(*) AS c FROM registrations WHERE mode_id = ? AND tournament_id = ? AND status = 'active'", mode.id, tournamentId)?.c ?? 0
      : get<{ c: number }>("SELECT COUNT(*) AS c FROM registrations WHERE mode_id = ? AND season_id = ? AND tournament_id IS NULL AND status = 'active'", mode.id, season.id)?.c ?? 0;
    if (taken >= slotLimit) throw conflict(`Все слоты заняты (${slotLimit} из ${slotLimit}). Попробуйте в следующем сезоне или турнире.`);

    const r = run(
      "INSERT INTO registrations (mode_id, season_id, tournament_id, team_id, status, registered_by, created_at) VALUES (?, ?, ?, ?, 'active', ?, ?)",
      mode.id, season.id, tournamentId, team.id, userId, nowStr,
    );
    return { registrationId: r.lastInsertRowid, modeName: mode.name, tournamentId };
  });
}

export function cancelRegistrationByCaptain(userId: number, registrationId: number): void {
  withTx(() => {
    const reg = get<{ id: number; team_id: number; status: string; tournament_id: number | null; mode_id: number }>(
      'SELECT id, team_id, status, tournament_id, mode_id FROM registrations WHERE id = ?', registrationId,
    );
    if (!reg) throw notFound('Запись не найдена.');
    if (reg.status === 'cancelled') throw badRequest('Запись уже отменена.');
    const player = getPlayerByUserId(userId);
    const team = getTeamById(reg.team_id);
    if (!player || !team || team.captainPlayerId !== player.id) throw forbidden('Отменить запись может только капитан команды.');
    if (reg.tournament_id) {
      const t = get<{ status: string }>('SELECT status FROM tournaments WHERE id = ?', reg.tournament_id);
      if (t && t.status !== 'registration' && t.status !== 'upcoming') throw conflict('Турнир уже стартовал или завершён — запись нельзя отменить.');
    }
    run("UPDATE registrations SET status = 'cancelled', cancelled_at = ? WHERE id = ?", nowIso(), registrationId);
  });
}

export interface ModeRow {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  schedule: string | null;
  slotLimit: number;
  registrationDeadline: string | null;
  prizeInfo: string | null;
  sort: number;
  isActive: boolean;
}

export function listModes(): ModeRow[] {
  return all<{
    id: number; slug: string; name: string; tagline: string | null; description: string; schedule: string | null;
    slot_limit: number; registration_deadline: string | null; prize_info: string | null; sort: number; is_active: number;
  }>('SELECT * FROM modes ORDER BY sort ASC, id ASC').map((m) => ({
    id: m.id, slug: m.slug, name: m.name, tagline: m.tagline, description: m.description, schedule: m.schedule,
    slotLimit: m.slot_limit, registrationDeadline: m.registration_deadline, prizeInfo: m.prize_info,
    sort: m.sort, isActive: !!m.is_active,
  }));
}
