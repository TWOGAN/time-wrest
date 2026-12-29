import { NextResponse } from 'next/server';
import { verifyStripeSignature, markDonationPaid } from '@/lib/payments';

/**
 * Webhook Stripe: сырое тело + заголовок Stripe-Signature.
 * Подпись проверяется HMAC-SHA256 с допуском по времени; без валидной подписи — 400.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'Stripe webhook secret is not configured' }, { status: 503 });
  const raw = await req.text();
  const signature = req.headers.get('stripe-signature');
  if (!verifyStripeSignature(raw, signature, secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  let event: { type?: string; data?: { object?: { client_reference_id?: string; id?: string; metadata?: { public_id?: string } } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
  if (event.type === 'checkout.session.completed') {
    const obj = event.data?.object;
    const pid = obj?.metadata?.public_id ?? obj?.client_reference_id;
    if (pid) await markDonationPaid(pid, obj?.id ?? null);
  }
  return NextResponse.json({ received: true });
}
