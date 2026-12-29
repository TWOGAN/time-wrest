'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, Mail, KeyRound } from 'lucide-react';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [demoUrl, setDemoUrl] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    setDemoUrl('');
    try {
      const res = await fetch('/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string; demoResetUrl?: string };
      if (!res.ok) { setError(data.error ?? 'Не удалось отправить запрос.'); return; }
      setMessage(data.message ?? 'Письмо отправлено.');
      if (data.demoResetUrl) setDemoUrl(data.demoResetUrl);
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card card--cut card-pad" noValidate>
      <h2 className="display" style={{ fontSize: '1.8rem', marginBottom: 6 }}>Восстановление пароля</h2>
      <p className="small muted" style={{ marginBottom: 16 }}>Укажите email аккаунта — мы отправим ссылку для сброса пароля. Ссылка действует 1 час.</p>
      {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
      {message && (
        <div className="alert alert--success mb-2" role="status">
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>
            {message}
            {demoUrl && (
              <><br /><strong>Демо-режим (письма не уходят наружу):</strong>{' '}<Link href={demoUrl} style={{ textDecoration: 'underline', wordBreak: 'break-all' }}>открыть ссылку для сброса пароля</Link></>
            )}
          </span>
        </div>
      )}
      <div className="field mb-3">
        <label className="label" htmlFor="forgot-email">Email</label>
        <input id="forgot-email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
      </div>
      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
        {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Mail size={18} aria-hidden="true" />} Отправить ссылку
      </button>
      <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}><Link href="/login" style={{ textDecoration: 'underline' }}>← Вернуться ко входу</Link></p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('Пароли не совпадают.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) { setError(data.error ?? 'Не удалось изменить пароль.'); return; }
      setDone(true);
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="card card-pad">
        <div className="alert alert--warn"><AlertCircle size={17} aria-hidden="true" /><span>В ссылке нет токена восстановления. Запросите новое письмо на странице <Link href="/forgot-password" style={{ textDecoration: 'underline' }}>восстановления пароля</Link>.</span></div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="card card-pad" style={{ textAlign: 'center' }}>
        <CheckCircle2 size={44} aria-hidden="true" style={{ color: 'var(--green-400)', margin: '0 auto 12px' }} />
        <h2 className="display" style={{ fontSize: '1.7rem', marginBottom: 8 }}>Пароль изменён</h2>
        <p className="small muted" style={{ marginBottom: 16 }}>Все старые сессии завершены. Войдите с новым паролем.</p>
        <Link href="/login" className="btn btn-primary">Перейти ко входу</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card card--cut card-pad" noValidate>
      <h2 className="display" style={{ fontSize: '1.8rem', marginBottom: 6 }}>Новый пароль</h2>
      <p className="small muted" style={{ marginBottom: 16 }}>Придумайте пароль от 8 символов, содержащий буквы и цифры.</p>
      {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}
      <div className="field mb-2">
        <label className="label" htmlFor="reset-pass">Новый пароль</label>
        <input id="reset-pass" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <div className="field mb-3">
        <label className="label" htmlFor="reset-pass2">Повторите пароль</label>
        <input id="reset-pass2" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </div>
      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
        {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />} Сохранить новый пароль
      </button>
    </form>
  );
}
