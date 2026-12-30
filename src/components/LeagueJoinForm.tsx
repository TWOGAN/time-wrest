'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Send } from 'lucide-react';
import {
  LEAGUE_APPLICATION_GOAL_LABELS,
  LEAGUE_APPLICATION_GOALS,
  type LeagueApplicationGoal,
} from '@/lib/league-applications-shared';

const POSITIONS: Array<[string, string]> = [
  ['', 'Не знаю / любая'],
  ['GK', 'Вратарь'],
  ['DEF', 'Защитник'],
  ['MID', 'Полузащитник'],
  ['FWD', 'Нападающий'],
];

interface DoneState {
  id: number;
  message: string;
}

/** Публичная форма «Заявка на вступление в лигу» (сохраняется на сайте и уходит в ВК администратору). */
export function LeagueJoinForm() {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [goal, setGoal] = useState<LeagueApplicationGoal>('player');
  const [position, setPosition] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [agreeData, setAgreeData] = useState(false);
  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<DoneState | null>(null);

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const res = await fetch('/api/captcha', { cache: 'no-store' });
      const data = (await res.json()) as { question?: string; token?: string };
      setCaptchaQuestion(data.question ?? '');
      setCaptchaToken(data.token ?? '');
      setCaptchaAnswer('');
    } catch {
      setCaptchaQuestion('Не удалось загрузить вопрос — нажмите «Обновить»');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => { void loadCaptcha(); }, [loadCaptcha]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setFields({});
    setBusy(true);
    try {
      const res = await fetch('/api/league-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, contact, email: email.trim() || null, goal, position: position || null,
          message: message.trim() || null, website,
          captchaToken, captchaAnswer, agreeData,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; id?: number; message?: string; error?: string; fields?: Record<string, string> };
      if (!res.ok) {
        setError(data.error ?? 'Не удалось отправить заявку. Попробуйте ещё раз.');
        setFields(data.fields ?? {});
        if (data.fields?.captchaAnswer || data.error?.toLowerCase().includes('капч') || data.error?.includes('проверочный')) void loadCaptcha();
        return;
      }
      setDone({ id: Number(data.id ?? 0), message: data.message ?? 'Заявка получена!' });
    } catch {
      setError('Сеть недоступна. Попробуйте ещё раз чуть позже.');
    } finally {
      setBusy(false);
    }
  }

  function resetForm() {
    setDone(null);
    setError('');
    setFields({});
    setCaptchaAnswer('');
    void loadCaptcha();
  }

  if (done) {
    return (
      <div className="card card-pad join-success" role="status" data-testid="join-success">
        <span style={{ display: 'inline-flex', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', background: 'rgba(85,198,144,0.14)', border: '1px solid rgba(85,198,144,0.4)', color: 'var(--green-400)' }}>
          <CheckCircle2 size={24} aria-hidden="true" />
        </span>
        <h2 style={{ fontSize: 'clamp(1.5rem, 3vw, 1.9rem)', margin: '14px 0 8px' }}>Заявка отправлена</h2>
        <p className="muted" style={{ margin: 0 }}>{done.message}</p>
        {done.id > 0 && (
          <p className="small dim" style={{ marginTop: 8 }}>
            Номер обращения: <strong style={{ color: 'var(--silver-50)' }}>№{done.id}</strong>. Заявка уже видна администратору лиги на сайте
            {done.id > 0 ? ' и отправлена в ВК' : ''}.
          </p>
        )}
        <div className="alert alert--success" style={{ marginTop: 16 }}>
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>Что дальше: администратор свяжется с вами по указанному контакту, чтобы обсудить формат, команду и расписание.</span>
        </div>
        <div className="flex flex-wrap gap-2" style={{ marginTop: 18 }}>
          <Link href="/register?role=player" className="btn btn-primary">Создать аккаунт игрока</Link>
          <Link href="/" className="btn btn-outline">На главную</Link>
          <button type="button" className="btn btn-ghost" onClick={resetForm}>Отправить ещё одну</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="card card-pad" style={{ padding: 'clamp(20px, 3vw, 32px)' }}>
      <h2 style={{ fontSize: 'clamp(1.35rem, 2.4vw, 1.7rem)', marginBottom: 6 }}>Расскажите о себе</h2>
      <p className="small muted" style={{ marginBottom: 18 }}>
        Поля со звёздочкой обязательны. Заявка попадёт администратору лиги на сайт и в ВК — с вами свяжутся по указанному контакту.
      </p>

      {error && <div className="alert alert--error mb-2" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}

      <div className="form-grid">
        <div className="field">
          <label className="label" htmlFor="join-name">Имя и фамилия <span className="req">*</span></label>
          <input
            id="join-name" className="input" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Например, Иван Петров" autoComplete="name" required maxLength={80} aria-invalid={!!fields.name}
          />
          {fields.name && <span className="error-text">{fields.name}</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="join-contact">Контакт для связи <span className="req">*</span></label>
          <input
            id="join-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)}
            placeholder="Телефон, ссылка на ВК или @telegram" autoComplete="tel" required maxLength={120} aria-invalid={!!fields.contact}
          />
          {fields.contact ? <span className="error-text">{fields.contact}</span> : <span className="hint">Как удобнее связаться: телефон, ВК, Telegram.</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="join-email">Email</label>
          <input
            id="join-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com" autoComplete="email" maxLength={120} aria-invalid={!!fields.email}
          />
          {fields.email ? <span className="error-text">{fields.email}</span> : <span className="hint">Необязательно.</span>}
        </div>
        <div className="field">
          <label className="label" htmlFor="join-goal">Цель заявки</label>
          <select id="join-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as LeagueApplicationGoal)}>
            {LEAGUE_APPLICATION_GOALS.map((g) => <option key={g} value={g}>{LEAGUE_APPLICATION_GOAL_LABELS[g]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="join-position">Позиция на поле</label>
          <select id="join-position" className="select" value={position} onChange={(e) => setPosition(e.target.value)}>
            {POSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="field span-2">
          <label className="label" htmlFor="join-message">Опыт, команда, удобное время</label>
          <textarea
            id="join-message" className="textarea" value={message} onChange={(e) => setMessage(e.target.value)}
            placeholder="Например: играю в мини-футбол 3 года, ищу команду, удобно по вечерам после 19:00"
            maxLength={1000} aria-invalid={!!fields.message}
          />
          {fields.message && <span className="error-text">{fields.message}</span>}
        </div>
      </div>

      {/* Ловушка для ботов — скрыта от людей */}
      <div style={{ display: 'none' }} aria-hidden="true">
        <label htmlFor="join-website">Сайт</label>
        <input id="join-website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <div style={{ marginTop: 16, padding: '12px 14px', border: '1px solid var(--border)', background: 'rgba(255,255,255,.03)' }}>
        <div className="label" style={{ marginBottom: 8 }}>Проверка, что вы не робот <span className="req">*</span></div>
        <div className="flex flex-wrap items-center gap-2">
          <span style={{ fontWeight: 600, color: 'var(--silver-50)', minWidth: 150 }}>
            {captchaLoading ? 'Загрузка…' : captchaQuestion || '—'}
          </span>
          <input
            className="input" style={{ width: 110 }} value={captchaAnswer} onChange={(e) => setCaptchaAnswer(e.target.value)}
            placeholder="Ответ" inputMode="numeric" aria-label="Ответ на проверочный вопрос" aria-invalid={!!fields.captchaAnswer} required
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadCaptcha()} aria-label="Обновить вопрос">
            <RefreshCw size={15} aria-hidden="true" /> Другой вопрос
          </button>
        </div>
        {fields.captchaAnswer && <span className="error-text">{fields.captchaAnswer}</span>}
      </div>

      <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
        <label className="checkbox-row">
          <input id="join-consent" type="checkbox" checked={agreeData} onChange={(e) => setAgreeData(e.target.checked)} required />
          <span>
            Даю <Link href="/consent" target="_blank" style={{ textDecoration: 'underline' }}>согласие на обработку персональных данных</Link> в соответствии с{' '}
            <Link href="/privacy" target="_blank" style={{ textDecoration: 'underline' }}>политикой конфиденциальности</Link>. <span className="req">*</span>
          </span>
        </label>
        {fields.agreeData && <span className="error-text">{fields.agreeData}</span>}
      </div>

      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy} style={{ marginTop: 18 }}>
        {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
        {busy ? 'Отправляем…' : 'Отправить заявку'}
      </button>
      <p className="tiny dim" style={{ marginTop: 12, marginBottom: 0, textAlign: 'center' }}>
        Уже есть аккаунт? <Link href="/login" style={{ textDecoration: 'underline' }}>Войти</Link> · Хотите сразу зарегистрироваться?{' '}
        <Link href="/register?role=player" style={{ textDecoration: 'underline' }}>Регистрация игрока</Link>
      </p>
    </form>
  );
}
