import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { getPlayerByUserId } from '@/lib/teams';
import { get, run } from '@/lib/db';
import { forbidden, notFound } from '@/lib/errors';
import { nowIso } from '@/lib/utils';
import { decideJoinRequest } from '@/lib/teams';

const schema = z.object({ action: z.enum(['approve', 'reject']) });

/** Капитан подтверждает или отклоняет заявку на вступление в команду. */
export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, schema);
  const res = decideJoinRequest(user.id, Number(params.id), body.action);
  return ok({ ...res, message: body.action === 'approve' ? 'Игрок добавлен в состав.' : 'Заявка отклонена.' });
});

/** Игрок отзывает свою заявку на вступление в команду. */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = assertUser(await getSessionUser());
  const player = getPlayerByUserId(user.id);
  const reqRow = get<{ id: number; player_id: number; status: string }>('SELECT id, player_id, status FROM team_join_requests WHERE id = ?', Number(params.id));
  if (!reqRow) throw notFound('Заявка не найдена.');
  const isOwner = !!player && reqRow.player_id === player.id;
  if (!isOwner && !hasPermission(user, 'users.manage')) throw forbidden('Можно отозвать только свою заявку.');
  if (reqRow.status !== 'pending') throw forbidden('Заявка уже обработана.');
  run("UPDATE team_join_requests SET status = 'cancelled', decided_at = ? WHERE id = ?", nowIso(), reqRow.id);
  return ok({ message: 'Заявка отозвана.' });
});
