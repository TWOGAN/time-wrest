import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { get, run } from '@/lib/db';
import { hmacHex } from '@/lib/auth';
import { appUrl, sendMail } from '@/lib/mailer';
import { nowIso, randomToken } from '@/lib/utils';

const schema = z.object({
  email: z.string().trim().email('Укажите корректный email').max(120),
});

export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`forgot:${ip}`, 10, 15 * 60 * 1000, 'Слишком много запросов на восстановление. Повторите позже.');
  const body = await parseBody(req, schema);
  const email = body.email.trim().toLowerCase();
  const user = get<{ id: number; email: string; display_name: string; is_blocked: number }>(
    'SELECT id, email, display_name, is_blocked FROM users WHERE email = ? COLLATE NOCASE', email,
  );

  let demoResetUrl: string | undefined;
  if (user && !user.is_blocked) {
    const token = randomToken(32);
    const tokenHash = hmacHex(`reset:${token}`);
    const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    run('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL', user.id);
    run('INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)', user.id, tokenHash, expires, nowIso());
    const url = `${appUrl()}/reset-password?token=${token}`;
    await sendMail({
      to: user.email,
      subject: 'Восстановление пароля · TIME WREST',
      kind: 'password_reset',
      text: `Здравствуйте, ${user.display_name}!\n\nВы запросили восстановление пароля на сайте «TIME WREST».\nПерейдите по ссылке в течение часа:\n${url}\n\nЕсли вы не запрашивали восстановление — просто проигнорируйте это письмо. Пароль останется прежним.`,
    });
    // В демо-режиме (без реальной почты) показываем ссылку прямо на странице
    if (process.env.DEMO_HINTS === 'true' || process.env.NODE_ENV !== 'production') {
      demoResetUrl = url;
    }
  }

  return ok({
    message: 'Если аккаунт с таким email существует, мы отправили на него письмо со ссылкой для сброса пароля. Ссылка действует 1 час.',
    demoResetUrl,
  });
});
