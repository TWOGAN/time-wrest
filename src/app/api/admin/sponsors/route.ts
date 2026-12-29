import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { createSponsor } from '@/lib/sponsors';
import { logAudit } from '@/lib/audit';
import { safeHttpUrl, formatMoney } from '@/lib/format';
import { ApiError } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2, 'Укажите имя спонсора').max(120),
  kind: z.enum(['company', 'person']),
  entityType: z.enum(['team', 'player']),
  teamId: z.coerce.number().int().positive().nullable().optional(),
  playerId: z.coerce.number().int().positive().nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  amount: z.coerce.number().int().min(0).max(100000000),
  startsAt: z.string().min(10, 'Укажите дату начала'),
  endsAt: z.string().min(10, 'Укажите дату окончания'),
  status: z.enum(['active', 'completed', 'hidden']).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const POST = route(async (req) => {
  const admin = assertPermission(await getSessionUser(), 'sponsors.manage');
  const b = await parseBody(req, schema);
  const startsAt = new Date(b.startsAt);
  const endsAt = new Date(b.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new ApiError(400, 'Некорректные даты спонсорства.');
  const id = createSponsor({
    name: b.name, kind: b.kind, entityType: b.entityType, teamId: b.teamId ?? null, playerId: b.playerId ?? null,
    logoUrl: b.logoUrl ? safeHttpUrl(b.logoUrl) : null, amount: b.amount,
    startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), status: b.status ?? 'active', notes: b.notes ?? null,
  }, admin.id);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'sponsor.create', entityType: 'sponsor', entityId: id,
    summary: `Добавлен спонсор «${b.name}» (${b.entityType === 'team' ? 'команда' : 'игрок'}, ${formatMoney(b.amount)})`,
    details: { ...b, id }, ip: getIp(req),
  });
  return ok({ sponsorId: id, message: 'Спонсор добавлен.' });
});
