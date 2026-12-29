import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { getSessionUser, assertPermission } from '@/lib/auth';
import { get, run, withTx } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { notFound, badRequest } from '@/lib/errors';
import { nowIso } from '@/lib/utils';

const schema = z.object({
  displayName: z.string().trim().min(2, 'Имя — от 2 до 50 символов').max(50).optional(),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']).optional(),
  number: z.coerce.number().int().min(0).max(99).nullable().optional(),
  bio: z.string().trim().max(500).nullable().optional(),
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const admin = assertPermission(await getSessionUser(), 'teams.manage');
  const playerId = Number(params.id);
  const cur = get<{ id: number; display_name: string; position: string; number: number | null; bio: string | null; user_id: number | null }>(
    'SELECT id, display_name, position, number, bio, user_id FROM players WHERE id = ?', playerId,
  );
  if (!cur) throw notFound('Игрок не найден.');
  const b = await parseBody(req, schema);
  withTx(() => {
    const next = {
      displayName: b.displayName ?? cur.display_name,
      position: b.position ?? cur.position,
      number: b.number !== undefined ? b.number : cur.number,
      bio: b.bio !== undefined ? b.bio : cur.bio,
    };
    if (next.number != null && (next.number < 0 || next.number > 99)) throw badRequest('Номер — от 0 до 99.');
    run('UPDATE players SET display_name = ?, position = ?, number = ?, bio = ? WHERE id = ?', next.displayName, next.position, next.number, next.bio?.trim() || null, playerId);
    if (cur.user_id && next.displayName !== cur.display_name) {
      run('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?', next.displayName, nowIso(), cur.user_id);
    }
  });
  logAudit({
    adminId: admin.id, adminName: admin.displayName, action: 'player.update', entityType: 'player', entityId: playerId,
    summary: `Изменена карточка игрока «${cur.display_name}»`,
    details: { before: cur, after: { ...cur, ...b } }, ip: getIp(req),
  });
  return ok({ message: 'Карточка игрока сохранена.' });
});
