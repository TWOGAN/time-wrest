import { z } from 'zod';
import { route, ok, parseBody, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createDonation } from '@/lib/payments';
import { formatMoney } from '@/lib/format';
import { notifyVkNewDonation } from '@/lib/vk';

const schema = z.object({
  donorName: z.string().trim().max(80).optional().nullable(),
  donorEmail: z.string().trim().email('Укажите корректный email для чека').max(120),
  isAnonymous: z.boolean().optional(),
  amount: z.coerce.number().int('Сумма — целое число').positive('Укажите сумму доната'),
  message: z.string().trim().max(300).optional().nullable(),
  targetType: z.enum(['league', 'team', 'player']).optional().nullable(),
  targetTeamId: z.coerce.number().int().positive().optional().nullable(),
  targetPlayerId: z.coerce.number().int().positive().optional().nullable(),
});

export const POST = route(async (req) => {
  const ip = getIp(req);
  enforceRateLimit(`donation:${ip}`, 10, 15 * 60 * 1000, 'Слишком много попыток создания платежа. Попробуйте позже.');
  const body = await parseBody(req, schema);
  const res = await createDonation({
    donorName: body.donorName ?? null,
    donorEmail: body.donorEmail,
    isAnonymous: !!body.isAnonymous,
    amount: body.amount,
    message: body.message ?? null,
    targetType: body.targetType ?? 'league',
    targetTeamId: body.targetTeamId ?? null,
    targetPlayerId: body.targetPlayerId ?? null,
  });
  await notifyVkNewDonation({
    publicId: res.publicId,
    donorName: body.donorName ?? null,
    donorEmail: body.donorEmail,
    isAnonymous: !!body.isAnonymous,
    amount: body.amount,
    targetType: body.targetType ?? 'league',
    targetTeamId: body.targetTeamId ?? null,
    targetPlayerId: body.targetPlayerId ?? null,
    message: body.message ?? null,
    provider: res.provider,
  });
  return ok({
    ...res,
    message: `Платёж создан на сумму ${formatMoney(body.amount, '₽')}${res.provider === 'demo' ? ' (демо-режим)' : ''}. Перенаправляем на оплату…`,
  });
});
