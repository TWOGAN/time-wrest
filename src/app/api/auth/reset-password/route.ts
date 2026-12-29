import { z } from 'zod';
import { route, ok, parseBody } from '@/lib/api';
import { get, run, withTx } from '@/lib/db';
import { hmacHex, hashPassword, bumpTokenVersion } from '@/lib/auth';
import { isStrongPassword } from '@/lib/users';
import { badRequest } from '@/lib/errors';
import { nowIso } from '@/lib/utils';

const schema = z.object({
  token: z.string().min(20, 'Некорректная ссылка восстановления'),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(72),
});

export const POST = route(async (req) => {
  const body = await parseBody(req, schema);
  if (!isStrongPassword(body.password)) {
    throw badRequest('Пароль должен быть от 8 символов и содержать буквы и цифры.', { password: 'Минимум 8 символов, буквы и цифры' });
  }
  const tokenHash = hmacHex(`reset:${body.token.trim()}`);
  const result = withTx(() => {
    const row = get<{ id: number; user_id: number; expires_at: string; used_at: string | null }>(
      'SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?', tokenHash,
    );
    if (!row || row.used_at || row.expires_at < nowIso()) return false;
    const user = get('SELECT id FROM users WHERE id = ?', row.user_id);
    if (!user) return false;
    run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(body.password), nowIso(), row.user_id);
    run('UPDATE password_resets SET used_at = ? WHERE id = ?', nowIso(), row.id);
    run('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL', nowIso(), row.user_id);
    bumpTokenVersion(row.user_id);
    return true;
  });
  if (!result) throw badRequest('Ссылка недействительна или истекла. Запросите восстановление пароля заново.');
  return ok({ message: 'Пароль изменён. Теперь вы можете войти с новым паролем.' });
});
