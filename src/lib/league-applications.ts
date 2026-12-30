import { all, get, run } from './db';
import { nowIso } from './utils';
import {
  isLeagueApplicationStatus,
  type LeagueApplication,
  type LeagueApplicationGoal,
  type LeagueApplicationStatus,
} from './league-applications-shared';

export type { LeagueApplication };

export interface CreateLeagueApplicationInput {
  name: string;
  contact: string;
  email?: string | null;
  goal: LeagueApplicationGoal;
  position?: string | null;
  message?: string | null;
  source?: string;
}

const POSITIONS = new Set(['GK', 'DEF', 'MID', 'FWD']);

interface RawRow {
  id: number;
  name: string;
  contact: string;
  email: string | null;
  goal: string;
  position: string | null;
  message: string | null;
  source: string;
  status: string;
  admin_note: string | null;
  processed_by: number | null;
  processed_by_name: string | null;
  processed_at: string | null;
  created_at: string;
}

const SELECT = `SELECT a.id, a.name, a.contact, a.email, a.goal, a.position, a.message, a.source, a.status,
                       a.admin_note, a.processed_by, u.display_name AS processed_by_name, a.processed_at, a.created_at
                FROM league_applications a
                LEFT JOIN users u ON u.id = a.processed_by`;

function mapRow(r: RawRow): LeagueApplication {
  return {
    id: r.id,
    name: r.name,
    contact: r.contact,
    email: r.email,
    goal: (r.goal as LeagueApplicationGoal) ?? 'player',
    position: r.position,
    message: r.message,
    source: r.source,
    status: isLeagueApplicationStatus(r.status) ? r.status : 'new',
    adminNote: r.admin_note,
    processedBy: r.processed_by,
    processedByName: r.processed_by_name,
    processedAt: r.processed_at,
    createdAt: r.created_at,
  };
}

export function createLeagueApplication(input: CreateLeagueApplicationInput): LeagueApplication {
  const now = nowIso();
  const position = input.position && POSITIONS.has(input.position) ? input.position : null;
  const r = run(
    `INSERT INTO league_applications (name, contact, email, goal, position, message, source, consent_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
    input.name.trim(),
    input.contact.trim(),
    input.email?.trim() || null,
    input.goal,
    position,
    input.message?.trim() || null,
    input.source?.trim() || 'site',
    now,
    now,
  );
  return getLeagueApplication(r.lastInsertRowid)!;
}

export function getLeagueApplication(id: number): LeagueApplication | null {
  const row = get<RawRow>(`${SELECT} WHERE a.id = ?`, id);
  return row ? mapRow(row) : null;
}

export function listLeagueApplications(status?: string | null): LeagueApplication[] {
  if (status && isLeagueApplicationStatus(status)) {
    return all<RawRow>(`${SELECT} WHERE a.status = ? ORDER BY a.created_at DESC, a.id DESC`, status).map(mapRow);
  }
  return all<RawRow>(`${SELECT} ORDER BY CASE a.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'accepted' THEN 2 ELSE 3 END, a.created_at DESC, a.id DESC`).map(mapRow);
}

export function countLeagueApplications(status?: LeagueApplicationStatus | null): number {
  if (status) {
    return get<{ c: number }>('SELECT COUNT(*) AS c FROM league_applications WHERE status = ?', status)?.c ?? 0;
  }
  return get<{ c: number }>('SELECT COUNT(*) AS c FROM league_applications')?.c ?? 0;
}

export function updateLeagueApplication(
  id: number,
  patch: { status?: LeagueApplicationStatus; adminNote?: string | null },
  adminId: number,
): LeagueApplication | null {
  const existing = getLeagueApplication(id);
  if (!existing) return null;
  const status = patch.status && isLeagueApplicationStatus(patch.status) ? patch.status : existing.status;
  const adminNote = patch.adminNote === undefined ? existing.adminNote : (patch.adminNote?.trim() || null);
  const now = nowIso();
  const isNew = status === 'new';
  const statusChanged = status !== existing.status;
  const processedBy = isNew ? null : (statusChanged || !existing.processedBy ? adminId : existing.processedBy);
  const processedAt = isNew ? null : (statusChanged || !existing.processedAt ? now : existing.processedAt);
  run(
    `UPDATE league_applications
     SET status = ?, admin_note = ?, processed_by = ?, processed_at = ?
     WHERE id = ?`,
    status,
    adminNote,
    processedBy,
    processedAt,
    id,
  );
  return getLeagueApplication(id);
}

export function deleteLeagueApplication(id: number): boolean {
  return run('DELETE FROM league_applications WHERE id = ?', id).changes > 0;
}
