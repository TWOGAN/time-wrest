import { route, ok } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { leaveTeam } from '@/lib/teams';

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const user = assertUser(await getSessionUser());
  const res = leaveTeam(user.id, Number(params.id));
  return ok({ ...res, message: res.disbanded ? 'Вы были единственным участником — команда расформирована.' : 'Вы покинули команду.' });
});
