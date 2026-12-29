import { NextResponse } from 'next/server';
import { verifyDemoWebhookSignature, markDonationPaid } from '@/lib/payments';

/**
 * Демонстрационный webhook: проверяет HMAC-подпись `x-demo-signature`
 * (sha256 HMAC от сырого тела с PAYMENT_WEBHOOK_SECRET) и подтверждает платёж.
 * Используется в интеграционных тестах и для демонстрации проверки подписей.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get('x-demo-signature');
  if (!verifyDemoWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  let payload: { event?: string; publicId?: string; providerPaymentId?: string };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
  if (payload.event === 'payment.succeeded' && payload.publicId) {
    const res = await markDonationPaid(payload.publicId, payload.providerPaymentId ?? 'demo_webhook');
    return NextResponse.json({ received: true, status: res?.donation.status ?? 'not_found' });
  }
  return NextResponse.json({ received: true });
}
