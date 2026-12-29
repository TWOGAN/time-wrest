import { route, ok } from '@/lib/api';
import { getSessionUser, assertUser } from '@/lib/auth';
import { cancelRegistrationByCaptain } from '@/lib/modes';

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = assertUser(await getSessionUser());
  cancelRegistrationByCaptain(user.id, Number(params.id));
  return ok({ message: 'Запись команды отменена.' });
});
