'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[ui] Ошибка страницы:', error);
  }, [error]);

  return (
    <section className="error-page">
      <div className="container">
        <div className="error-page__code" aria-hidden="true">500</div>
        <div className="eyebrow" style={{ justifyContent: 'center' }}>Технический перерыв</div>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 4.6vw, 3.2rem)', margin: '10px 0 10px' }}>Что-то пошло не по плану</h1>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto 22px' }}>
          На сервере произошла ошибка — мы уже записали её в журнал. Попробуйте обновить страницу через несколько секунд.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => reset()}><RefreshCw size={16} aria-hidden="true" /> Попробовать снова</button>
          <Link href="/" className="btn btn-outline"><Home size={16} aria-hidden="true" /> На главную</Link>
        </div>
        {error.digest && (
          <p className="tiny dim" style={{ marginTop: 18, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={13} aria-hidden="true" /> Код ошибки для обращения в поддержку: {error.digest}
          </p>
        )}
      </div>
    </section>
  );
}
