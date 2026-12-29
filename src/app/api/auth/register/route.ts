import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { verifyCaptcha } from '@/lib/captcha';
import { registerUser } from '@/lib/users';
import { setSessionCookie } from '@/lib/auth';
import { badRequest } from '@/lib/errors';

const schema = z.object({
  role: z.enum(['guest', 'player']),
  displayName: z.string().trim().min(2, 'Имя — минимум 2 символа').max(50, 'Имя — максимум 50 символов'),
  email: z.string().trim().email('Укажите корректный email').max(120),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(72, 'Пароль — максимум 72 символа'),
  birthDate: z.string().optional().nullable(),
  parentalConsent: z.boolean().optional(),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']).optional().nullable(),
  captchaToken: z.string().min(10, 'Пройдите проверку CAPTCHA'),
  captchaAnswer: z.string().trim().min(1, 'Ответьте на вопрос CAPTCHA'),
  agreeTerms: z.literal(true, { error: 'Нужно принять пользовательское соглашение' }),
  agreeData: z.literal(true, { error: 'Нужно согласие на обработку персональных данных' }),
});

export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`register:${ip}`, 15, 60 * 60 * 1000, 'Слишком много попыток регистрации. Попробуйте позже.');
  const body = await parseBody(req, schema);
  if (!verifyCaptcha(body.captchaToken, body.captchaAnswer)) {
    throw badRequest('Неверный ответ на проверочный вопрос. Попробуйте ещё раз.', { captchaAnswer: 'Неверный ответ' });
  }
  const { userId } = registerUser({
    role: body.role,
    email: body.email,
    password: body.password,
    displayName: body.displayName,
    birthDate: body.birthDate || null,
    parentalConsent: !!body.parentalConsent,
    position: body.position || null,
  });
  await setSessionCookie(userId, 1);
  return ok({ userId, role: body.role, redirect: body.role === 'player' ? '/account?tab=team' : '/account' });
});
