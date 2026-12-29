'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Send, CheckCircle2, AlertCircle, LogIn } from 'lucide-react';
import Link from 'next/link';

export function TeamJoinPanel({ teamId, teamName, isGuest, loggedIn, loginNext }: { teamId: number; teamName: string; isGuest: boolean; loggedIn: boolean; loginNext: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!loggedIn) {
    return (
      <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
        <p className="small muted" style={{ marginBottom: 10 }}>Хотите играть за «{teamName}»? Войдите как игрок и подайте заявку — капитан её рассмотрит.</p>
        <Link href={`/login?next=${encodeURIComponent(loginNext)}`} className="btn btn-primary btn-block"><LogIn size={16} aria-hidden="true" /> Войти и подать заявку</Link>
      </div>
    );
  }

  if (isGuest) {
    return (
      <div className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
        <p className="small muted" style={{ marginBottom: 10 }}>Вы вошли как гость. Чтобы подавать заявки в команды, активируйте игровой профиль в личном кабинете.</p>
        <Link href="/account?tab=team" className="btn btn-primary btn-block">Активировать профиль игрока</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="alert alert--success">
        <CheckCircle2 size={18} aria-hidden="true" />
        <span>Заявка отправлена капитану «{teamName}». Ответ появится в личном кабинете, во вкладке «Команда».</span>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/teams/${teamId}/join-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setError(data.error ?? 'Не удалось отправить заявку.'); return; }
      setDone(true);
      router.refresh();
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card card--graphite card-pad" style={{ padding: '0.95rem' }}>
      <div className="label mb-1">Заявка на вступление</div>
      <p className="tiny muted" style={{ marginBottom: 8 }}>Капитан «{teamName}» подтвердит вступление. Один игрок может быть только в одной команде.</p>
      {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={16} aria-hidden="true" /><span>{error}</span></div>}
      <div className="field mb-2">
        <label className="label" htmlFor="join-msg">Сообщение капитану (необязательно)</label>
        <textarea id="join-msg" className="textarea" style={{ minHeight: 76 }} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Позиция, опыт, чем можете усилить команду…" />
      </div>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />} Подать заявку
      </button>
    </form>
  );
}
