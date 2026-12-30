import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { verifyCaptcha } from '@/lib/captcha';
import { createLeagueApplication } from '@/lib/league-applications';
import { notifyVkNewLeagueApplication } from '@/lib/vk';
import { badRequest } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2, 'Имя — минимум 2 символа').max(80, 'Имя — максимум 80 символов'),
  contact: z.string().trim().min(3, 'Укажите телефон, VK или Telegram для связи').max(120, 'Контакт слишком длинный'),
  email: z.union([z.literal(''), z.string().trim().email('Укажите корректный email').max(120)]).optional().nullable(),
  goal: z.enum(['player', 'team', 'other']).default('player'),
  position: z.union([z.literal(''), z.enum(['GK', 'DEF', 'MID', 'FWD'])]).optional().nullable(),
  message: z.string().trim().max(1000, 'Сообщение — до 1000 символов').optional().nullable(),
  website: z.string().max(200).optional().nullable(),
  captchaToken: z.string().min(10, 'Пройдите проверку CAPTCHA'),
  captchaAnswer: z.string().trim().min(1, 'Ответьте на вопрос CAPTCHA'),
  agreeData: z.literal(true, { error: 'Нужно согласие на обработку персональных данных' }),
});

const SUCCESS_MESSAGE = 'Заявка получена! Администратор лиги свяжется с вами по указанному контакту.';

/** Публичная заявка на вступление в лигу: сохраняется на сайте и отправляется в ВК администратору. */
export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`league-application:${ip}`, 8, 60 * 60 * 1000, 'Слишком много заявок. Попробуйте позже или напишите нам в ВК.');
  const body = await parseBody(req, schema);

  // Ловушка для ботов: поле скрыто от людей. При заполнении делаем вид, что всё хорошо, но ничего не сохраняем.
  if (body.website && body.website.trim()) {
    return ok({ id: 0, message: SUCCESS_MESSAGE });
  }

  if (!verifyCaptcha(body.captchaToken, body.captchaAnswer)) {
    throw badRequest('Неверный ответ на проверочный вопрос. Попробуйте ещё раз.', { captchaAnswer: 'Неверный ответ' });
  }

  const app = createLeagueApplication({
    name: body.name,
    contact: body.contact,
    email: body.email ? body.email : null,
    goal: body.goal,
    position: body.position ? body.position : null,
    message: body.message || null,
    source: 'site',
  });

  await notifyVkNewLeagueApplication({
    id: app.id,
    name: app.name,
    contact: app.contact,
    email: app.email,
    goal: app.goal,
    position: app.position,
    message: app.message,
    source: app.source,
  });

  return ok({ id: app.id, message: SUCCESS_MESSAGE });
});
