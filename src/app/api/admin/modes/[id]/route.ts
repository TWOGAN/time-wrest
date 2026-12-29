import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get, run } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { notFound, badRequest } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  tagline: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().min(10, 'Описание — минимум 10 символов').max(2000).optional(),
  schedule: z.string().trim().max(200).nullable().optional(),
  slotLimit: z.coerce.number().int().min(2, 'Минимум 2 слота').max(64).optional(),
  registrationDeadline: z.string().nullable().optional(),
  prizeInfo: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'modes.manage');
  const id = Number(params.id);
  const cur = get<{ id: number; name: string; description: string; schedule: string | null; tagline: string | null; slot_limit: number; registration_deadline: string | null; prize_info: string | null; is_active: number }>(
    'SELECT * FROM modes WHERE id = ?', id,
  );
  if (!cur) throw notFound('Режим не найден.');
  const b = await parseBody(req, schema);
  let deadline = cur.registration_deadline;
  if (b.registrationDeadline !== undefined) {
    if (b.registrationDeadline === null || b.registrationDeadline === '') deadline = null;
    else {
      const d = new Date(b.registrationDeadline);
      if (Number.isNaN(d.getTime())) throw badRequest('Некорректный дедлайн записи.');
      deadline = d.toISOString();
    }
  }
  run(
    'UPDATE modes SET name = ?, tagline = ?, description = ?, schedule = ?, slot_limit = ?, registration_deadline = ?, prize_info = ?, is_active = ? WHERE id = ?',
    b.name ?? cur.name, b.tagline !== undefined ? b.tagline : cur.tagline, b.description ?? cur.description,
    b.schedule !== undefined ? b.schedule : cur.schedule, b.slotLimit ?? cur.slot_limit, deadline,
    b.prizeInfo !== undefined ? b.prizeInfo : cur.prize_info, b.isActive !== undefined ? (b.isActive ? 1 : 0) : cur.is_active, id,
  );
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'mode.update', entityType: 'mode', entityId: id,
    summary: `Изменены настройки режима «${b.name ?? cur.name}»`, details: { before: cur, after: b }, ip: getIp(req),
  });
  return ok({ message: 'Настройки режима сохранены.' });
});
