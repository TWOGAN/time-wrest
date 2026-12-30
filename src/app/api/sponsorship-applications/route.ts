import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { submitSponsorshipApplication } from '@/lib/sponsors';
import { formatMoney } from '@/lib/format';
import { notifyVkNewSponsorship } from '@/lib/vk';

const schema = z.object({
  applicantName: z.string().trim().min(2, 'Укажите имя или компанию').max(120),
  company: z.string().trim().max(120).optional().nullable(),
  contactEmail: z.string().trim().email('Укажите корректный email').max(120),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  targetType: z.enum(['team', 'player']),
  targetTeamId: z.coerce.number().int().positive().optional().nullable(),
  targetPlayerId: z.coerce.number().int().positive().optional().nullable(),
  amount: z.coerce.number().int('Сумма должна быть целым числом').positive('Укажите сумму'),
  durationMonths: z.coerce.number().int().min(1, 'Срок — от 1 месяца').max(6, 'Не более 6 месяцев (два сезона)'),
  message: z.string().trim().max(1000).optional().nullable(),
});

export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`sponsor-app:${ip}`, 8, 60 * 60 * 1000, 'Слишком много заявок. Попробуйте позже.');
  const body = await parseBody(req, schema);
  const res = submitSponsorshipApplication({
    applicantName: body.applicantName,
    company: body.company,
    contactEmail: body.contactEmail,
    contactPhone: body.contactPhone,
    targetType: body.targetType,
    targetTeamId: body.targetTeamId ?? null,
    targetPlayerId: body.targetPlayerId ?? null,
    amount: body.amount,
    durationMonths: body.durationMonths,
    message: body.message,
  });
  await notifyVkNewSponsorship({
    id: res.id,
    applicantName: body.applicantName,
    company: body.company ?? null,
    contactEmail: body.contactEmail,
    contactPhone: body.contactPhone ?? null,
    targetType: body.targetType,
    targetTeamId: body.targetTeamId ?? null,
    targetPlayerId: body.targetPlayerId ?? null,
    amount: body.amount,
    durationMonths: body.durationMonths,
    message: body.message ?? null,
  });
  return ok({
    id: res.id,
    message: `Заявка №${res.id} отправлена! Администратор лиги свяжется с вами. Минимальная сумма подтверждена: ${formatMoney(res.minAmount)}.`,
  });
});
