import { NextResponse } from 'next/server';
import { confirmYooKassaPayment, cancelYooKassaPayment } from '@/lib/payments';

/**
 * HTTP-уведомления ЮKassa (webhook): https://yookassa.ru/developers/using-api/webhooks
 * Адрес для настройки в личном кабинете ЮKassa: {APP_URL}/api/payments/webhook/yookassa
 *
 * Безопасность: телу уведомления не доверяем — при событии payment.succeeded/canceled
 * перепроверяем платёж через API ЮKassa (GET /v3/payments/{id}) с нашими ключами
 * и только потом меняем статус доната (идемпотентно).
 */
export async function POST(req: Request) {
  let body: { type?: string; event?: string; object?: { id?: string; status?: string } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const event = body.event;
  const paymentId = body.object?.id;
  if (!event || !paymentId) return NextResponse.json({ received: true });

  if (event === 'payment.succeeded') {
    const res = await confirmYooKassaPayment(paymentId);
    if (!res.ok) {
      console.error('[yookassa webhook] payment.succeeded не подтверждён:', res.error);
      return NextResponse.json({ received: true, confirmed: false, error: res.error });
    }
    return NextResponse.json({ received: true, confirmed: true, publicId: res.publicId });
  }

  if (event === 'payment.canceled') {
    const res = await cancelYooKassaPayment(paymentId);
    if (!res.ok) console.error('[yookassa webhook] payment.canceled:', res.error);
    return NextResponse.json({ received: true, canceled: res.changed });
  }

  return NextResponse.json({ received: true });
}
