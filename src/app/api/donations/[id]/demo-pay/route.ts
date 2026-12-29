import { route, ok, getIp } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getDonationByPublicId, markDonationPaid } from '@/lib/payments';
import { badRequest, notFound } from '@/lib/errors';

/**
 * ДЕМО-ПЛАТЁЖНЫЙ ПРОВАЙДЕР: имитирует успешную оплату на стороне провайдера.
 * В продакшене с реальным провайдером (Stripe) этот маршрут отключён, а оплата
 * подтверждается только webhook-ом с проверкой подписи.
 */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const ip = getIp(req);
  enforceRateLimit(`demo-pay:${ip}`, 20, 10 * 60 * 1000);
  if ((process.env.PAYMENT_PROVIDER ?? 'demo').toLowerCase() === 'stripe' && process.env.STRIPE_SECRET_KEY) {
    throw badRequest('Демо-оплата недоступна: включён реальный платёжный провайдер.');
  }
  const donation = getDonationByPublicId(params.id);
  if (!donation) throw notFound('Платёж не найден.');
  if (donation.provider !== 'demo') throw badRequest('Этот платёж создан через внешнего провайдера.');
  if (donation.status === 'refunded') throw badRequest('Платёж возвращён.');
  const res = await markDonationPaid(donation.publicId, `demo_${Date.now()}`);
  if (!res) throw notFound('Платёж не найден.');
  return ok({
    status: res.donation.status,
    alreadyPaid: res.alreadyPaid,
    receiptEmail: res.donation.donorEmail,
    message: res.alreadyPaid ? 'Платёж уже был оплачен ранее.' : 'Оплата прошла успешно! Чек отправлен на почту.',
  });
});
