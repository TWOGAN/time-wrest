import { run } from './db';
import { nowIso } from './utils';

export interface AuditInput {
  adminId?: number | null;
  adminName?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: number | null;
  summary: string;
  details?: unknown;
  ip?: string | null;
}

/** Запись в журнал действий администраторов (кто, когда, что изменил). */
export function logAudit(input: AuditInput): number {
  const r = run(
    `INSERT INTO audit_log (admin_id, admin_name, action, entity_type, entity_id, summary, details_json, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.adminId ?? null,
    input.adminName ?? 'Система',
    input.action,
    input.entityType ?? null,
    input.entityId ?? null,
    input.summary,
    input.details === undefined ? null : JSON.stringify(input.details),
    input.ip ?? null,
    nowIso(),
  );
  return r.lastInsertRowid;
}
