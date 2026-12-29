import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { deleteSponsor, updateSponsor } from '@/lib/sponsors';
import { logAudit } from '@/lib/audit';
import { safeHttpUrl, formatMoney } from '@/lib/format';
import { ApiError } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(['company', 'person']),
  entityType: z.enum(['team', 'player']),
  teamId: z.coerce.number().int().positive().nullable().optional(),
  playerId: z.coerce.number().int().positive().nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  amount: z.coerce.number().int().min(0).max(100000000),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
  status: z.enum(['active', 'completed', 'hidden']).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'sponsors.manage');
  const id = Number(params.id);
  const b = await parseBody(req, schema);
  const startsAt = new Date(b.startsAt);
  const endsAt = new Date(b.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new ApiError(400, 'Некорректные даты спонсорства.');
  updateSponsor(id, {
    name: b.name, kind: b.kind, entityType: b.entityType, teamId: b.teamId ?? null, playerId: b.playerId ?? null,
    logoUrl: b.logoUrl ? safeHttpUrl(b.logoUrl) : null, amount: b.amount,
    startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), status: b.status ?? 'active', notes: b.notes ?? null,
  });
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'sponsor.update', entityType: 'sponsor', entityId: id,
    summary: `Изменён спонсор «${b.name}» (${formatMoney(b.amount)}, статус: ${b.status ?? 'active'})`,
    details: { ...b, id }, ip: getIp(req),
  });
  return ok({ message: 'Спонсор сохранён.' });
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'sponsors.manage');
  const id = Number(params.id);
  deleteSponsor(id);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'sponsor.delete', entityType: 'sponsor', entityId: id,
    summary: `Удалён спонсор #${id}`, ip: getIp(req),
  });
  return ok({ message: 'Спонсор удалён.' });
});
