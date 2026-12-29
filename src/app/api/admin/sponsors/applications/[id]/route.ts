import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get } from '@/lib/db';
import { updateApplicationStatus } from '@/lib/sponsors';
import { logAudit } from '@/lib/audit';
import { notFound } from '@/lib/errors';

const schema = z.object({
  status: z.enum(['new', 'negotiating', 'active', 'completed', 'rejected']),
  adminNotes: z.string().trim().max(1000).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'sponsors.manage');
  const id = Number(params.id);
  const cur = get<{ id: number; applicant_name: string; status: string }>('SELECT id, applicant_name, status FROM sponsorship_applications WHERE id = ?', id);
  if (!cur) throw notFound('Заявка не найдена.');
  const b = await parseBody(req, schema);
  updateApplicationStatus(id, { status: b.status, adminNotes: b.adminNotes ?? null }, admin.id);
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'sponsor_application.update', entityType: 'sponsorship_application', entityId: id,
    summary: `Заявка №${id} (${cur.applicant_name}): статус «${cur.status}» → «${b.status}»`,
    details: { before: cur.status, after: b.status, adminNotes: b.adminNotes ?? null }, ip: getIp(req),
  });
  return ok({ message: 'Статус заявки обновлён.' });
});
