'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, Loader2 } from 'lucide-react';

/** Кнопка демо-оплаты: имитирует подтверждение платежа на стороне тестового провайдера. */
export function DemoPayButton({ publicId, amountLabel }: { publicId: string; amountLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pay() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/donations/${encodeURIComponent(publicId)}/demo-pay`, { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) { setError(data.error ?? 'Оплата не прошла.'); return; }
      router.refresh();
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {error && <div className="alert alert--error mb-2" role="alert">{error}</div>}
      <button type="button" className="btn btn-primary btn-block btn-lg" onClick={pay} disabled={busy}>
        {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <CreditCard size={18} aria-hidden="true" />} Оплатить {amountLabel} (демо)
      </button>
    </div>
  );
}
