import { all, get, run, withTx } from './db';
import { logAudit } from './audit';
import { badRequest, conflict, notFound } from './errors';
import { recalculateSeason } from './ratings';
import { nowIso } from './utils';

export interface TournamentResultInput {
  place: 1 | 2 | 3;
  teamId: number;
}

export interface FinalizeOptions {
  adminId: number | null;
  adminName: string;
  ip?: string | null;
}

/**
 * Финализировать месячный турнир: зафиксировать топ-3, выдать бонусные очки
 * и трофеи (снимок состава на момент финализации), пересчитать рейтинг сезона.
 * Повторный вызов перезаписывает результаты (удобно при исправлении ошибки).
 */
export function finalizeTournament(tournamentId: number, results: TournamentResultInput[], opts: FinalizeOptions): {
  tournamentId: number;
  recalc: { seasonId: number; matches: number; ratedPlayers: number; ratedTeams: number };
} {
  return withTx(() => {
    const t = get<{ id: number; season_id: number; title: string; status: string; month: string }>(
      'SELECT id, season_id, title, status, month FROM tournaments WHERE id = ?', tournamentId,
    );
    if (!t) throw notFound('Турнир не найден.');
    if (t.status === 'cancelled') throw conflict('Турнир отменён.');
    if (!results || results.length === 0) throw badRequest('Укажите победителей турнира (места 1–3).');

    const places = new Set<number>();
    const teams = new Set<number>();
    const prepared: Array<{ place: number; teamId: number; roster: number[] }> = [];
    for (const r of results) {
      if (![1, 2, 3].includes(r.place)) throw badRequest('Место должно быть от 1 до 3.');
      if (places.has(r.place)) throw badRequest('Места не должны повторяться.');
      if (teams.has(r.teamId)) throw badRequest('Одна команда не может занимать два места.');
      places.add(r.place);
      teams.add(r.teamId);
      const reg = get<{ id: number }>(
        "SELECT id FROM registrations WHERE tournament_id = ? AND team_id = ? AND status = 'active'", tournamentId, r.teamId,
      );
      if (!reg) throw badRequest('Призёром может быть только команда, записанная в этот турнир.');
      const roster = all<{ player_id: number }>(
        'SELECT player_id FROM team_members WHERE team_id = ? AND left_at IS NULL ORDER BY is_captain DESC, roster_role ASC, player_id ASC',
        r.teamId,
      ).map((x) => x.player_id);
      if (roster.length === 0) throw badRequest('В команде-призёре нет игроков.');
      prepared.push({ place: r.place, teamId: r.teamId, roster });
    }

    const now = nowIso();
    const previous = all<{ place: number; team_id: number }>('SELECT place, team_id FROM tournament_results WHERE tournament_id = ?', tournamentId);
    run('DELETE FROM tournament_results WHERE tournament_id = ?', tournamentId);
    run('DELETE FROM trophies WHERE tournament_id = ?', tournamentId);

    for (const p of prepared.sort((a, b) => a.place - b.place)) {
      run(
        'INSERT INTO tournament_results (tournament_id, place, team_id, roster_json, created_at) VALUES (?, ?, ?, ?, ?)',
        tournamentId, p.place, p.teamId, JSON.stringify(p.roster), now,
      );
      if (p.place === 1) {
        const team = get<{ name: string }>('SELECT name FROM teams WHERE id = ?', p.teamId);
        run(
          "INSERT INTO trophies (kind, title, season_id, tournament_id, team_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)",
          `Обладатель трофея «${t.title}»`, t.season_id, tournamentId, p.teamId, now,
        );
        for (const pid of p.roster) {
          run(
            "INSERT INTO trophies (kind, title, season_id, tournament_id, player_id, place, awarded_at) VALUES ('monthly_cup', ?, ?, ?, ?, 1, ?)",
            `Победитель «${t.title}»`, t.season_id, tournamentId, pid, now,
          );
        }
        void team;
      }
    }

    run("UPDATE tournaments SET status = 'completed', updated_at = ? WHERE id = ?", now, tournamentId);

    const recalc = recalculateSeason(t.season_id);
    logAudit({
      adminId: opts.adminId,
      adminName: opts.adminName,
      action: 'tournament.finalize',
      entityType: 'tournament',
      entityId: tournamentId,
      summary: `Турнир «${t.title}» завершён, итоги внесены и очки пересчитаны`,
      details: { tournamentId, previous, results: prepared },
      ip: opts.ip,
    });
    return { tournamentId, recalc };
  });
}

export interface TournamentInput {
  seasonId: number;
  title: string;
  month: string;
  description: string | null;
  registrationDeadline: string;
  slotLimit: number;
  status: 'upcoming' | 'registration' | 'ongoing' | 'completed' | 'cancelled';
  prizeInfo: string | null;
}

export function createTournament(input: TournamentInput): number {
  if (!/^\d{4}-\d{2}$/.test(input.month)) throw badRequest('Месяц турнира укажите в формате ГГГГ-ММ.');
  if (Number.isNaN(new Date(input.registrationDeadline).getTime())) throw badRequest('Некорректный дедлайн записи.');
  const season = get('SELECT id FROM seasons WHERE id = ?', input.seasonId);
  if (!season) throw badRequest('Сезон не найден.');
  const r = run(
    `INSERT INTO tournaments (season_id, title, month, description, registration_deadline, slot_limit, status, prize_info, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.seasonId, input.title.trim(), input.month, input.description, input.registrationDeadline,
    input.slotLimit, input.status, input.prizeInfo, nowIso(),
  );
  return r.lastInsertRowid;
}

export function updateTournament(tournamentId: number, input: Partial<TournamentInput>): void {
  const t = get<{ id: number }>('SELECT id FROM tournaments WHERE id = ?', tournamentId);
  if (!t) throw notFound('Турнир не найден.');
  const cur = get<{
    season_id: number; title: string; month: string; description: string | null; registration_deadline: string;
    slot_limit: number; status: string; prize_info: string | null;
  }>('SELECT * FROM tournaments WHERE id = ?', tournamentId)!;
  const next = {
    seasonId: input.seasonId ?? cur.season_id,
    title: input.title ?? cur.title,
    month: input.month ?? cur.month,
    description: input.description !== undefined ? input.description : cur.description,
    registrationDeadline: input.registrationDeadline ?? cur.registration_deadline,
    slotLimit: input.slotLimit ?? cur.slot_limit,
    status: input.status ?? cur.status,
    prizeInfo: input.prizeInfo !== undefined ? input.prizeInfo : cur.prize_info,
  };
  run(
    `UPDATE tournaments SET season_id = ?, title = ?, month = ?, description = ?, registration_deadline = ?,
       slot_limit = ?, status = ?, prize_info = ?, updated_at = ? WHERE id = ?`,
    next.seasonId, next.title.trim(), next.month, next.description, next.registrationDeadline,
    next.slotLimit, next.status, next.prizeInfo, nowIso(), tournamentId,
  );
}
