import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { registerTeamInMode } from '@/lib/modes';

const schema = z.object({ modeSlug: z.enum(['game', 'rating', 'tournament']) });

export const POST = route(async (req) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, schema);
  const res = registerTeamInMode(user.id, body.modeSlug);
  return ok({ ...res, message: `Команда записана в режим «${res.modeName}».` });
});
