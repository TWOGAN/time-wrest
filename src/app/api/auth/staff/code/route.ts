import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { findActiveAdminCode, setStaffTicket } from '@/lib/auth';
import { badRequest } from '@/lib/errors';

const schema = z.object({
  code: z.string().trim().min(4, 'Введите код работника').max(40),
});

/** Шаг 1 входа сотрудника: проверка одноразового кода и выдача короткого тикета (5 минут). */
export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`staff-code:${ip}`, 10, 10 * 60 * 1000, 'Слишком много попыток ввода кода. Повторите позже.');
  const body = await parseBody(req, schema);
  const found = findActiveAdminCode(body.code);
  if (!found) {
    throw badRequest('Код недействителен, уже использован или отозван. Проверьте код или запросите новый у администратора.', {
      code: 'Неверный или использованный код',
    });
  }
  await setStaffTicket(found.userId, found.tokenVersion, found.codeId);
  return ok({
    displayName: found.displayName,
    adminLevel: found.adminLevel,
    next: 'Введите логин и пароль сотрудника',
  });
});
