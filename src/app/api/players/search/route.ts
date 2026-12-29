import { route, ok } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { unauthorized } from '@/lib/errors';
import { searchFreePlayers } from '@/lib/data';

/** Поиск свободных агентов (игроков без команды) для приглашения капитаном. */
export const GET = route(async (req) => {
  const user = await getSessionUser();
  if (!user) throw unauthorized();
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60);
  if (q.trim().length < 2) return ok({ players: [] });
  return ok({ players: searchFreePlayers(q, 10) });
});
