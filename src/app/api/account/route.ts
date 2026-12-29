import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { getSessionUser, assertUser, clearSessionCookie } from '@/lib/auth';
import { updateProfile, deleteUserAccount, verifyUserPassword } from '@/lib/users';
import { badRequest } from '@/lib/errors';
import { safeHttpUrl } from '@/lib/format';

const patchSchema = z.object({
  displayName: z.string().trim().min(2, 'Имя — от 2 до 50 символов').max(50).optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  birthDate: z.string().nullable().optional(),
  parentalConsent: z.boolean().optional(),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']).optional(),
  number: z.coerce.number().int().min(0).max(99).nullable().optional(),
  bio: z.string().max(500, 'Не более 500 символов').nullable().optional(),
});

export const PATCH = route(async (req) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, patchSchema);
  const patch: Parameters<typeof updateProfile>[1] = {};
  if (body.displayName !== undefined) patch.displayName = body.displayName;
  if (body.avatarUrl !== undefined) {
    const url = body.avatarUrl ? safeHttpUrl(body.avatarUrl) : null;
    patch.avatarUrl = url;
  }
  if (body.birthDate !== undefined) patch.birthDate = body.birthDate || null;
  if (body.parentalConsent !== undefined) patch.parentalConsent = body.parentalConsent;
  if (body.position !== undefined) patch.position = body.position;
  if (body.number !== undefined) patch.number = body.number;
  if (body.bio !== undefined) patch.bio = body.bio;
  updateProfile(user.id, patch);
  return ok({ message: 'Профиль сохранён.' });
});

const deleteSchema = z.object({
  password: z.string().min(1, 'Введите пароль для подтверждения').max(72),
});

export const DELETE = route(async (req) => {
  const user = assertUser(await getSessionUser());
  const body = await parseBody(req, deleteSchema);
  if (!verifyUserPassword(user.id, body.password)) {
    throw badRequest('Неверный пароль. Удаление аккаунта отменено.', { password: 'Неверный пароль' });
  }
  deleteUserAccount(user.id);
  await clearSessionCookie();
  return ok({ message: 'Аккаунт удалён. Персональные данные обезличены.' });
});
